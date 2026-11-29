#!/bin/sh
# Install or update the app on a Raspberry Pi (Raspberry Pi OS / Debian).
# Run from the copied project folder:  sudo sh deploy/install-pi.sh
set -eu
[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
SRC="$(cd "$(dirname "$0")/.." && pwd)"

command -v node >/dev/null 2>&1 || { echo "Node.js is missing:  sudo apt update && sudo apt install -y nodejs"; exit 1; }
[ "$(node -p 'Number(process.versions.node.split(".")[0])')" -ge 18 ] || { echo "Node 18 or newer is needed (found $(node -v))."; exit 1; }

id bible-table >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin bible-table
# copy the web app and the server as they are (test pages left out)
rm -rf /opt/bible-table/web /opt/bible-table/server
install -d -m 755 /opt/bible-table
cp -R "$SRC/web" "$SRC/server" /opt/bible-table/
rm -f /opt/bible-table/web/_*.html
chown -R root:root /opt/bible-table
chmod -R u=rwX,go=rX /opt/bible-table

if [ ! -f /etc/bible-table.env ]; then
  CODE="$(head -c 12 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  (umask 077; echo "INVITE_CODE=$CODE" > /etc/bible-table.env)
  echo "A new invite code was written to /etc/bible-table.env (see it with: sudo cat /etc/bible-table.env)"
fi

install -m 644 "$SRC/deploy/bible-table.service" /etc/systemd/system/bible-table.service
systemctl daemon-reload
systemctl enable bible-table >/dev/null
systemctl restart bible-table
sleep 1
systemctl --no-pager --lines=5 status bible-table
echo "Running on http://127.0.0.1:8080 (this machine only). Next: set up the tunnel, see deploy/PI.md."
