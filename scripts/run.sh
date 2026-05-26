#!/usr/bin/env bash
# ================================================================
#  PDF Studio – Start backend (use after setup.sh)
#  For production: use systemd instead (infra/pdf-backend.service)
# ================================================================
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

GREEN='\033[0;32m'; CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

# Load env
[ -f backend/.env ] && { set -a; source backend/.env; set +a; echo -e "${GREEN}✔ Loaded backend/.env${NC}"; }

echo -e "\n${BOLD}Starting PDF Studio…${NC}"
cd backend
source venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8000 --workers 1 &
BACKEND_PID=$!
deactivate
cd ..

sleep 2
echo -e "${CYAN}▶ Backend  → http://localhost:8000${NC}"
echo -e "${CYAN}▶ API docs → http://localhost:8000/docs  (only if DEBUG=true)${NC}"
echo -e "\n${GREEN}${BOLD}✔ Running — open ${PDF_STUDIO_ORIGIN:-http://localhost} in your browser${NC}"
echo -e "  Ctrl+C to stop\n"

trap "kill $BACKEND_PID 2>/dev/null; echo 'Stopped.'" EXIT INT
wait $BACKEND_PID
