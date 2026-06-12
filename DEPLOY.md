# Deploying the Church Management System to Hostinger

This app is a **Next.js server** that stores data in a **SQLite file** (`church.db`)
using Node's built-in `node:sqlite`. It therefore needs:

- **Node.js ≥ 22.5** (developed/tested on Node 24)
- A **persistent, writable filesystem** for `church.db`
- A long-running Node process

➡️ **Use a Hostinger VPS (KVM 1 or higher).** Shared "Web Hosting" plans are not
suitable (old Node, no persistent Node server).

---

## Environment variables

Create `.env.local` on the server (it is git-ignored, so it is never uploaded):

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=use-a-strong-password
SESSION_SECRET=generate-with-openssl-rand-hex-32
```

Generate a fresh `SESSION_SECRET` for production:

```bash
openssl rand -hex 32
```

`SESSION_SECRET` signs the admin login cookie. If it is missing the app falls back
to an insecure development secret — **always set a real one in production.**

---

## Part A — Prepare your code (on your PC)

1. Create a **private** GitHub repository.
2. Push your code:

```bash
git add .
git commit -m "Ready for deployment"
git remote add origin https://github.com/YOUR_USERNAME/church-system.git
git push -u origin main
```

`.env.local` and `church.db` are git-ignored — your password and data stay off GitHub.

---

## Part B — Buy the VPS

1. hPanel → **VPS** → choose **KVM 1**.
2. OS template: **Ubuntu 24.04** (plain).
3. Set and save a **root password**.
4. Note the server **IP address** (hPanel → VPS → Overview).

---

## Part C — Set up the server

```bash
# 1. Connect
ssh root@YOUR_VPS_IP

# 2. Install Node 24 + Git
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt-get install -y nodejs git
node --version           # expect v24.x

# 3. Get the code
git clone https://github.com/YOUR_USERNAME/church-system.git /var/www/church
cd /var/www/church

# 4. Create the env file (see "Environment variables" above)
cat > .env.local <<'EOF'
ADMIN_USERNAME=admin
ADMIN_PASSWORD=use-a-strong-password
SESSION_SECRET=PASTE-output-of-openssl-rand-hex-32
EOF

# 5. Install, build, test
npm install
npm run build
npm run start            # visit http://YOUR_VPS_IP:3000 then Ctrl+C

# 6. Keep it running with PM2
npm install -g pm2
pm2 start "npm run start" --name church
pm2 startup              # run the command it prints back
pm2 save
```

`church.db` is created automatically on first run and starts empty.

---

## Part D — Domain + HTTPS (Nginx + Let's Encrypt)

```bash
apt-get install -y nginx
nano /etc/nginx/sites-available/church
```

Paste (replace `yourdomain.com`):

```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable it and add SSL:

```bash
ln -s /etc/nginx/sites-available/church /etc/nginx/sites-enabled/
nginx -t
systemctl restart nginx

apt-get install -y certbot python3-certbot-nginx
certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Point your domain's DNS **A records** (`@` and `www`) at the VPS IP
(hPanel → Domains → DNS Zone Editor).

Visit **https://yourdomain.com** — you're live.

---

## Part E — Maintenance

**Update after pushing new code:**

```bash
cd /var/www/church
git pull
npm install
npm run build
pm2 restart church
```

**Back up the database (one file):**

```bash
cp /var/www/church/church.db ~/church-backup-$(date +%F).db
```

Consider a nightly cron job for backups.
