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

---

# Why "no activation slot" happens, and the reliable fix

## What the Admin message means
The website writes the token into a 92-byte text slot **inside the installer file it streams to the browser**. "No activation slot" means the file it fetched from your download link did not contain that exact text, so the token had nowhere to go. The download still works, but that copy cannot activate itself.

## Why a slot goes missing
Windows installers keep their contents **compressed** (NSIS, Inno Setup, MSI, 7-Zip SFX, PyInstaller one-file EXEs, Electron packages). A string that is part of your app's code, resources or settings is compressed with everything else, so the website's byte search never sees it, even though it "is in the app". The second common reason is encoding: Windows tools often store text as UTF-16, but the slot must be plain ASCII bytes.

**Check any installer in seconds, offline:**
```
node scripts/check-installer.js path/to/JINI-Setup.exe
```
It prints PASS/FAIL and the exact reason (no slot, wrong encoding, wrong length, already personalised, several slots), what kind of installer it is, and whether it is signed. Run it on the file behind your download link. Use `--json` for build scripts.

## The reliable method: put the slot in the installer's trailer, then hand it to the app
1. **Add the slot as the last build step** (works for any installer type, never touches your original file):
   ```
   node scripts/add-activation-slot.js dist/JINI-Setup.exe
   ```
   This appends the 92-byte slot as the **last 92 bytes** of the file and verifies it. Upload that file as the installer behind your download link, then run `check-installer.js` on it (expect PASS).
2. **The installer passes it to the app.** The installer runs first; the app runs later, so the app cannot read the installer. During installation, copy the installer's last 92 bytes to `%LOCALAPPDATA%\JINI\activation.slot`, only if they start with `@@JINI_ACTIVATION_SLOT_V1:`.

   NSIS (reference, untested here):
   ```nsis
   Section "-jini-activation"
     FileOpen $0 "$EXEPATH" r
     FileSeek $0 -92 END
     FileRead $0 $1 92
     FileClose $0
     StrCpy $2 $1 26
     StrCmp $2 "@@JINI_ACTIVATION_SLOT_V1:" 0 +6
       CreateDirectory "$LOCALAPPDATA\JINI"
       FileOpen $3 "$LOCALAPPDATA\JINI\activation.slot" w
       FileWrite $3 $1
       FileClose $3
   SectionEnd
   ```
   Inno Setup (reference, untested here): in `[Code]`, on `ssPostInstall`, open `{srcexe}` with `TFileStream`, `Seek(-92, soFromEnd)`, read 92 bytes, and if they start with `@@JINI_ACTIVATION_SLOT_V1:` save them with `SaveStringToFile` to `{localappdata}\JINI\activation.slot`.
3. **The app activates on first launch.** If `%LOCALAPPDATA%\JINI\activation.slot` exists: take the 64 characters after the prefix, strip trailing `.`, and if no `#` remains it is a token. `POST /api/device/auto-activate` (contract above), store the returned `deviceToken`, then **delete the file**. If the file is missing or still contains `#`, the download was not personalised: fall back to the old flow while "Allow the old manual activation code" is ON.
   A portable single-file EXE can skip step 2 and read the last 92 bytes of its own file directly.

## What the server does at activation (this audit's fix)
* **Free trial or paid plan is decided by the server, from verified payment records**, not by anything the app or browser sends. An account with an active paid plan is activated **on that plan with no free trial**; an account without one gets the normal 7-day trial (unchanged). A device that already used its trial links the account but starts no new trial.
* Admin → *Accounts, devices and subscriptions* shows every account with its plan, payments, download status (Waiting for first launch / Activated / Expired / Revoked), and the activated device with the activation date. A customer who paid but has not launched the app yet is listed as *Paid · app not launched yet*.

## Can the already-installed desktop app be fixed by an update?
**Partly, and an update alone is not enough.** The installed app today has no code that reads a token or calls `/api/device/auto-activate`, and a token only exists inside a *personalised installer download*. So:
* **App update (code): required.** The app must read `activation.slot` and call the activation API (step 3). An in-app auto-update can deliver this.
* **New installer: required for the slot and the hand-off** (steps 1 and 2). The installers already downloaded cannot be repaired: they were fetched from a link whose file had no slot, and the token for them was never written.
* **People already installed and running today** can keep using the old manual-code screen while *Allow the old manual activation code* is ON in Admin → Activations. A paid customer who activates that way still gets their paid plan and no free trial, because the same server rule applies.
* The website cannot do this for you: this repository contains no installer or desktop code, and your live installer link exists only in your Admin settings.

## macOS
A DMG is compressed and ends with a fixed 512-byte trailer, so neither a hidden slot nor an appended trailer works. Use an uncompressed (UDRO/UDRW) image with the slot in a data file the app reads, or ship a signed PKG/ZIP installer that includes the slot in a plain data file. Until a DMG exists the website offers nothing to buy for macOS.
