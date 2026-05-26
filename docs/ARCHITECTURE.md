# PDF Studio – Architecture

## System Overview

```
Browser (http://your-server-ip)
        │
        ▼
   Nginx :80
   ├── /              → frontend/build/     (React SPA, static files)
   ├── /api/*         → FastAPI :8000        (reverse proxied)
   └── /fonts-static/ → backend/fonts/      (static TTF/OTF files)
        │
        ▼
   FastAPI (uvicorn, 1 worker, systemd-managed)
   ├── /auth/login      — bcrypt verify → HMAC token → sessions.json
   ├── /auth/logout     — remove nonce from sessions.json
   ├── /parse           — PyMuPDF + pdfplumber → JSON blocks + thumbnails
   ├── /preview         — apply edits → re-render thumbnails (live canvas)
   ├── /export          — apply edits → stream PDF download
   ├── /pages/manage    — delete / rotate / reorder pages
   ├── /search-replace  — find text → redact → reinsert
   ├── /ocr             — pdf2image → pytesseract → text blocks
   └── /fonts/*         — catalog / download Google Fonts / upload TTF
        │
        ▼
   /opt/pdf-studio/backend/
   ├── main.py           (single-file FastAPI app, ~950 lines)
   ├── .env              (credentials, NEVER in git)
   ├── fonts/            (downloaded/uploaded TTF files)
   └── cache/
       └── sessions.json (active login session, survives restarts)
```

## Authentication Flow

```
User                  Browser               Backend
 │                       │                     │
 │── enter credentials──▶│                     │
 │                       │── POST /auth/login ─▶│
 │                       │                     │── bcrypt.checkpw()
 │                       │                     │── generate HMAC token
 │                       │                     │── write to sessions.json
 │                       │◀── { token, ... } ──│
 │                       │── sessionStorage ───▶│ (stored in browser)
 │                       │                     │
 │── edit PDF ──────────▶│                     │
 │                       │── POST /preview ────▶│
 │                       │   Authorization:     │── _verify_token()
 │                       │   Bearer <token>     │   checks sessions.json
 │                       │                     │── apply edits
 │                       │◀── thumbnails ───────│
```

## Single-Session Enforcement

Each token contains: `username|expiry|nonce|HMAC_signature`

The `nonce` is stored in `backend/cache/sessions.json`:
```json
{ "pyadav": "eyJhbGc..." }
```

When a **new login** happens:
1. A new nonce is generated
2. `sessions.json` is updated with the new token
3. The old token's nonce no longer matches → any request with the old token gets `401`
4. The browser detects `401` and redirects to login screen

## PDF Edit Pipeline

```
Upload PDF
    │
    ▼
PyMuPDF + pdfplumber
    ├── Extract text spans (font, size, color, bbox)
    ├── Detect tables (pdfplumber bbox algorithm)
    └── Extract images (xref, bbox, binary data)
    │
    ▼
JSON blocks → React canvas overlays
    │
    ▼ (user edits)
Save & Preview → POST /preview
    ├── apply_edits_to_doc()
    │   ├── insert_text_block() → redact + insert_textbox
    │   ├── draw_table()        → redact + draw cells + insert_textbox
    │   └── replace_image()     → redact + insert_image
    └── re-render thumbnails → update React canvas
    │
    ▼ (user downloads)
POST /export → StreamingResponse(PDF bytes)
```

## Why Key Decisions Were Made

**PyMuPDF + pdfplumber (not just one library)**
PyMuPDF is fast and precise for text/image operations but its table detection is unreliable. pdfplumber uses a completely different spatial algorithm that correctly identifies table structures. We use both: pdfplumber for table bounding boxes, PyMuPDF for everything else.

**File-backed sessions (not pure JWT)**
Pure stateless JWT cannot enforce single-session — once issued, a token is valid until expiry regardless of new logins. By persisting the current token nonce to `sessions.json`, a new login immediately invalidates the old token server-side.

**1 uvicorn worker**
With 2+ workers, each Python process has separate memory. An in-memory session dict would be split across workers — Worker 1 stores the token, Worker 2 doesn't → instant 401. Single worker + file-backed sessions solves this. For horizontal scaling, replace sessions.json with Redis.

**`insert_textbox` over `insert_text`**
`insert_text` places text at a single point and never wraps. `insert_textbox` takes a rectangle and wraps automatically. We also built `_resolve_font()` to map raw PDF font names (e.g. `"ArialMT"`, `"BCDEEE+Calibri"`) to valid PyMuPDF built-in aliases, because passing an unknown name makes `insert_textbox` fail silently leaving a blank white box.

**Proportional column widths**
Equal splits (`total_width / num_cols`) gave the same space to "Personal/Special Allowance" and "200". `_auto_col_widths()` measures the longest text in each column and distributes width proportionally.
