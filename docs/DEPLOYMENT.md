# Deployment Guide

## Ubuntu Server (Production)

### 1. Clone & setup

```bash
git clone https://github.com/YOUR_USERNAME/pdf-studio.git /opt/pdf-studio
cd /opt/pdf-studio
bash scripts/setup.sh
```

### 2. Create a system user

```bash
sudo useradd --system --no-create-home --shell /bin/false pdfstudio
sudo chown -R pdfstudio:pdfstudio /opt/pdf-studio
sudo chmod 600 /opt/pdf-studio/backend/.env
```

### 3. Install systemd service

```bash
sudo cp infra/pdf-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable pdf-backend
sudo systemctl start pdf-backend
```

### 4. Configure Nginx

```bash
sudo cp infra/nginx.conf /etc/nginx/sites-available/pdf-studio
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -s /etc/nginx/sites-available/pdf-studio /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 5. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

### 6. HTTPS (recommended)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

## Useful Commands

```bash
# Check backend status
sudo systemctl status pdf-backend

# View live logs
sudo journalctl -u pdf-backend -f

# Restart after code changes
sudo systemctl restart pdf-backend

# Rebuild frontend after UI changes
cd /opt/pdf-studio/frontend && npm run build
sudo chmod -R 755 /opt/pdf-studio/frontend/build
sudo systemctl restart nginx

# Change password
bash /opt/pdf-studio/scripts/change_password.sh
sudo systemctl restart pdf-backend
```

## Updating from GitHub

```bash
cd /opt/pdf-studio
git pull origin main
sudo chown -R pdfstudio:pdfstudio .

# Reinstall Python deps if requirements.txt changed
cd backend && source venv/bin/activate && pip install -r requirements.txt && deactivate && cd ..

# Rebuild frontend
cd frontend && npm install --legacy-peer-deps && npm run build && cd ..

sudo chmod -R 755 frontend/build
sudo systemctl restart pdf-backend nginx
```
