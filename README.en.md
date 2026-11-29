# Bible Table · 同讀聖經

[![test](https://github.com/DL049/bible-table/actions/workflows/test.yml/badge.svg)](https://github.com/DL049/bible-table/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A self-hosted web app for reading the Bible with friends: shared reading plans, daily check-ins, comments and
prayer requests. Made for a small group of people who know each other.

**The interface is in Traditional Chinese.** Scripture can also be shown in Simplified Chinese or English (KJV).

[中文說明](README.md) · [Architecture](docs/ARCHITECTURE.md) (Chinese)

<img src="docs/screenshots/today.png" width="19%" alt="Today"> <img src="docs/screenshots/bible.png" width="19%" alt="Reader"> <img src="docs/screenshots/map.png" width="19%" alt="Maps"> <img src="docs/screenshots/xref.png" width="19%" alt="Cross references"> <img src="docs/screenshots/tools.png" width="19%" alt="Tools">

## Highlights

- No dependencies, no build step, no database: plain JavaScript and Node.js 18+.
- Phone first, installable to the home screen, light / sepia / dark.
- Reading plans, group sharing, cross references, maps, study sheets, memory verses, prayer journal.
- Invite-code sign-in, several devices per person, owner administration, backups.

## Quick start

```sh
git clone https://github.com/DL049/bible-table.git
cd bible-table
INVITE_CODE="a-long-code-of-your-own" npm start
```

Open <http://localhost:8080>. **The first person to join becomes the owner.**

On Windows: `powershell -ExecutionPolicy Bypass -File deploy\start-windows.ps1`.
With Docker: `INVITE_CODE=... docker compose up -d`.

Anything reachable from the internet **must be behind HTTPS** (a tunnel, or the examples in
[deploy/](deploy/)). The full guide is in [docs/SETUP.md](docs/SETUP.md) (Chinese).

## Settings

| Flag | Environment | Default | Meaning |
| --- | --- | --- | --- |
| `--invite` | `INVITE_CODE` | required, 8+ characters | Code for new members |
| `--port` | `PORT` | `8080` | |
| `--host` | `HOST` | `127.0.0.1` | Use `0.0.0.0` to accept other machines |
| `--data` | `DATA_DIR` | `./data` | Where data is stored |
| `--trust-proxy` | `TRUST_PROXY=1` / `private` | off | Read the visitor's address from your proxy |

## Privacy

Private notes are visible only to their author inside the app, but **whoever hosts the server can read all data**
on disk. See [SECURITY.md](SECURITY.md).

## Licence

Code: [MIT](LICENSE). Scripture, cross-reference data and fonts keep their own terms, see [NOTICE.md](NOTICE.md).
