# Automatic, hidden activation for JINI Desktop

The website never shows an activation code. When a signed-in user downloads JINI Desktop from this website, the backend writes a **one-time activation token** into the installer as it streams to the browser. On first launch the app reads that token and activates itself. The user types and sees nothing.

**This repository contains no desktop code.** The desktop app must be updated to do steps 3 and 4 below. Until it is, use *Admin → Activations → "Allow the old manual activation code"* so people can still activate with the old screen.

## How it works
1. **Download** (`GET /api/download/windows` or `/macos`, signed-in users only). The server fetches your installer from the download URL configured in Admin → Website → Downloads, creates a random 256-bit token, stores only its HMAC (linked to the account and a download record), and streams the installer with the token written into a reserved slot. The file size never changes.
2. **Install** as normal. Nothing is displayed.
3. **First launch**: read the token from the app's own slot (below) and the machine id hash (same `deviceHash` as `/api/device/start`: `SHA256("jini-device-v1:" + machineId)`).
4. `POST /api/device/auto-activate`
   ```json
   { "token": "<43 chars>", "deviceHash": "<64 hex>", "deviceName": "DESKTOP-ABC", "os": "Windows 11", "appVersion": "1.0.0" }
   ```
   `deviceName`, `os` and `appVersion` are optional and only shown to the admin. Success (`200`):
   ```json
   { "ok": true, "deviceToken": "...", "trial": { "state": "trial_active", "daysLeft": 7, ... }, "message": "..." }
   ```
   Store `deviceToken` (OS keyring preferred) and poll `GET /api/device/status` with `Authorization: Bearer <deviceToken>` exactly as today. Then **overwrite or ignore the token**: it is already spent.

| HTTP | `code` | Meaning |
|---|---|---|
| 400 | `BAD_REQUEST` | malformed token or device hash |
| 401 | `INVALID_TOKEN` / `EXPIRED` | unknown, already used, revoked or expired (tell the user to download again from the website) |
| 403 | `DISABLED` | account deactivated |
| 409 | `ACCOUNT_ON_OTHER_DEVICE` | this account is already active on another computer |
| 429 | `RATE` / `BUSY` | slow down / retry shortly |
| 502/503 | `UNAVAILABLE` | server problem; the token is **not** consumed, retry later |

## The activation slot (put this in the app/installer build)
The installer must contain this exact 92-byte ASCII string, once, in an **unsigned data area that the program reads at runtime** (mark it `volatile`/read it through a pointer so the compiler cannot fold it away):
```
@@JINI_ACTIVATION_SLOT_V1:################################################################@@
```
(`#` x 64 between the prefix and the closing `@@`.) The server replaces the 64 `#` characters with the token padded with `.`. To read it: find the prefix, take the next 64 characters, strip trailing `.`. If the characters are still `#`, the file was not personalised (for example it was downloaded outside the website), so fall back to the old flow.

```python
import re, hashlib, requests
data = open(sys.executable if getattr(sys, "frozen", False) else __file__, "rb").read()
m = re.search(rb"@@JINI_ACTIVATION_SLOT_V1:([A-Za-z0-9_\-\.#]{64})@@", data)
slot = m.group(1).decode() if m else ""
token = slot.rstrip(".") if slot and "#" not in slot else None
if token:
    r = requests.post("https://YOUR-DOMAIN/api/device/auto-activate",
        json={"token": token, "deviceHash": device_hash, "deviceName": platform.node(), "os": platform.platform(), "appVersion": APP_VERSION}, timeout=15)
```

## Security properties
* No permanent secret is in the EXE: the token is per download, single use, expires (default 14 days, `ACTIVATION_TOKEN_DAYS`), can be revoked in Admin, and is only ever stored as an HMAC.
* Redemption is atomic: even three simultaneous requests with one token produce exactly one success.
* A server error does not burn a good token; a rejected activation (wrong device rule, deactivated account) does.
* Failed guesses are rate limited per IP. A tampered or invented token is simply unknown.
* One device per account and "trial starts only at first activation" are enforced by the same `activate()` used by the rest of the system. A computer that already used its trial links the account but starts no new trial.
* Max 5 unused tokens per account; older ones are replaced.

## Limits you should know about
* **Code signing.** Writing the token changes bytes inside the installer. If the installer is Authenticode-signed (Windows) or notarised (macOS), the signature will no longer validate and users may see warnings. Options: ship an unsigned installer; or ship a small separately-signed launcher that reads the slot from an unsigned companion data file; or use a signed web-installer that fetches the real app after reading the slot. Please decide before release.
* **Hosting.** The installer is streamed through a Vercel function (`maxDuration` 60 s). Very large installers or slow connections may exceed that on a free plan. If so, host a small bootstrap installer here and let it download the full app from your CDN.
* **Resuming** an interrupted download restarts it (range requests are not served).
* **Shared installers.** Whoever runs a personalised installer first on a fresh computer activates that account. The token is single-use and expiring, and every activation is visible in Admin → Activations.
* **Existing users** who already activated keep working: their device token is unchanged.
