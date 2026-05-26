# Contributing to PDF Studio

Thank you for your interest in contributing!

---

## Getting Started

### Fork and clone

```bash
git clone https://github.com/YOUR_USERNAME/pdf-studio.git
cd pdf-studio
```

### Set up backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
pip install flake8 black pytest httpx pytest-asyncio
```

### Set up frontend

```bash
cd frontend
npm install --legacy-peer-deps
npm install ajv@^8 --legacy-peer-deps
```

### Set up credentials

```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your local settings
```

### Run locally

**Backend** (terminal 1):
```bash
cd backend
source venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend** (terminal 2):
```bash
cd frontend
npm start
```

Open http://localhost:3000

---

## Code Standards

### Backend (Python)

- Follow **PEP 8**
- Max line length: **120 characters**
- Use type hints on all function signatures
- Use `Optional[X]` not `X | None` for compatibility
- Document functions with docstrings for anything non-obvious

Lint before pushing:
```bash
flake8 backend/main.py --max-line-length=120 --max-complexity=12
black --check --line-length 120 backend/main.py
```

Auto-format:
```bash
black --line-length 120 backend/main.py
```

### Frontend (JavaScript)

- Functional components with hooks only (no class components)
- `useCallback` for functions passed as props
- Descriptive variable names — no single-letter variables except loop counters
- CSS via `App.css` CSS variables — no inline styles except for dynamic values

---

## Running Tests

```bash
cd backend
source venv/bin/activate
pytest tests/ -v
```

---

## Pull Request Process

1. **Branch naming:** `feature/description`, `fix/description`, `docs/description`
2. **Commit messages:** use conventional commits format:
   - `feat: add annotation export`
   - `fix: table text truncated on narrow columns`
   - `docs: update deployment guide`
   - `chore: bump PyMuPDF to 1.25`
3. **One concern per PR** — don't mix features with bug fixes
4. **Update CHANGELOG.md** under `[Unreleased]` section
5. **All CI checks must pass** before merge

---

## Reporting Issues

When reporting a bug, please include:

1. What you did (steps to reproduce)
2. What you expected to happen
3. What actually happened
4. Browser + OS
5. Any error messages from the browser console or server logs (`journalctl -u pdf-backend -n 50`)

---

## Security Issues

Please **do not** open public GitHub issues for security vulnerabilities.
Email directly instead. We will respond within 48 hours.
