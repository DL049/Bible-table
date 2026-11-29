#!/bin/sh
# Copy the data somewhere safe (another disk, a mounted share). Keeps the newest 30.
#   sudo sh deploy/backup.sh /mnt/usb/bible-table
# Daily at 03:10, in `sudo crontab -e`:
#   10 3 * * * sh /home/pi/bible-table/deploy/backup.sh /mnt/usb/bible-table
set -eu
DEST="${1:?Usage: backup.sh <folder>}"
DATA="${DATA_DIR:-/var/lib/bible-table}"
umask 077
mkdir -p "$DEST"
node /opt/bible-table/server/admin.js backup "$DEST/bible-table-$(date +%Y%m%d-%H%M%S).json" --data "$DATA"
ls -1 "$DEST"/bible-table-*.json | sort | head -n -30 | while read -r old; do rm -- "$old"; done
