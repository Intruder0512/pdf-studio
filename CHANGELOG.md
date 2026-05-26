# Changelog

All notable changes to PDF Studio are documented here.

---

## [4.0.0] — 2026-05-26 — Production Release

### Added
- 🔐 JWT-style authentication with bcrypt password hashing
- 🔐 Single-session enforcement — new login kicks old session with browser warning
- 🔐 File-backed session store (`sessions.json`) — survives server restarts
- 🔐 `POST /auth/logout` endpoint — invalidates nonce server-side
- 💾 `POST /preview` endpoint — apply edits and return updated thumbnails without downloading
- 💾 **Save & Preview Changes** button — live canvas update
- 🐛 `_resolve_font()` — maps raw PDF font names (ArialMT, BCDEEE+Calibri) to valid aliases
- 🐛 `insert_textbox` overflow retry loop — 4 attempts with progressive font-size reduction
- 🐛 `_auto_col_widths()` — proportional column widths based on content length
- 🔒 PDF magic bytes validation — rejects non-PDF uploads
- 🔒 Font upload size cap (10 MB)
- 🔒 Path traversal protection on font delete and font name resolution
- 🔒 CORS locked to `PDF_STUDIO_ORIGIN` env var
- 🔒 API docs (`/docs`) hidden in production unless `DEBUG=true`
- 🔒 Filename sanitisation on PDF export

### Fixed
- Text turns white after export (color tuple never None, safe fallback to black)
- Table text truncated on export (removed truncation loop, use `insert_textbox`)
- Image replacement corrupted bytes (strip data-URL prefix, fix base64 padding)
- Preview thumbnails not updating after save (atomic state update)
- Backend crashed on restart due to in-memory session loss
- 2-worker split brain — tokens valid on Worker 1, unknown on Worker 2

---

## [3.0.0] — 2026-05-25 — Tier 1 Enhancements

### Added
- 🔎 OCR support — Tesseract + pdf2image for scanned PDFs (8 languages)
- 🖱️ Drag to reposition blocks on canvas
- 🔍 Multi-page search & replace with Replace All button
- 🔖 Annotations — highlight, underline, strikeout, sticky note
- ⌘ Command palette — Ctrl+K with 18 commands and fuzzy search
- 📄 Page Manager — drag reorder, delete, rotate, insert blank pages
- 📄 `POST /pages/manage` endpoint
- 🔎 `POST /ocr` endpoint
- 🏷️ Scanned page detection + OCR badge on thumbnails

---

## [2.0.0] — 2026-05-24 — Production-Grade Editor

### Added
- 🔤 Font Manager — download Google Fonts, upload custom TTF/OTF
- 🔤 `GET /fonts/catalog`, `POST /fonts/download`, `POST /fonts/upload` endpoints
- 🔤 Built-in font alias dropdown in Text Editor
- ↩ Undo/Redo — 40-step history
- 🔍 Search & Replace panel (Ctrl+F)
- 📊 Table Editor with per-column width controls
- 📝 Rich Text Editor — bold/italic/underline/align/line-height/opacity
- 📝 Edit summary sidebar tab
- 🎨 Dark theme design system (CSS variables)
- 🏷️ Block type filtering (All / Text / Table / Image)
- 🏷️ Page edit badges on thumbnail strip
- ⌨️ Keyboard shortcuts — Ctrl+Z, Ctrl+Y, Ctrl+F, Ctrl+S, Delete, Escape

### Fixed
- Table text not showing (font size formula overflow)
- Image replacement not working (base64 decode of data-URL)

---

## [1.0.0] — 2026-05-23 — Initial PoC

### Added
- Upload PDF via drag-and-drop
- Detect text spans, tables, images with bounding box overlays
- Basic text content editing
- Table cell editing
- Image replacement
- Export modified PDF
- `POST /parse` and `POST /export` endpoints
- React frontend with page thumbnail strip
- FastAPI backend with PyMuPDF + pdfplumber
- systemd service + Nginx config
