<div align="center">

<img src="https://img.shields.io/badge/PDF-Studio-2DD4BF?style=for-the-badge&logo=adobeacrobatreader&logoColor=white" alt="PDF Studio" height="50"/>

# PDF Studio

**A production-grade, browser-based PDF editor**  
Upload · Detect · Edit · Export — all from your browser

[![CI](https://github.com/Intruder0512/pdf-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Intruder0512/pdf-studio/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.111-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![PyMuPDF](https://img.shields.io/badge/PyMuPDF-1.24-FF6B35)
![License](https://img.shields.io/badge/License-MIT-green)
![Version](https://img.shields.io/badge/Version-4.0.0-blueviolet)

</div>

---

## What is PDF Studio?

PDF Studio is a full-stack web application that lets you **upload any PDF, detect all its content as editable blocks, modify them through a rich browser UI, and export a new PDF with all your changes** — without installing any desktop software.

Built with **Python FastAPI** on the backend and **React 18** on the frontend, deployed on **Ubuntu Server** behind **Nginx**, secured with **bcrypt + HMAC authentication**.

---

## ✨ Features

### 🔐 Secure Authentication
- Login screen with bcrypt password hashing
- HMAC-SHA256 signed session tokens (8-hour expiry)
- **Single-session enforcement** — logging in on a new device automatically signs out the previous session with a warning
- Token stored in `sessionStorage` (cleared on tab close)
- All API endpoints require `Authorization: Bearer <token>`

### 📝 Text Block Editing
- Click any detected text span to edit it
- Change **font family** (built-in + downloaded Google Fonts + custom uploads)
- Adjust **font size**, **color**, **background color**
- Toggle **Bold**, *Italic*, <u>Underline</u>
- Set alignment: Left / Center / Right
- Control **line height** and **opacity**
- Smart font name mapping — raw PDF font names like `"ArialMT"` automatically mapped to valid render aliases

### 📊 Table Editing
- Detect tables using **pdfplumber** (separate spatial algorithm from text extraction)
- Edit any cell directly in an expandable textarea
- Add / delete rows and columns
- Style header row with custom background color and border color
- **Auto column widths** — proportional to content length (no more equal-split that truncates long labels)
- Manual column width override per column
- Font size auto-scales to fit row height; retries with smaller size on overflow

### 🖼️ Image Replacement
- Replace any detected image with a local file upload
- Supports PNG, JPEG, WebP, GIF
- Fit modes: Fill (stretch) · Contain · Cover
- Opacity control
- Immediate canvas preview before export

### 🔖 Annotations
- **Highlight** — yellow/custom color area highlight
- **Underline** — line under text span
- **Strikeout** — line through text span
- **Sticky note** — text annotation pinned to position
- 6 preset colors + full color picker
- Existing PDF annotations detected and shown on load

### 📄 Page Management
- Visual thumbnail grid of all pages
- **Drag to reorder** pages
- **Delete** individual pages
- **Rotate** 90° per page
- **Insert blank page** after any page
- Changes applied atomically to the base PDF

### 🔎 OCR for Scanned PDFs
- Automatic detection of scanned pages (no extractable text spans)
- Orange "OCR" badge on scanned page thumbnails
- **Tesseract OCR** with confidence filtering (threshold: 30%)
- 8 languages: English, Hindi, French, German, Spanish, Chinese, Japanese, Arabic
- OCR results added as editable text blocks

### 🔤 Font Manager
- Browse **10 Google Font families** (Roboto, Poppins, Montserrat, Merriweather, etc.)
- One-click download — fonts saved to `backend/fonts/` and served as static files
- Upload custom **TTF / OTF** files (max 10 MB)
- All installed fonts immediately available in the text editor dropdown
- Delete fonts you no longer need

### ⌘ Command Palette
- Press **Ctrl+K** anywhere to open
- Fuzzy search over **18 commands**
- Categories: File, Edit, View, Pages, Tools, Annotate
- Keyboard navigation (↑↓ arrows + Enter)
- Full action coverage: export, undo, redo, zoom, OCR, font manager, page ops

### 🔍 Search & Replace
- Press **Ctrl+F** to open
- Search text across **all pages simultaneously**
- Yellow highlight overlays on matching text
- **Replace All** — applies replacement across every page in one click
- Case-sensitive toggle

### 💾 Save & Preview
- **Save Changes** button (green, in sidebar + right panel)
- Calls `/preview` endpoint — applies all edits server-side
- Re-renders page thumbnails and updates canvas **live**
- Edits baked into base PDF after save — subsequent export includes all changes
- **Ctrl+S** keyboard shortcut

### ↩ Undo / Redo
- 40-step edit history
- **Ctrl+Z** to undo, **Ctrl+Y** to redo
- History cleared after Save (edits become permanent)

### 🖱️ Drag to Reposition
- Every block overlay responds to mouse drag
- Drag text, table, or image blocks to any position on the page
- New position recorded and applied on export

---

## 🏗️ Architecture

```
Browser  ──HTTP──▶  Nginx :80
                     ├── /           → React SPA (frontend/build/)
                     ├── /api/*      → FastAPI :8000
                     └── /fonts-static/ → backend/fonts/

FastAPI (uvicorn, 1 worker, systemd)
  ├── /auth/login       bcrypt verify → HMAC token → sessions.json
  ├── /parse            PyMuPDF + pdfplumber → JSON blocks + thumbnails
  ├── /preview          apply edits → re-render thumbnails (live canvas)
  ├── /export           apply edits → stream PDF download
  ├── /pages/manage     delete / rotate / reorder pages
  ├── /search-replace   find → redact → reinsert
  ├── /ocr              pdf2image → pytesseract → text blocks
  └── /fonts/*          catalog / download / upload
```

---

## 🛠️ Tech Stack

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| Frontend | **React** | 18.3.1 | UI framework — hooks, components, state |
| HTTP Client | **Axios** | 1.7.2 | API calls, blob downloads, auth interceptor |
| Backend | **FastAPI** | 0.111.0 | Async REST API, file uploads, streaming |
| Server | **uvicorn** | 0.29.0 | ASGI server, systemd-managed |
| PDF Engine | **PyMuPDF** | 1.24.3 | Text/image/annotation extract + rewrite |
| Tables | **pdfplumber** | 0.11.0 | Table boundary detection |
| OCR | **pytesseract** | 0.3.10 | Tesseract wrapper, confidence filtering |
| OCR input | **pdf2image** | 1.17.0 | PDF → PIL images at 200 dpi |
| Validation | **Pydantic** | 2.7.1 | Request/response models |
| Auth | **bcrypt** | 4.1.3 | Password hashing (12 rounds) |
| Proxy | **Nginx** | — | Reverse proxy, static files, 60MB uploads |
| Process | **systemd** | — | Auto-start, restart on crash, .env loading |

---

## 📁 Project Structure

```
pdf-studio/
├── 📂 backend/
│   ├── main.py              ← FastAPI app (~950 lines, single file)
│   ├── requirements.txt     ← Python dependencies (pinned versions)
│   ├── .env.example         ← Credential template (copy to .env)
│   ├── fonts/               ← Downloaded/uploaded TTF files (git-ignored)
│   ├── cache/
│   │   └── sessions.json    ← Active sessions, survives restarts (git-ignored)
│   └── tests/
│       └── test_api.py      ← pytest tests (health, auth, upload validation)
│
├── 📂 frontend/
│   ├── public/index.html
│   └── src/
│       ├── App.js           ← Main application (auth gate, canvas, state)
│       ├── App.css          ← Dark theme design system (CSS variables)
│       ├── index.js
│       └── components/
│           ├── LoginScreen.js      ← Auth UI + kicked-session warning
│           ├── TextEditor.js       ← Font/size/color/style controls
│           ├── TableEditor.js      ← Cell grid + column width controls
│           ├── ImageEditor.js      ← Replace + fit mode + preview
│           ├── AnnotationEditor.js ← Type + color picker
│           ├── FontManager.js      ← Google Fonts + upload
│           ├── PageManager.js      ← Drag reorder thumbnail grid
│           ├── CommandPalette.js   ← Ctrl+K fuzzy command search
│           └── SearchReplace.js    ← Find + replace all
│
├── 📂 infra/
│   ├── nginx.conf           ← Production Nginx config
│   └── pdf-backend.service  ← systemd service (1 worker, loads .env)
│
├── 📂 docs/
│   ├── ARCHITECTURE.md      ← System design + key decisions
│   └── DEPLOYMENT.md        ← Step-by-step Ubuntu deployment
│
├── 📂 scripts/
│   ├── setup.sh             ← One-command install + credential setup
│   ├── run.sh               ← Start backend
│   └── change_password.sh   ← Update admin password safely
│
├── 📂 .github/workflows/
│   └── ci.yml               ← GitHub Actions: lint + build on every push
│
├── .gitignore
├── LICENSE                  ← MIT
└── README.md
```

---

## 🚀 Quick Start

### Prerequisites (Ubuntu 20.04 / 22.04 / 24.04)

```bash
sudo apt update && sudo apt install -y \
  python3 python3-pip python3-venv python3-dev \
  build-essential libffi-dev libssl-dev \
  poppler-utils tesseract-ocr tesseract-ocr-eng \
  nginx curl git

# Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### Deploy in 3 commands

```bash
git clone https://github.com/Intruder0512/pdf-studio.git /opt/pdf-studio
cd /opt/pdf-studio
bash scripts/setup.sh
```

The setup script will:
1. Install all Python packages into a virtual environment
2. Ask you to set a username and password (bcrypt-hashed)
3. Generate a random secret key
4. Build the React frontend
5. Create `backend/.env`

Then start:

```bash
bash scripts/run.sh
```

Open **http://your-server-ip** — the login screen appears.

### Default credentials (if you skip password setup)

```
Username: admin
Password: pdfstudio2024
```

> ⚠️ Change this immediately using `bash scripts/change_password.sh`

---

## 🔌 API Reference

All endpoints are under `/api/` when accessed through Nginx.

| Method | Endpoint | Auth | Description |
|--------|----------|:----:|-------------|
| `POST` | `/auth/login` | — | Authenticate → returns HMAC token |
| `POST` | `/auth/logout` | ✅ | Invalidate current session |
| `GET` | `/auth/verify` | ✅ | Check token validity |
| `GET` | `/health` | — | Server status + version |
| `POST` | `/parse` | ✅ | Upload PDF → pages with blocks + thumbnails |
| `POST` | `/preview` | ✅ | Apply edits → updated thumbnails (no download) |
| `POST` | `/export` | ✅ | Apply edits → download modified PDF |
| `POST` | `/pages/manage` | ✅ | Delete / reorder / rotate / insert pages |
| `POST` | `/search-replace` | ✅ | Find text + optional replace-all |
| `POST` | `/ocr` | ✅ | Tesseract OCR on selected pages |
| `GET` | `/fonts/catalog` | ✅ | List built-in + Google + installed fonts |
| `POST` | `/fonts/download` | ✅ | Download Google Font variant to server |
| `POST` | `/fonts/upload` | ✅ | Upload custom TTF / OTF (max 10 MB) |
| `DELETE` | `/fonts/{name}` | ✅ | Remove installed font |

### Login example

```bash
curl -X POST http://your-server/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"yourpassword"}'

# Response:
{
  "token": "eyJ...",
  "expires_in": 28800,
  "username": "admin",
  "kicked_previous_session": false
}
```

### Upload & parse a PDF

```bash
TOKEN="eyJ..."
curl -X POST http://your-server/api/parse \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@document.pdf"
```

---

## 🔒 Security

| Feature | Implementation |
|---------|---------------|
| Password storage | bcrypt (12 rounds) — hash stored in `.env`, never plain text |
| Session tokens | HMAC-SHA256 signed · `username\|expiry\|nonce\|sig` format |
| Single session | Nonce stored in `sessions.json` — new login invalidates old token immediately |
| Token expiry | 8 hours (configurable via `PDF_STUDIO_TOKEN_TTL`) |
| Input validation | Pydantic models on every endpoint + PDF magic bytes check |
| File uploads | Extension whitelist + magic bytes + 50 MB size cap |
| Font uploads | Path traversal protection + 10 MB size cap |
| CORS | Locked to `PDF_STUDIO_ORIGIN` env var (not wildcard `*`) |
| Credentials | In `.env` only — listed in `.gitignore`, never committed |
| System user | App runs as `pdfstudio` (no shell, no home dir) |
| File permissions | `.env` is `chmod 600` — readable only by `pdfstudio` |

---

## ⚙️ Configuration

All configuration is in `backend/.env`:

```env
PDF_STUDIO_USERNAME=admin
PDF_STUDIO_PASSWORD_HASH='$2b$12$...'   # generate with scripts/change_password.sh
PDF_STUDIO_SECRET=abc123...              # 64-char random hex — never change after deploy
PDF_STUDIO_ORIGIN=http://your-server-ip  # or https://yourdomain.com
PDF_STUDIO_TOKEN_TTL=28800               # session duration in seconds (8 hours)
DEBUG=false                              # set true to enable /api/docs Swagger UI
```

---

## 🗺️ Roadmap

### Near term
- [ ] Unit tests — pytest coverage for parse, text insert, table draw, auth
- [ ] Integration tests — upload → parse → edit → export flow
- [ ] Playwright end-to-end browser tests
- [ ] HTTPS setup script (Let's Encrypt / certbot)
- [ ] Rate limiting on API endpoints (slowapi)
- [ ] Structured audit logging (login, upload, edit, export events)

### Medium term
- [ ] Document storage — save PDFs with UUID, retrieve by ID
- [ ] Celery + Redis — async background processing for large PDFs
- [ ] Batch PDF processing — `/api/pdf/batch` endpoint
- [ ] HttpOnly cookie auth instead of sessionStorage

### Future
- [ ] Real-time collaboration — WebSocket multi-user editing
- [ ] AI text rewriting — Claude API integration
- [ ] Version history — restore any previous state
- [ ] SSO / SAML — Okta, Azure AD, Google Workspace
- [ ] Docker + Kubernetes — containerised deployment

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit your changes: `git commit -m 'feat: add my feature'`
4. Push to the branch: `git push origin feature/my-feature`
5. Open a Pull Request

Please ensure your code:
- Passes `flake8 backend/main.py --max-line-length=120`
- Builds successfully: `cd frontend && npm run build`
- Does not commit `.env` or any credentials

---

## 📄 License

[MIT License](LICENSE) — © 2026 Prashant Yadav

---

<div align="center">

**Built with ❤️ using FastAPI · React · PyMuPDF · pdfplumber · Tesseract**

[🐛 Report Bug](https://github.com/Intruder0512/pdf-studio/issues) · [✨ Request Feature](https://github.com/Intruder0512/pdf-studio/issues) · [📖 Architecture](docs/ARCHITECTURE.md) · [🚀 Deployment Guide](docs/DEPLOYMENT.md)

</div>
