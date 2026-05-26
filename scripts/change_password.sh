#!/usr/bin/env bash
# ================================================================
#  PDF Studio – Change admin password
# ================================================================
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT/backend"
source venv/bin/activate

echo -n "New password: "; read -rs PW; echo ""
HASH=$(python3 -c "
import bcrypt, sys
print(bcrypt.hashpw(sys.argv[1].encode(), bcrypt.gensalt(12)).decode())
" "$PW")

echo "Hash generated: $HASH"

# Update .env in place
if grep -q "PDF_STUDIO_PASSWORD_HASH" .env; then
  sed -i "s|PDF_STUDIO_PASSWORD_HASH=.*|PDF_STUDIO_PASSWORD_HASH='${HASH}'|" .env
  echo "✔ .env updated"
else
  echo "PDF_STUDIO_PASSWORD_HASH='${HASH}'" >> .env
  echo "✔ Hash appended to .env"
fi

deactivate
echo "Restart the service: sudo systemctl restart pdf-backend"
