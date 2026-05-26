# PDF Studio

A production-grade, browser-based PDF editor. Upload a PDF, edit text blocks, tables, and images with live preview, and export the modified PDF — all from a web browser with secure login.

![PDF Studio](docs/screenshot.png)

## Features

- 🔐 **Secure login** — bcrypt password hashing, HMAC-signed session tokens, single-session enforcement
- 📝 **Text editing** — font, size, color, bold/italic/underline, alignment, custom fonts
- 📊 **Table editing** — cell-by-cell editing, add/remove rows & columns, header styling, auto column widths
- 🖼️ **Image replacement** — upload any image to replace an existing PDF image block
- 🔖 **Annotations** — highlight, underline, strikeout, sticky notes
- 📄 **Page management** — drag reorder, delete, rotate, insert blank pages
- 🔎 **OCR support** — Tesseract OCR for scanned PDFs in 8+ languages
- 🔤 **Font manager** — download Google Fonts or upload custom TTF/OTF
- ⌘ **Command palette** — Ctrl+K for quick access to all actions
- 💾 **Save & Preview** — live canvas update without downloading
- ↩ **Undo/Redo** — 40-step history

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 |
| Backend | Python FastAPI + uvicorn |
| PDF parsing | PyMuPDF (fitz) |
| Table detection | pdfplumber |
| OCR | Tesseract + pytesseract + pdf2image |
| Auth | bcrypt + HMAC-SHA256 tokens |
| Proxy | Nginx |
| Process manager | systemd |

## Quick Start (Ubuntu Server)

### Prerequisites

```bash
sudo apt update && sudo apt install -y \
  python3 python3-pip python3-venv python3-dev \
  build-essential libffi-dev libssl-dev \
  poppler-utils tesseract-ocr tesseract-ocr-eng \
  nginx curl git
```

Install Node.js 20:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### Deploy

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/pdf-studio.git
cd pdf-studio

# 2. Run setup (creates .env, installs deps, builds frontend)
bash scripts/setup.sh

# 3. Start the application
bash scripts/run.sh
```

Open **http://your-server-ip** in your browser.

### Default credentials

```
Username: admin
Password: pdfstudio2024
```

**Change immediately** — see [Configuration](#configuration).

## Configuration

All configuration lives in `backend/.env` (created by setup script):

```env
PDF_STUDIO_USERNAME=admin
PDF_STUDIO_PASSWORD_HASH='$2b$12$...'   # bcrypt hash
PDF_STUDIO_SECRET=<64-char hex>          # token signing key
PDF_STUDIO_ORIGIN=http://your-server-ip
PDF_STUDIO_TOKEN_TTL=28800               # 8 hours
DEBUG=false
```

### Change password

```bash
cd backend
source venv/bin/activate
python3 -c "
import bcrypt
pw = input('New password: ').encode()
print(bcrypt.hashpw(pw, bcrypt.gensalt(rounds=12)).decode())
"
# Paste the output into .env → PDF_STUDIO_PASSWORD_HASH='$2b$...'
systemctl restart pdf-backend
```

## Project Structure

```
pdf-studio/
├── backend/
│   ├── main.py              # FastAPI application (single file)
│   ├── requirements.txt     # Python dependencies
│   ├── fonts/               # Downloaded/uploaded font files (git-ignored)
│   └── cache/
│       └── sessions.json    # Active login sessions (git-ignored)
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.js           # Main application
│   │   ├── App.css          # Dark theme design system
│   │   ├── index.js
│   │   └── components/
│   │       ├── LoginScreen.js
│   │       ├── TextEditor.js
│   │       ├── TableEditor.js
│   │       ├── ImageEditor.js
│   │       ├── AnnotationEditor.js
│   │       ├── FontManager.js
│   │       ├── PageManager.js
│   │       ├── CommandPalette.js
│   │       └── SearchReplace.js
│   └── package.json
├── infra/
│   ├── nginx.conf           # Nginx reverse proxy config
│   └── pdf-backend.service  # systemd service file
├── docs/
│   └── Master_Instructions.md
├── scripts/
│   ├── setup.sh             # One-time setup script
│   └── run.sh               # Start both servers
└── .github/
    └── workflows/
        └── ci.yml           # GitHub Actions CI
```

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/login` | ❌ | Get session token |
| POST | `/auth/logout` | ✅ | Invalidate session |
| GET | `/auth/verify` | ✅ | Check token validity |
| GET | `/health` | ❌ | Server status |
| POST | `/parse` | ✅ | Upload PDF → blocks + thumbnails |
| POST | `/preview` | ✅ | Apply edits → updated thumbnails |
| POST | `/export` | ✅ | Apply edits → download PDF |
| POST | `/pages/manage` | ✅ | Delete/reorder/rotate pages |
| POST | `/search-replace` | ✅ | Find & replace across pages |
| POST | `/ocr` | ✅ | Run Tesseract OCR on pages |
| GET | `/fonts/catalog` | ✅ | List available fonts |
| POST | `/fonts/download` | ✅ | Download Google Font |
| POST | `/fonts/upload` | ✅ | Upload custom TTF/OTF |

## Deployment on Ubuntu Server

### systemd service

```bash
sudo cp infra/pdf-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable pdf-backend
sudo systemctl start pdf-backend
```

### Nginx

```bash
sudo cp infra/nginx.conf /etc/nginx/sites-available/pdf-studio
sudo ln -s /etc/nginx/sites-available/pdf-studio /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### Enable HTTPS (recommended)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit your changes: `git commit -m 'Add my feature'`
4. Push to the branch: `git push origin feature/my-feature`
5. Open a Pull Request

## Roadmap

- [ ] Unit tests (pytest)
- [ ] Integration tests
- [ ] Playwright end-to-end tests
- [ ] HTTPS / Let's Encrypt setup script
- [ ] Rate limiting (slowapi)
- [ ] Structured audit logging
- [ ] Celery + Redis for async processing
- [ ] Document ID storage (PostgreSQL)
- [ ] Real-time collaboration (WebSocket)
- [ ] AI text rewriting (Claude API)

## License

MIT License — see [LICENSE](LICENSE) for details.
