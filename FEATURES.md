# PDF Studio — Feature Reference

Complete reference for all features in PDF Studio v4.

---

## 1. Authentication & Session Security

### Login
- Username + password form with show/hide password toggle
- `POST /auth/login` → returns HMAC-SHA256 signed token
- Token format: `base64(username|expiry|nonce|signature)`
- Session stored in `sessionStorage` (auto-cleared on tab close)

### Single-session enforcement
When you log in while another session is already active:
- Backend detects existing nonce in `sessions.json`
- Returns `kicked_previous_session: true` in response
- Browser shows a **yellow warning**: *"Another session was active and has been signed out. Proceed?"*
- User must click **Yes, sign me in** to confirm
- The old session immediately gets 401 on its next request → auto-redirected to login

### Token expiry
- Default: 8 hours (`PDF_STUDIO_TOKEN_TTL=28800`)
- Any 401 response from the API auto-logs out the browser
- Logout button (⏻) in sidebar calls `POST /auth/logout` to invalidate the nonce server-side

---

## 2. PDF Upload & Parsing

### Upload
- Drag-and-drop or click the sidebar upload zone
- Validates: `.pdf` extension + PDF magic bytes (`%PDF`) + 50 MB size cap
- Non-PDF files rejected with a clear error message

### Block detection
Three types of blocks are detected and shown as coloured overlays:

| Block type | Overlay color | Detection method |
|------------|--------------|------------------|
| Text span | Blue | PyMuPDF `get_text("dict")` — font, size, color, bold/italic flags |
| Table | Amber | pdfplumber spatial algorithm — rows, columns, cell bounding boxes |
| Image | Green | PyMuPDF `get_images()` — xref, dimensions, binary data |
| Annotation | Purple | PyMuPDF `annots()` — existing PDF highlights/notes |

### Scanned page detection
- Pages with zero text spans are marked `is_scanned: true`
- Orange "OCR" badge shown on thumbnail
- Prompt to run OCR appears automatically

---

## 3. Text Editing

### How it works
1. Click a blue text overlay → right panel shows Text Editor
2. Edit content, change font/size/color
3. Click **💾 Save & Preview Changes** → backend applies edit and returns updated thumbnail
4. Canvas updates live — you see the result immediately

### Font resolution
Raw PDF font names (e.g. `"ArialMT"`, `"BCDEEE+Calibri"`) are mapped to valid PyMuPDF aliases:

| Raw PDF name | Resolved to |
|-------------|-------------|
| ArialMT, Helvetica | `helv` (Helvetica) |
| Arial-BoldMT | `hebo` (Helvetica Bold) |
| TimesNewRomanPSMT | `tiro` (Times Roman) |
| CourierNewPSMT | `cour` (Courier) |
| Any unrecognised name | `helv` (safe fallback) |

### Overflow handling
If text doesn't fit the block's original height:
1. First attempt: original font size, 3× expanded height rect
2. Second attempt: 80% of original font size
3. Third attempt: 64% of original font size, rect expanded to page bottom
4. Fourth attempt: 51% font size as last resort

---

## 4. Table Editing

### Column widths
The `_auto_col_widths()` algorithm:
1. Measures the longest text string (by character count) in each column
2. Assigns column width proportional to that length
3. Enforces a minimum of 8% of total table width per column
4. Re-scales all columns to sum exactly to the table width

Example: a 4-column table with columns "Description", "Qty", "Rate", "Amount"
gets roughly 40% / 20% / 20% / 20% distribution instead of 25% / 25% / 25% / 25%.

### Cell text rendering
- Uses PyMuPDF `insert_textbox()` — text wraps inside the cell automatically
- Never truncated — if overflow detected (negative return), font size reduces by 20% and retries
- Header row rendered in **Helvetica Bold** (`hebo`), body rows in Helvetica (`helv`)

---

## 5. Image Replacement

### Process
1. Click a green image overlay → right panel shows Image Editor
2. Click **📂 Replace Image** → file picker opens
3. Select PNG/JPEG/WebP/GIF
4. Preview updates immediately in the editor panel
5. Green banner: *"New image selected — click Save Changes to apply"*
6. Click Save → backend redacts original image area, inserts new image bytes

### Fit modes
| Mode | Behaviour |
|------|-----------|
| Fill | Stretches image to exactly fill the block rectangle |
| Contain | Scales image to fit inside block, preserving aspect ratio |
| Cover | Scales and crops image to fill block, preserving aspect ratio |

---

## 6. Annotations

| Type | PyMuPDF method | Visual |
|------|---------------|--------|
| Highlight | `add_highlight_annot()` | Colored area behind text |
| Underline | `add_underline_annot()` | Line under text |
| Strikeout | `add_strikeout_annot()` | Line through text |
| Sticky note | `add_text_annot()` | Pin icon with popup text |

Add from: sidebar annotation bar, command palette, or keyboard shortcut.
Position and resize by dragging the overlay.

---

## 7. Page Management

| Operation | How |
|-----------|-----|
| Reorder | Drag thumbnails in the Page Manager modal |
| Delete | Click 🗑 on any thumbnail |
| Rotate | Click 🔄 — rotates 90° clockwise |
| Insert blank | Click + next to any thumbnail |
| Apply | Click **✓ Apply order** — changes written to base PDF |

All operations call `POST /pages/manage` which uses PyMuPDF's `doc.select()`, `doc.delete_page()`, `page.set_rotation()`, and `doc.insert_page()`.

---

## 8. OCR

### When to use
- Upload a scanned PDF (e.g. photographed document, fax)
- Pages show orange "OCR" badge in thumbnail strip
- Click **🔎 OCR** in sidebar

### Process
1. `pdf2image.convert_from_bytes()` renders pages at 200 dpi
2. `pytesseract.image_to_data()` returns word-level bounding boxes with confidence scores
3. Words with confidence < 30 are discarded
4. Remaining words become editable text blocks
5. Blocks added to the current page's block list

### Supported languages
English, Hindi, French, German, Spanish, Chinese (Simplified), Japanese, Arabic.
Add more by installing `tesseract-ocr-<lang>` packages.

---

## 9. Font Manager

### Built-in fonts (always available)
Helvetica, Helvetica Bold, Helvetica Oblique, Times Roman, Times Bold, Times Italic, Courier, Courier Bold, Courier Oblique

### Google Fonts catalog
Roboto, Lato, Montserrat, Poppins, Merriweather, Nunito, Raleway (Regular + Bold variants)

### Download process
1. Click **🔤 Fonts** → Font Manager modal
2. Browse Google Fonts tab
3. Click a variant (e.g. "Roboto Regular") → backend downloads from `fonts.gstatic.com`
4. File saved to `backend/fonts/Roboto_Regular.ttf`
5. Served as static file via `/fonts-static/`
6. Immediately available in Text Editor font dropdown

### Custom upload
Drag-and-drop or browse `.ttf` / `.otf` files onto the Upload tab.
Max file size: 10 MB. Filename sanitised to prevent path traversal.

---

## 10. Command Palette

Press **Ctrl+K** to open. Type to filter 18 commands:

| Group | Commands |
|-------|---------|
| File | Export PDF, Open PDF |
| Edit | Undo, Redo, Search & Replace, Delete selected block |
| Select | Select all text, Select all tables, Select all images |
| View | Zoom in, Zoom out, Reset zoom |
| Tools | Font manager, OCR |
| Pages | Insert blank page, Delete current page, Rotate page 90° |
| Annotate | Add highlight, Add sticky note |

---

## 11. Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+S` | Save & Preview changes |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+Shift+Z` | Redo (alternative) |
| `Ctrl+F` | Open Search & Replace |
| `Ctrl+K` | Open Command Palette |
| `Delete` | Delete selected block (when not in text input) |
| `Escape` | Close modal / deselect block |

---

## 12. Export

`POST /export` applies all pending edits to the original PDF bytes:

1. For each edited text block: redact original area → `insert_textbox` new content
2. For each replaced image: redact original area → `insert_image` new bytes
3. For each edited table: redact original area → draw cells → `insert_textbox` each cell
4. For each deleted block: redact with white fill
5. For each annotation: `add_highlight_annot` / `add_underline_annot` etc.
6. `doc.save(garbage=4, deflate=True, clean=True)` — optimised output
7. Stream as `application/pdf` with `Content-Disposition: attachment`

The downloaded file is named `originalname_edited.pdf`.
