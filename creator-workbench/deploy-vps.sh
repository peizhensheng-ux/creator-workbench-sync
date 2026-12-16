#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/workbench"
WB_DIR="$APP_DIR/creator-workbench"
SITE_DIR="$APP_DIR/testedriglab"
WORKBENCH_PASSWORD="${WORKBENCH_PASSWORD:-4107131647Spzlzc001！}"
MONID_KEY="${MONID_KEY:-monid_live_iQYUp90QeSpt9RecT2gZpReS}"

echo "=== [1/6] Installing system packages (curl, python3, tar, ufw) ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg python3 tar

echo "=== [2/6] Installing Node.js 22 LTS ==="
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v)" != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node -v
npm -v

echo "=== [3/6] Installing @monid-ai/cli & configuring key ==="
npm install -g @monid-ai/cli
monid keys add --label vps --key "$MONID_KEY" || true
monid balance -j || true

echo "=== [4/6] Installing creator-workbench dependencies & building ==="
cd "$WB_DIR"
cat > .env.local <<EOF
WORKBENCH_PASSWORD=$WORKBENCH_PASSWORD
AUTH_SECRET=$(openssl rand -hex 24)
MONID_BIN=$(command -v monid)
EOF

# Update local_posts_dir in SQLite to Linux path if DB exists
if [ -f "$WB_DIR/data/workbench.db" ]; then
  node -e '
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync("./data/workbench.db");
    db.prepare("UPDATE settings SET local_posts_dir = ? WHERE id = 1").run("'"$SITE_DIR"'/content/posts");
  ' || true
fi

npm install
npm run build

echo "=== [5/6] Creating systemd service (port 3100) ==="
cat > /etc/systemd/system/creator-workbench.service <<EOF
[Unit]
Description=Creator Workbench (Next.js on port 3100)
After=network.target

[Service]
Type=simple
WorkingDirectory=$WB_DIR
EnvironmentFile=$WB_DIR/.env.local
ExecStart=$(command -v npm) run start
Restart=always
RestartSec=5
User=root

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable creator-workbench
systemctl restart creator-workbench

echo "=== [6/6] Opening port 3100 (if ufw is active) ==="
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 3100/tcp
fi

sleep 3
systemctl status creator-workbench --no-pager -l | head -n 15
echo "=== DONE! Visit http://$(curl -s ifconfig.me || echo 104.224.130.167):3100 ==="
