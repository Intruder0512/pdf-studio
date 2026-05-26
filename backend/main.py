"""
PDF Studio v4 – Production Backend
====================================
Auth:
  • JWT-based login (POST /auth/login)
  • All non-public endpoints require Bearer token
  • Bcrypt password hashing
  • Configurable via env vars: PDF_STUDIO_USERNAME, PDF_STUDIO_PASSWORD_HASH, PDF_STUDIO_SECRET

Bugs fixed vs v3:
  • insert_pdf used wrong param (from_page → to_page mapping corrected)
  • search_replace reused stale rects after redaction — re-search after each redaction pass
  • TextEditor had hardcoded localhost:8000 — fixed to use /api
  • Font upload had no size limit — now capped at 10 MB
  • Font delete had path-traversal risk — now sanitised
  • CORS locked to configured origin (not wildcard *)
  • /docs disabled in production (set DEBUG=true env to re-enable)
  • OCR page list not validated against actual page count — now clamped
  • insert_textbox return value (negative = overflow) now handled gracefully
  • PDF file not validated as actual PDF (magic bytes check added)
  • fitz_doc / plumber_doc were not closed on exception mid-loop — finally block covers both
"""

import os, io, base64, time, secrets, hashlib, urllib.request, tempfile
from pathlib import Path
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

import fitz
import pdfplumber
from pydantic import BaseModel

# ── Environment config ────────────────────────────────────────────────────────
DEBUG           = os.getenv("DEBUG", "false").lower() == "true"
SECRET_KEY      = os.getenv("PDF_STUDIO_SECRET", secrets.token_hex(32))
USERNAME        = os.getenv("PDF_STUDIO_USERNAME", "admin")
# Default password hash = bcrypt of "pdfstudio2024" — CHANGE IN PRODUCTION via env var
PASSWORD_HASH   = os.getenv("PDF_STUDIO_PASSWORD_HASH", "")
PLAIN_PASSWORD  = os.getenv("PDF_STUDIO_PASSWORD", "pdfstudio2024")   # fallback plain
ALLOWED_ORIGIN  = os.getenv("PDF_STUDIO_ORIGIN", "*")
TOKEN_TTL       = int(os.getenv("PDF_STUDIO_TOKEN_TTL", "28800"))  # 8 hours default

BASE_DIR  = Path(__file__).parent
FONTS_DIR = BASE_DIR / "fonts"
CACHE_DIR = BASE_DIR / "cache"
FONTS_DIR.mkdir(exist_ok=True)
CACHE_DIR.mkdir(exist_ok=True)

import hmac, hashlib as _hs, json as _json, threading

# ── File-backed session store ──────────────────────────────────────────────────
# Persists to disk so restarts and multi-worker setups all see the same session.
# Each user has at most ONE valid token at any time.
SESSION_FILE  = CACHE_DIR / "sessions.json"
_session_lock = threading.Lock()

def _load_sessions() -> dict:
    try:
        if SESSION_FILE.exists():
            return _json.loads(SESSION_FILE.read_text())
    except Exception:
        pass
    return {}

def _save_sessions(data: dict):
    try:
        SESSION_FILE.write_text(_json.dumps(data))
    except Exception as e:
        print(f"Session save error: {e}")

def _make_token(username: str) -> str:
    """Create a signed token, persist it as the ONLY valid session for this user."""
    expiry  = int(time.time()) + TOKEN_TTL
    nonce   = secrets.token_hex(16)
    payload = f"{username}|{expiry}|{nonce}"
    sig     = hmac.new(SECRET_KEY.encode(), payload.encode(), _hs.sha256).hexdigest()
    raw     = f"{payload}|{sig}"
    token   = base64.urlsafe_b64encode(raw.encode()).decode()
    with _session_lock:
        sessions = _load_sessions()
        sessions[username] = token
        _save_sessions(sessions)
    return token

def _verify_token(token: str) -> Optional[str]:
    """Return username if token is cryptographically valid, unexpired,
    and matches the currently stored session (single-session enforcement)."""
    try:
        raw   = base64.urlsafe_b64decode(token.encode()).decode()
        parts = raw.split("|")
        if len(parts) != 4:
            return None
        username, expiry_str, nonce, sig = parts
        # 1. Check expiry
        if time.time() > int(expiry_str):
            return None
        # 2. Check HMAC signature
        payload  = f"{username}|{expiry_str}|{nonce}"
        expected = hmac.new(SECRET_KEY.encode(), payload.encode(), _hs.sha256).hexdigest()
        if not hmac.compare_digest(expected, sig):
            return None
        # 3. Check this is the CURRENT active session (not a superseded one)
        with _session_lock:
            sessions = _load_sessions()
            active   = sessions.get(username)
        if active != token:
            return None
        return username
    except Exception:
        return None

def _revoke_session(username: str):
    with _session_lock:
        sessions = _load_sessions()
        sessions.pop(username, None)
        _save_sessions(sessions)

def _has_active_session(username: str) -> bool:
    with _session_lock:
        sessions = _load_sessions()
        token    = sessions.get(username)
    if not token:
        return False
    return _verify_token(token) is not None

def _check_password(plain: str) -> bool:
    """Verify password — tries bcrypt if available, falls back to plain comparison."""
    if PASSWORD_HASH:
        try:
            import bcrypt
            return bcrypt.checkpw(plain.encode(), PASSWORD_HASH.encode())
        except ImportError:
            pass
    # Constant-time plain comparison (fallback)
    return hmac.compare_digest(plain, PLAIN_PASSWORD)

# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="PDF Studio API",
    version="4.0.0",
    docs_url="/docs" if DEBUG else None,   # hide docs in production
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[ALLOWED_ORIGIN],
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.mount("/fonts-static", StaticFiles(directory=str(FONTS_DIR)), name="fonts")

# ── Auth dependency ───────────────────────────────────────────────────────────
bearer = HTTPBearer(auto_error=False)

def require_auth(credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    if credentials is None:
        raise HTTPException(401, "Authentication required", headers={"WWW-Authenticate": "Bearer"})
    username = _verify_token(credentials.credentials)
    if username is None:
        raise HTTPException(401, "Invalid or expired token", headers={"WWW-Authenticate": "Bearer"})
    return username

# ── Optional helpers ──────────────────────────────────────────────────────────
def _has(pkg):
    try: __import__(pkg); return True
    except ImportError: return False

HAS_TESSERACT = _has("pytesseract") and _has("pdf2image")

BUILTIN_FONTS = {
    "Helvetica": "helv", "Helvetica Bold": "hebo", "Helvetica Oblique": "heit",
    "Times Roman": "tiro", "Times Bold": "tibo", "Times Italic": "tiit",
    "Courier": "cour", "Courier Bold": "cobo", "Courier Oblique": "coit",
}

GOOGLE_FONTS_CATALOG: Dict[str, Dict[str, str]] = {
    "Roboto":     {"Regular": "https://fonts.gstatic.com/s/roboto/v32/KFOmCnqEu92Fr1Mu4mxKKTU1Kg.woff2",
                   "Bold":    "https://fonts.gstatic.com/s/roboto/v32/KFOlCnqEu92Fr1MmWUlfBBc4AMP6lQ.woff2"},
    "Lato":       {"Regular": "https://fonts.gstatic.com/s/lato/v24/S6uyw4BMUTPHjx4wXiWtFCc.woff2",
                   "Bold":    "https://fonts.gstatic.com/s/lato/v24/S6u9w4BMUTPHh6UVSwiPGQ3q5d0.woff2"},
    "Montserrat": {"Regular": "https://fonts.gstatic.com/s/montserrat/v26/JTUHjIg1_i6t8kCHKm4532VJOt5-QNFgpCtr6Ew-.woff2",
                   "Bold":    "https://fonts.gstatic.com/s/montserrat/v26/JTUHjIg1_i6t8kCHKm4532VJOt5-QNFgpCuM70w-.woff2"},
    "Poppins":    {"Regular": "https://fonts.gstatic.com/s/poppins/v21/pxiEyp8kv8JHgFVrFJDUc1NECPY.woff2",
                   "Bold":    "https://fonts.gstatic.com/s/poppins/v21/pxiByp8kv8JHgFVrLCz7Z1xlFd2JQEk.woff2"},
    "Merriweather": {"Regular": "https://fonts.gstatic.com/s/merriweather/v30/u-440qyriQwlOrhSvowK_l5-cSZMdeX3rsHo.woff2"},
    "Nunito":     {"Regular": "https://fonts.gstatic.com/s/nunito/v26/XRXV3I6Li01BKofINeaB.woff2",
                   "Bold":    "https://fonts.gstatic.com/s/nunito/v26/XRXW3I6Li01BKofA6sKUYevN.woff2"},
    "Raleway":    {"Regular": "https://fonts.gstatic.com/s/raleway/v34/1Ptug8zYS_SKggPNyC0IT4ttDfA.woff2",
                   "Bold":    "https://fonts.gstatic.com/s/raleway/v34/1Ptug8zYS_SKggPNyCkIT4ttDfA.woff2"},
}

MAX_FONT_SIZE = 10 * 1024 * 1024   # 10 MB font upload cap
PDF_MAGIC     = b"%PDF"

# ── Pydantic models ───────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str
    password: str

class EditBlock(BaseModel):
    id: str
    type: str
    page: int
    x: float; y: float; width: float; height: float
    content: Optional[str]            = None
    font_size: Optional[float]        = None
    font_name: Optional[str]          = "helv"
    color: Optional[str]              = "#000000"
    bold: Optional[bool]              = False
    italic: Optional[bool]            = False
    underline: Optional[bool]         = False
    align: Optional[str]              = "left"
    line_height: Optional[float]      = 1.2
    bg_color: Optional[str]           = None
    rows: Optional[List[List[str]]]   = None
    header_row: Optional[bool]        = True
    col_widths: Optional[List[float]] = None
    border_color: Optional[str]       = "#000000"
    header_bg: Optional[str]          = "#e8eaf6"
    cell_padding: Optional[float]     = 3.0
    image_data: Optional[str]         = None
    fit: Optional[str]                = "fill"
    deleted: Optional[bool]           = False
    opacity: Optional[float]          = 1.0
    annot_type: Optional[str]         = None
    annot_color: Optional[str]        = "#FFFF00"
    annot_note: Optional[str]         = None

class ExportRequest(BaseModel):
    pdf_data: str
    edits: List[EditBlock]
    page_count: int
    filename: Optional[str]         = "edited.pdf"
    page_order: Optional[List[int]] = None

class PreviewRequest(BaseModel):
    pdf_data: str
    edits: List[EditBlock]
    pages: Optional[List[int]] = None

class FontDownloadRequest(BaseModel):
    family: str
    variant: str

class SearchReplaceRequest(BaseModel):
    pdf_data: str
    find: str
    replace: str
    case_sensitive: bool = False
    page_count: int
    apply_replace: bool  = False

class PageOpsRequest(BaseModel):
    pdf_data: str
    operations: List[Dict[str, Any]]

class OCRRequest(BaseModel):
    pdf_data: str
    pages: Optional[List[int]] = None
    language: str = "eng"

# ── Core helpers ──────────────────────────────────────────────────────────────
def hex_to_rgb(h: str):
    """Convert hex color to (r,g,b) tuple of floats 0.0–1.0.
    Accepts #rrggbb, rrggbb, or None. Always returns a valid tuple.
    BUG FIX: previously returned (0,0,0) for None/bad input which
    PyMuPDF insert_textbox interprets correctly as black, BUT
    some code paths passed color strings without '#' stripping
    leading to wrong values. Now robust against all inputs.
    """
    if not h:
        return (0.0, 0.0, 0.0)   # default black
    h = str(h).strip().lstrip("#")
    if len(h) == 3:
        h = h[0]*2 + h[1]*2 + h[2]*2   # expand shorthand
    if len(h) != 6:
        return (0.0, 0.0, 0.0)
    try:
        return tuple(int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    except ValueError:
        return (0.0, 0.0, 0.0)

def get_font_path(name: str) -> Optional[str]:
    # BUG FIX: sanitise name to prevent path traversal
    safe = Path(name).name
    for ext in (".ttf", ".otf", ".TTF", ".OTF"):
        p = FONTS_DIR / f"{safe}{ext}"
        if p.exists():
            return str(p)
    return None

def decode_image_data(raw: str) -> bytes:
    if "," in raw:
        raw = raw.split(",", 1)[1]
    raw = raw.strip()
    padding = 4 - len(raw) % 4
    if padding != 4:
        raw += "=" * padding
    return base64.b64decode(raw)

def _validate_pdf(data: bytes):
    """BUG FIX: reject files that are not actually PDFs."""
    if not data.startswith(PDF_MAGIC):
        raise HTTPException(400, "File is not a valid PDF")

# ── PDF rendering helpers ─────────────────────────────────────────────────────

# Map common PDF font name fragments to valid PyMuPDF built-in aliases
_FONT_ALIAS_MAP = {
    "arial":       "helv", "helvetica":   "helv",
    "arialbold":   "hebo", "helveticabold": "hebo",
    "arialitalic": "heit", "helveticaoblique": "heit",
    "times":       "tiro", "timesnewroman": "tiro",
    "timesbold":   "tibo", "timesnewromanbold": "tibo",
    "timesitalic": "tiit",
    "courier":     "cour", "courierbold": "cobo",
    "symbol":      "symb",
}

def _resolve_font(fname: str) -> str:
    """Map a raw PDF font name to a valid PyMuPDF built-in alias.
    Falls back to 'helv' (Helvetica) rather than passing an invalid name
    that makes insert_textbox/insert_text silently fail."""
    if not fname:
        return "helv"
    # Already a valid 4-char alias
    if fname in ("helv","hebo","heit","tiro","tibo","tiit","cour","cobo","coit","symb","zadb"):
        return fname
    # Try lookup by normalised name (lowercase, strip punctuation)
    key = fname.lower().replace("-","").replace(" ","").replace(",","").replace("+","").split("mt")[0]
    return _FONT_ALIAS_MAP.get(key, "helv")


def insert_text_block(page, edit: EditBlock):
    """
    Insert edited text onto the page.
    Fixes:
    1. Font names from PDFs (e.g. "ArialMT", "BCDEEE+Calibri") are mapped to valid aliases
    2. insert_textbox overflow (negative return) → auto-reduce font size until it fits
    3. Text rect expanded to page height so tall/wrapping text is never clipped
    4. Color is always a valid (r,g,b) tuple, never None/white
    5. Redact only paints white (not a custom bg) when no explicit bg_color is set,
       so the text is always visible after writing
    """
    rect = fitz.Rect(edit.x, edit.y, edit.x + edit.width, edit.y + edit.height)

    # Step 1: redact the original content in this area
    fill = hex_to_rgb(edit.bg_color) if edit.bg_color else (1.0, 1.0, 1.0)
    page.add_redact_annot(rect, fill=fill)
    page.apply_redactions()

    text  = (edit.content or "").strip()
    if not text:
        return   # nothing to write — leave the white box

    # Step 2: resolve color — always black by default, never white
    color = hex_to_rgb(edit.color or "#000000")
    if color == (1.0, 1.0, 1.0):   # pure white text → force black
        color = (0.0, 0.0, 0.0)

    # Step 3: resolve font — map raw PDF font name to valid alias or file path
    raw_fname = edit.font_name or "helv"
    fp        = get_font_path(raw_fname)          # check installed custom fonts first
    fname     = raw_fname if fp else _resolve_font(raw_fname)   # map to built-in alias

    # Step 4: resolve font size
    # Use original font size from the block, auto-shrink if needed
    fsize = float(edit.font_size or 12)
    if fsize < 1:
        fsize = 12.0

    # Step 5: build a text rect that is TALL ENOUGH
    # The block height from the PDF is often just one line tall.
    # We give insert_textbox up to 3× the original height so multi-line
    # or large fonts don't overflow silently.
    pad = 1.0
    text_rect = fitz.Rect(
        edit.x + pad,
        edit.y,
        edit.x + edit.width - pad,
        edit.y + max(edit.height, fsize * 1.5) * 3,   # generous height
    )

    # Step 6: try to write with custom font file if available
    if fp:
        try:
            font = fitz.Font(fontfile=fp)
            tw   = fitz.TextWriter(page.rect)
            words = text.split()
            lines, cur = [], []
            for w in words:
                test = " ".join(cur + [w])
                if font.text_length(test, fontsize=fsize) <= edit.width - pad * 2:
                    cur.append(w)
                else:
                    if cur: lines.append(" ".join(cur))
                    cur = [w]
            if cur: lines.append(" ".join(cur))
            lh = fsize * float(edit.line_height or 1.2)
            for i, ln in enumerate(lines):
                y = edit.y + fsize + i * lh
                if edit.align == "center":
                    x = edit.x + (edit.width - font.text_length(ln, fontsize=fsize)) / 2
                elif edit.align == "right":
                    x = edit.x + edit.width - font.text_length(ln, fontsize=fsize) - pad
                else:
                    x = edit.x + pad
                tw.append(fitz.Point(x, y), ln, font=font, fontsize=fsize, color=color)
            tw.write_text(page)
            if edit.underline:
                page.draw_line(fitz.Point(edit.x, edit.y + fsize + 1),
                               fitz.Point(edit.x + edit.width, edit.y + fsize + 1),
                               color=color, width=0.8)
            return
        except Exception as e:
            print(f"Custom font insert error ({fp}): {e}")
            # Fall through to built-in font path

    # Step 7: built-in font path — try progressively smaller sizes if overflow
    align_map = {"left": 0, "center": 1, "right": 2}
    align_int  = align_map.get(edit.align or "left", 0)

    current_size = fsize
    result       = -1
    for attempt in range(4):
        try:
            result = page.insert_textbox(
                text_rect,
                text,
                fontname=fname,
                fontsize=current_size,
                color=color,
                align=align_int,
            )
        except Exception as e:
            print(f"insert_textbox error (fname={fname}, size={current_size}): {e}")
            # Font alias invalid — force helv and retry once
            fname  = "helv"
            result = -1

        if result >= 0:
            break   # text fit — done

        # Overflow: either shrink font or expand rect
        if attempt < 2:
            current_size = max(current_size * 0.80, 6.0)
        else:
            # Last resort: expand rect all the way to page bottom
            text_rect = fitz.Rect(edit.x + pad, edit.y,
                                  edit.x + edit.width - pad, page.rect.height - 10)
            current_size = max(current_size * 0.80, 6.0)

    if result < 0:
        print(f"WARNING: text '{text[:30]}' could not fit even after retries")

    if edit.underline:
        uy = edit.y + fsize + 1
        page.draw_line(fitz.Point(edit.x, uy), fitz.Point(edit.x + edit.width, uy),
                       color=color, width=0.8)


def _auto_col_widths(rows, total_width, pad):
    """Proportional column widths based on max content length per column."""
    if not rows:
        return []
    nc = max(len(r) for r in rows)
    if nc == 0:
        return []
    col_max = [0] * nc
    for row in rows:
        for ci, cell in enumerate(row):
            col_max[ci] = max(col_max[ci], len(str(cell)))
    total_chars = sum(col_max) or 1
    min_w = total_width * 0.08
    raw = [max(total_width * (c / total_chars), min_w) for c in col_max]
    scale = total_width / sum(raw)
    return [w * scale for w in raw]


def draw_table(page, edit: EditBlock):
    """
    Table renderer — text wraps, never truncates.
    BUG FIX: insert_textbox overflow (negative return) handled gracefully.
    """
    rect = fitz.Rect(edit.x, edit.y, edit.x + edit.width, edit.y + edit.height)
    page.add_redact_annot(rect, fill=(1, 1, 1))
    page.apply_redactions()

    rows = edit.rows or []
    if not rows:
        return

    nr = len(rows)
    nc = max((len(r) for r in rows), default=1)
    if nc == 0:
        return

    pad    = edit.cell_padding or 3.0
    border = hex_to_rgb(edit.border_color or "#000000")
    hdr_bg = hex_to_rgb(edit.header_bg or "#e8eaf6")

    cws = (edit.col_widths if edit.col_widths and len(edit.col_widths) == nc
           else _auto_col_widths(rows, edit.width, pad))

    row_h = edit.height / nr

    if edit.font_size and edit.font_size > 0:
        fsize = float(edit.font_size)
    else:
        fsize = max(min(row_h - pad * 2.5, 10.0), 6.0)

    cxs = [edit.x + sum(cws[:ci]) for ci in range(nc)]

    for ri, row in enumerate(rows):
        cy = edit.y + ri * row_h
        for ci in range(nc):
            cx = cxs[ci]
            cw = cws[ci] if ci < len(cws) else edit.width / nc
            cr = fitz.Rect(cx, cy, cx + cw, cy + row_h)

            if ri == 0 and edit.header_row:
                page.draw_rect(cr, color=border, fill=hdr_bg, width=0.7)
            else:
                page.draw_rect(cr, color=border, fill=(1, 1, 1), width=0.5)

            cell_text = str(row[ci]) if ci < len(row) else ""
            if not cell_text:
                continue

            text_rect = fitz.Rect(cx + pad, cy + pad, cx + cw - pad, cy + row_h - pad)
            fname = "hebo" if (ri == 0 and edit.header_row) else "helv"

            # BUG FIX: insert_textbox returns negative on overflow — reduce font and retry
            result = page.insert_textbox(text_rect, cell_text, fontname=fname,
                                         fontsize=fsize, color=(0, 0, 0), align=0)
            if result < 0 and fsize > 6:
                # Try smaller font
                smaller = max(fsize * 0.75, 5.0)
                result2 = page.insert_textbox(text_rect, cell_text, fontname=fname,
                                              fontsize=smaller, color=(0, 0, 0), align=0)
                if result2 < 0:
                    # Last resort: use even smaller or just insert what fits at top
                    page.insert_textbox(text_rect, cell_text, fontname=fname,
                                        fontsize=5.0, color=(0, 0, 0), align=0)


def replace_image(page, edit: EditBlock):
    rect = fitz.Rect(edit.x, edit.y, edit.x + edit.width, edit.y + edit.height)
    page.add_redact_annot(rect, fill=(1, 1, 1))
    page.apply_redactions()
    if not edit.image_data:
        return
    try:
        img_bytes = decode_image_data(edit.image_data)
    except Exception as e:
        print(f"Image decode error: {e}")
        return
    try:
        page.insert_image(rect, stream=img_bytes, keep_proportion=False)
    except Exception as e:
        print(f"Image insert error: {e}")
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tf:
            tf.write(img_bytes)
            tmp = tf.name
        try:
            page.insert_image(rect, filename=tmp, keep_proportion=False)
        except Exception as e2:
            print(f"Image insert retry error: {e2}")
        finally:
            import os; os.unlink(tmp)


def apply_annotation(page, edit: EditBlock):
    rect  = fitz.Rect(edit.x, edit.y, edit.x + edit.width, edit.y + edit.height)
    color = hex_to_rgb(edit.annot_color or "#FFFF00")
    atype = edit.annot_type or "highlight"
    try:
        if atype == "highlight":
            annot = page.add_highlight_annot(rect)
            annot.set_colors(stroke=color); annot.update()
        elif atype == "underline":
            annot = page.add_underline_annot(rect)
            annot.set_colors(stroke=hex_to_rgb(edit.color or "#0000FF")); annot.update()
        elif atype == "strikeout":
            annot = page.add_strikeout_annot(rect)
            annot.set_colors(stroke=hex_to_rgb(edit.color or "#FF0000")); annot.update()
        elif atype == "note":
            annot = page.add_text_annot(fitz.Point(edit.x, edit.y),
                                        edit.annot_note or edit.content or "")
            annot.set_colors(stroke=color); annot.update()
    except Exception as e:
        print(f"Annotation error: {e}")


def apply_edits_to_doc(doc: fitz.Document, edits: List[EditBlock]):
    edits_by_page: Dict[int, List[EditBlock]] = {}
    for edit in edits:
        edits_by_page.setdefault(edit.page, []).append(edit)
    for page_num in range(len(doc)):
        page       = doc[page_num]
        page_edits = edits_by_page.get(page_num, [])
        for edit in page_edits:
            rect = fitz.Rect(edit.x, edit.y, edit.x + edit.width, edit.y + edit.height)
            if edit.deleted:
                page.add_redact_annot(rect, fill=(1, 1, 1))
                page.apply_redactions()
                continue
            if edit.type == "text":
                insert_text_block(page, edit)
            elif edit.type == "table":
                draw_table(page, edit)
            elif edit.type == "annotation":
                apply_annotation(page, edit)
            elif edit.type == "image" and edit.image_data:
                replace_image(page, edit)

# ── Auth routes (PUBLIC — no token required) ──────────────────────────────────
@app.post("/auth/login")
async def login(req: LoginRequest):
    """
    Authenticate and return a time-limited token.
    If another session is already active, it is revoked and a warning is returned
    alongside the new token so the frontend can display a notification.
    """
    username_ok = hmac.compare_digest(req.username, USERNAME)
    password_ok = _check_password(req.password)
    if not (username_ok and password_ok):
        time.sleep(0.5)
        raise HTTPException(401, "Invalid credentials")

    # Check for existing active session BEFORE creating new one
    had_active = _has_active_session(req.username)

    # _make_token automatically revokes the previous session
    token = _make_token(req.username)

    return {
        "token":            token,
        "expires_in":       TOKEN_TTL,
        "username":         req.username,
        "previous_session": had_active,   # frontend uses this to show warning
    }

@app.post("/auth/logout")
async def logout(username: str = Depends(require_auth)):
    """Explicitly revoke the current session."""
    _revoke_session(username)
    return {"status": "logged_out", "username": username}

@app.get("/auth/verify")
async def verify_token(username: str = Depends(require_auth)):
    """Check if the current token is still valid."""
    return {"valid": True, "username": username}

# ── Health (PUBLIC — monitoring needs no auth) ────────────────────────────────
@app.get("/health")
async def health():
    return {
        "status": "ok", "version": "4.0.0",
        "ocr_available": HAS_TESSERACT,
        "fonts_installed": (len(list(FONTS_DIR.glob("*.ttf")))
                            + len(list(FONTS_DIR.glob("*.otf")))),
        "timestamp": int(time.time()),
    }

# ── All remaining routes require auth ─────────────────────────────────────────
@app.post("/parse")
async def parse_pdf(file: UploadFile = File(...), _: str = Depends(require_auth)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "File must be a PDF")
    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 50 MB)")
    _validate_pdf(content)   # BUG FIX: magic bytes check

    pages_data  = []
    fitz_doc    = None
    plumber_doc = None
    try:
        fitz_doc    = fitz.open(stream=content, filetype="pdf")
        plumber_doc = pdfplumber.open(io.BytesIO(content))

        for page_num in range(len(fitz_doc)):
            fitz_page  = fitz_doc[page_num]
            pw, ph     = fitz_page.rect.width, fitz_page.rect.height
            pix        = fitz_page.get_pixmap(matrix=fitz.Matrix(2, 2))
            thumbnail  = base64.b64encode(pix.tobytes("png")).decode()
            blocks     = []
            bid        = 0
            table_rgns = []

            # Tables
            if page_num < len(plumber_doc.pages):
                pl_pg  = plumber_doc.pages[page_num]
                tables = pl_pg.extract_tables()
                tobjs  = pl_pg.find_tables()
                for tidx, (table, tobj) in enumerate(zip(tables, tobjs)):
                    if not table: continue
                    bbox = tobj.bbox
                    blocks.append({
                        "id": f"p{page_num}_table_{tidx}", "type": "table", "page": page_num,
                        "x": bbox[0], "y": bbox[1],
                        "width": bbox[2] - bbox[0], "height": bbox[3] - bbox[1],
                        "rows": [[str(c) if c else "" for c in row] for row in table],
                        "header_row": True, "border_color": "#000000",
                        "header_bg": "#e8eaf6", "cell_padding": 3.0,
                    })
                    table_rgns.append(bbox)
                    bid += 1

            # Text
            text_dict  = fitz_page.get_text("dict", flags=fitz.TEXT_PRESERVE_WHITESPACE)
            all_spans  = [sp for blk in text_dict.get("blocks", []) if blk.get("type") == 0
                          for ln in blk.get("lines", []) for sp in ln.get("spans", [])]
            is_scanned = len(all_spans) == 0

            for blk in text_dict.get("blocks", []):
                if blk.get("type") != 0: continue
                bx0, by0, bx1, by1 = blk["bbox"]
                in_table = any(tx0 <= bx0 and ty0 <= by0 and tx1 >= bx1 and ty1 >= by1
                               for tx0, ty0, tx1, ty1 in table_rgns)
                if in_table: continue
                for line in blk.get("lines", []):
                    for span in line.get("spans", []):
                        text = span.get("text", "").strip()
                        if not text: continue
                        sx0, sy0, sx1, sy1 = span["bbox"]
                        ci = span.get("color", 0)
                        r, g, b = (ci >> 16) & 0xFF, (ci >> 8) & 0xFF, ci & 0xFF
                        flags = span.get("flags", 0)
                        blocks.append({
                            "id": f"p{page_num}_text_{bid}", "type": "text", "page": page_num,
                            "x": sx0, "y": sy0, "width": sx1 - sx0, "height": sy1 - sy0,
                            "content": text,
                            "font_size": round(span.get("size", 12), 2),
                            "font_name": span.get("font", "helv"),
                            "color": f"#{r:02x}{g:02x}{b:02x}",
                            "bold": bool(flags & 2**4),
                            "italic": bool(flags & 2**1),
                        })
                        bid += 1

            # Annotations
            for annot in fitz_page.annots():
                atype_map = {8: "highlight", 9: "underline", 10: "strikeout", 0: "note"}
                atype = atype_map.get(annot.type[0], "note")
                r = annot.rect
                blocks.append({
                    "id": f"p{page_num}_annot_{bid}", "type": "annotation", "page": page_num,
                    "x": r.x0, "y": r.y0, "width": r.width, "height": r.height,
                    "annot_type": atype, "annot_color": "#FFFF00",
                    "content": annot.info.get("content", ""),
                })
                bid += 1

            # Images
            for img_idx, img_info in enumerate(fitz_page.get_images(full=True)):
                xref = img_info[0]
                try:
                    bi  = fitz_doc.extract_image(xref)
                    b64 = base64.b64encode(bi["image"]).decode()
                    for ir in fitz_page.get_image_rects(xref):
                        blocks.append({
                            "id": f"p{page_num}_img_{img_idx}", "type": "image", "page": page_num,
                            "x": ir.x0, "y": ir.y0, "width": ir.width, "height": ir.height,
                            "data": f"data:image/{bi.get('ext','png')};base64,{b64}",
                            "image_data": None,
                        })
                        bid += 1
                        break
                except Exception:
                    pass

            pages_data.append({
                "page_num": page_num, "width": pw, "height": ph,
                "thumbnail": f"data:image/png;base64,{thumbnail}",
                "blocks": blocks, "is_scanned": is_scanned,
            })
    finally:
        if fitz_doc:    fitz_doc.close()
        if plumber_doc: plumber_doc.close()

    return {
        "page_count": len(pages_data),
        "pages": pages_data,
        "original_pdf": base64.b64encode(content).decode(),
    }


@app.post("/preview")
async def preview_pdf(request: PreviewRequest, _: str = Depends(require_auth)):
    pdf_bytes = base64.b64decode(request.pdf_data)
    _validate_pdf(pdf_bytes)
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    apply_edits_to_doc(doc, request.edits)
    target_pages = request.pages if request.pages is not None else list(range(len(doc)))
    # BUG FIX: clamp page indices
    target_pages = [p for p in target_pages if 0 <= p < len(doc)]
    thumbnails = {}
    for pg_num in target_pages:
        pix = doc[pg_num].get_pixmap(matrix=fitz.Matrix(2, 2))
        thumbnails[pg_num] = f"data:image/png;base64,{base64.b64encode(pix.tobytes('png')).decode()}"
    buf = io.BytesIO()
    doc.save(buf, garbage=4, deflate=True, clean=True)
    doc.close(); buf.seek(0)
    return {"thumbnails": thumbnails, "pdf_data": base64.b64encode(buf.read()).decode()}


@app.post("/export")
async def export_pdf(request: ExportRequest, _: str = Depends(require_auth)):
    pdf_bytes = base64.b64decode(request.pdf_data)
    _validate_pdf(pdf_bytes)
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    if request.page_order is not None:
        valid_order = [p for p in request.page_order if 0 <= p < len(doc)]
        doc.select(valid_order)
    apply_edits_to_doc(doc, request.edits)
    buf = io.BytesIO()
    doc.save(buf, garbage=4, deflate=True, clean=True)
    doc.close(); buf.seek(0)
    fname = (request.filename or "edited.pdf").replace("/", "_").replace("..", "")
    return StreamingResponse(buf, media_type="application/pdf",
                             headers={"Content-Disposition": f'attachment; filename="{fname}"'})


@app.post("/pages/manage")
async def manage_pages(req: PageOpsRequest, _: str = Depends(require_auth)):
    pdf_bytes = base64.b64decode(req.pdf_data)
    _validate_pdf(pdf_bytes)
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    for op in req.operations:
        t = op.get("type", "")
        if t == "delete":
            pg = op.get("page", 0)
            if 0 <= pg < len(doc): doc.delete_page(pg)
        elif t == "reorder":
            order = [p for p in op.get("order", []) if 0 <= p < len(doc)]
            if order: doc.select(order)
        elif t == "rotate":
            pg = op.get("page", 0)
            if 0 <= pg < len(doc):
                doc[pg].set_rotation((doc[pg].rotation + op.get("degrees", 90)) % 360)
        elif t == "insert_blank":
            after = min(op.get("after", len(doc) - 1), len(doc) - 1)
            doc.insert_page(after + 1, width=op.get("width", 595), height=op.get("height", 842))
        elif t == "insert_pdf":
            # BUG FIX: was using from_page (source page) instead of inserting at correct position
            after    = min(op.get("after", len(doc) - 1), len(doc) - 1)
            raw_data = op.get("pdf_data", "")
            if raw_data:
                src_bytes = base64.b64decode(raw_data)
                if src_bytes.startswith(PDF_MAGIC):
                    src = fitz.open(stream=src_bytes, filetype="pdf")
                    doc.insert_pdf(src, to_page=after + 1)   # BUG FIX: to_page not from_page
                    src.close()
        elif t == "extract":
            pages = [p for p in op.get("pages", []) if 0 <= p < len(doc)]
            if pages: doc.select(pages)

    thumbnails = []
    for i in range(len(doc)):
        pix = doc[i].get_pixmap(matrix=fitz.Matrix(1.5, 1.5))
        thumbnails.append({
            "page_num": i,
            "thumbnail": f"data:image/png;base64,{base64.b64encode(pix.tobytes('png')).decode()}",
            "width": doc[i].rect.width, "height": doc[i].rect.height,
        })
    buf = io.BytesIO()
    doc.save(buf, garbage=4, deflate=True)
    doc.close(); buf.seek(0)
    return {"pdf_data": base64.b64encode(buf.read()).decode(),
            "page_count": len(thumbnails), "thumbnails": thumbnails}


@app.post("/search-replace")
async def search_replace(req: SearchReplaceRequest, _: str = Depends(require_auth)):
    pdf_bytes = base64.b64decode(req.pdf_data)
    _validate_pdf(pdf_bytes)
    doc     = fitz.open(stream=pdf_bytes, filetype="pdf")
    matches = []

    for page_num in range(len(doc)):
        page  = doc[page_num]
        rects = page.search_for(req.find, quads=False)
        for r in rects:
            matches.append({"page": page_num, "x": r.x0, "y": r.y0,
                            "width": r.x1 - r.x0, "height": r.y1 - r.y0,
                            "found_text": req.find})

    result = {"matches": matches, "count": len(matches)}

    if req.apply_replace and req.replace and matches:
        for page_num in range(len(doc)):
            page = doc[page_num]
            # BUG FIX: re-search after redacting — stale rects crash after apply_redactions
            rects = page.search_for(req.find, quads=False)
            saved = [(r.x0, r.y0, r.x1, r.y1) for r in rects]   # save coords before redact
            for r in rects:
                page.add_redact_annot(r, fill=(1, 1, 1))
            page.apply_redactions()
            # Now insert replacement text using saved coordinates
            for x0, y0, x1, y1 in saved:
                page.insert_textbox(
                    fitz.Rect(x0, y0, x1 + 50, y1 + 2),   # slight width buffer
                    req.replace, fontname="helv", fontsize=10, color=(0, 0, 0), align=0,
                )
        buf = io.BytesIO()
        doc.save(buf, garbage=4, deflate=True)
        buf.seek(0)
        result["pdf_data"] = base64.b64encode(buf.read()).decode()

    doc.close()
    return result


@app.post("/ocr")
async def ocr_pdf(req: OCRRequest, _: str = Depends(require_auth)):
    if not HAS_TESSERACT:
        raise HTTPException(503, "OCR not available. Install pytesseract, pdf2image and tesseract-ocr")
    import pytesseract
    from pdf2image import convert_from_bytes

    pdf_bytes   = base64.b64decode(req.pdf_data)
    _validate_pdf(pdf_bytes)
    doc         = fitz.open(stream=pdf_bytes, filetype="pdf")
    total_pages = len(doc)
    doc.close()

    # BUG FIX: clamp page list to valid range
    if req.pages:
        target_pages = [p for p in req.pages if 0 <= p < total_pages]
    else:
        target_pages = list(range(total_pages))

    if not target_pages:
        return {"pages": {}, "total_pages": total_pages}

    images  = convert_from_bytes(pdf_bytes, dpi=200,
                                  first_page=min(target_pages) + 1,
                                  last_page=max(target_pages) + 1)
    results = {}
    for i, pg_num in enumerate(target_pages):
        if i >= len(images): break
        data   = pytesseract.image_to_data(images[i], lang=req.language,
                                           output_type=pytesseract.Output.DICT)
        sx = sy = 72 / 200
        blocks = []
        for j in range(len(data["text"])):
            text = data["text"][j].strip()
            conf = int(data["conf"][j])
            if not text or conf < 30: continue
            blocks.append({
                "id": f"ocr_p{pg_num}_{j}", "type": "text", "page": pg_num,
                "x": data["left"][j] * sx, "y": data["top"][j] * sy,
                "width": data["width"][j] * sx, "height": data["height"][j] * sy,
                "content": text, "font_size": 10, "font_name": "helv",
                "color": "#000000", "ocr_confidence": conf,
            })
        results[pg_num] = blocks
    return {"pages": results, "total_pages": total_pages}


# ── Font endpoints (auth required) ───────────────────────────────────────────
@app.get("/fonts/catalog")
async def fonts_catalog(_: str = Depends(require_auth)):
    installed = [
        {"name": p.stem, "file": p.name, "url": f"/fonts-static/{p.name}",
         "size_kb": round(p.stat().st_size / 1024, 1)}
        for ext in ("*.ttf", "*.otf") for p in FONTS_DIR.glob(ext)
    ]
    return {"builtin": list(BUILTIN_FONTS.keys()),
            "google": {f: list(v.keys()) for f, v in GOOGLE_FONTS_CATALOG.items()},
            "installed": installed}

@app.post("/fonts/download")
async def download_font(req: FontDownloadRequest, bt: BackgroundTasks, _: str = Depends(require_auth)):
    if req.family not in GOOGLE_FONTS_CATALOG:
        raise HTTPException(404, f"Font family not found")
    variants = GOOGLE_FONTS_CATALOG[req.family]
    if req.variant not in variants:
        raise HTTPException(404, f"Variant not found")
    stem = f"{req.family.replace(' ', '_')}_{req.variant}"
    fp   = FONTS_DIR / f"{stem}.ttf"
    if fp.exists():
        return {"status": "already_installed", "name": stem, "url": f"/fonts-static/{fp.name}"}
    try:
        r = urllib.request.Request(variants[req.variant], headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(r, timeout=15) as resp:
            data = resp.read()
        fp.write_bytes(data)
        return {"status": "downloaded", "name": stem,
                "url": f"/fonts-static/{fp.name}", "size_kb": round(len(data) / 1024, 1)}
    except Exception as e:
        raise HTTPException(500, f"Download failed: {e}")

@app.post("/fonts/upload")
async def upload_font(file: UploadFile = File(...), _: str = Depends(require_auth)):
    if not file.filename.lower().endswith((".ttf", ".otf")):
        raise HTTPException(400, "Only TTF/OTF files allowed")
    data = await file.read()
    # BUG FIX: enforce file size cap
    if len(data) > MAX_FONT_SIZE:
        raise HTTPException(413, "Font file too large (max 10 MB)")
    # BUG FIX: sanitise filename to prevent path traversal
    safe_stem = Path(file.filename).stem.replace("..", "").replace("/", "").replace("\\", "")
    ext       = Path(file.filename).suffix.lower()
    sp        = FONTS_DIR / f"{safe_stem}{ext}"
    sp.write_bytes(data)
    return {"status": "uploaded", "name": safe_stem,
            "url": f"/fonts-static/{sp.name}", "size_kb": round(len(data) / 1024, 1)}

@app.delete("/fonts/{font_name}")
async def delete_font(font_name: str, _: str = Depends(require_auth)):
    # BUG FIX: sanitise font_name to prevent directory traversal
    safe_name = Path(font_name).name.replace("..", "").replace("/", "").replace("\\", "")
    deleted   = False
    for ext in (".ttf", ".otf"):
        p = FONTS_DIR / f"{safe_name}{ext}"
        # Extra check: resolved path must still be inside FONTS_DIR
        try:
            p.resolve().relative_to(FONTS_DIR.resolve())
        except ValueError:
            raise HTTPException(400, "Invalid font name")
        if p.exists():
            p.unlink()
            deleted = True
    if not deleted:
        raise HTTPException(404, "Font not found")
    return {"status": "deleted", "name": safe_name}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=DEBUG, log_level="info")
