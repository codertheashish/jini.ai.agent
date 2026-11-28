# Connecting Jini Desktop to the trial backend

This website is the source of truth. The desktop app must ask the server, never decide by itself. (This repo contains NO desktop code; the snippet is a reference to adapt in your own app.)

## Flow
1. **Machine id hash** (privacy-friendly, survives reinstall): `deviceHash = SHA256("jini-device-v1:" + machineId)`.
   Windows: `HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid` · macOS: `IOPlatformUUID` (`ioreg -rd1 -c IOPlatformExpertDevice`) · Linux: `/etc/machine-id`. Never send the raw id.
2. `POST /api/device/start` `{ "deviceHash": "<64 hex>" }` -> `{ deviceToken, code, activateUrl, expiresIn }`. Store `deviceToken` (OS keyring preferred). Show `code`, open `activateUrl`.
3. User signs in on the website and enters the code (`/activate`). The server links the account, starts the 7-day trial (only if the device AND account are new) and enforces one active device per account.
4. Poll `GET /api/device/status` with `Authorization: Bearer <deviceToken>` (on start and about every 15 min). Response: `state` (`not_activated | trial_active | trial_expired | no_trial | subscribed`), `allowed`, `daysLeft`, `trialExpires`, `notify` (3, 2 or 1 on the last days), `serverTime`.
5. If `allowed` is false, lock premium features and show: "Your 7-day free trial has expired. Subscribe to continue using JINI." + button to `/plans`. Show a notification when `notify` is 3, 2 or 1.

```python
import hashlib, platform, subprocess, requests
def machine_id():
    if platform.system() == "Windows":
        import winreg
        k = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography", 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY)
        return winreg.QueryValueEx(k, "MachineGuid")[0]
    if platform.system() == "Darwin":
        out = subprocess.check_output(["ioreg", "-rd1", "-c", "IOPlatformExpertDevice"], text=True)
        return next(l.split('"')[-2] for l in out.splitlines() if "IOPlatformUUID" in l)
    return open("/etc/machine-id").read().strip()
device_hash = hashlib.sha256(("jini-device-v1:" + machine_id()).encode()).hexdigest()
r = requests.post("https://jini-ai-agent.vercel.app/api/device/start", json={"deviceHash": device_hash}, timeout=15).json()
```

## Honest limits
- Free apps that run on the user's PC can be patched. Users also control their machine id and network, so determined people can spoof a device. This raises the cost of abuse; it is not 100% protection.
- Users bring their own Gemini key, so the server cannot cut off AI calls. Real enforcement needs the desktop app to honour `allowed` (and ideally refuse to run if the server cannot be reached for several days).
- Keep the 15-minute check plus a short offline grace period, and compare `serverTime` with the local clock to notice clock tampering.
