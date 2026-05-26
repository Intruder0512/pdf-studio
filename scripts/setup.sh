#!/usr/bin/env bash
# ================================================================
#  PDF Studio – One-time Setup Script
#  Run once after cloning: bash scripts/setup.sh
# ================================================================
set -e
CYAN='\033[0;36m'; GREEN='\033[0;32m'; YELLOW='\033[0;33m'; BOLD='\033[1m'; NC='\033[0m'
log()  { echo -e "${CYAN}▶ $1${NC}"; }
ok()   { echo -e "${GREEN}✔ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }

# Detect project root (script lives in scripts/)
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

echo -e "\n${BOLD}PDF Studio – Setup${NC}\n"

# ── System packages ────────────────────────────────────────────
log "Installing system packages…"
sudo apt-get update -qq
sudo apt-get install -y -qq \
  python3 python3-pip python3-venv python3-dev \
  build-essential libffi-dev libssl-dev \
  poppler-utils tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin \
  nginx curl git
ok "System packages installed"

# ── Node.js 20 ─────────────────────────────────────────────────
if ! command -v node &>/dev/null || [[ "$(node -v)" < "v18" ]]; then
  log "Installing Node.js 20 LTS…"
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - -qq
  sudo apt-get install -y nodejs -qq
fi
ok "Node $(node -v) · npm $(npm -v)"

# ── Python venv ────────────────────────────────────────────────
log "Setting up Python virtual environment…"
cd backend
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip -q
pip install -q -r requirements.txt
ok "Python packages installed"
deactivate
cd ..

# ── Create required directories ────────────────────────────────
mkdir -p backend/fonts backend/cache
ok "Runtime directories created"

# ── Credentials setup ─────────────────────────────────────────
ENV_FILE="backend/.env"
if [ ! -f "$ENV_FILE" ]; then
  warn "No .env found — creating one now."
  echo -n "Enter admin username [admin]: "; read -r USERNAME; USERNAME=${USERNAME:-admin}
  echo -n "Enter password (min 8 chars): "; read -rs PASSWORD; echo ""

  if [ ${#PASSWORD} -lt 8 ]; then
    warn "Password too short — using default 'pdfstudio2024'. CHANGE THIS."
    PASSWORD="pdfstudio2024"
  fi

  PW_HASH=$(cd backend && source venv/bin/activate && python3 -c "
import bcrypt, sys
print(bcrypt.hashpw(sys.argv[1].encode(), bcrypt.gensalt(12)).decode())
" "$PASSWORD" && deactivate)

  SECRET=$(python3 -c "import secrets; print(secrets.token_hex(32))")

  cat > "$ENV_FILE" << ENVEOF
PDF_STUDIO_USERNAME=${USERNAME}
PDF_STUDIO_PASSWORD_HASH='${PW_HASH}'
PDF_STUDIO_SECRET=${SECRET}
PDF_STUDIO_ORIGIN=http://$(curl -s ifconfig.me 2>/dev/null || echo "localhost")
PDF_STUDIO_TOKEN_TTL=28800
DEBUG=false
ENVEOF
  chmod 600 "$ENV_FILE"
  ok ".env created"
  warn "Keep backend/.env private — it is in .gitignore and will never be committed."
else
  ok ".env already exists — skipping"
fi

# ── React build ────────────────────────────────────────────────
log "Building React frontend…"
cd frontend
npm install --legacy-peer-deps -q
npm install ajv@^8 --legacy-peer-deps -q
npm run build
ok "Frontend built → frontend/build/"
cd ..

echo -e "\n${GREEN}${BOLD}✔ Setup complete!${NC}"
echo -e "Start the app: ${BOLD}bash scripts/run.sh${NC}"
echo -e "Then open:     ${BOLD}http://$(grep PDF_STUDIO_ORIGIN backend/.env | cut -d= -f2)${NC}\n"
