# Mary-OS — an invitation web app

A small, self-contained website that hosts an "OS container" style desktop in the browser. It's built around an invitation with four paths: magnet fishing, reverse-engineering gadgets, reverse-engineering software, or one wish.

## Run it

Requires Node.js (no dependencies).

```bash
npm start
```

The server binds to `0.0.0.0:8080` by default, so it is reachable from your own machine and from other devices on the same network. Open **http://localhost:8080** locally, or **http://<your-ip>:8080** from another device.

To restrict it to this machine only:

```bash
HOST=127.0.0.1 npm start
```

Optional: give it a domain name on your own machine by adding a line to your hosts file, then visiting `http://mary.local:8080`:

- Windows: `C:\Windows\System32\drivers\etc\hosts`
- macOS/Linux: `/etc/hosts`

```text
127.0.0.1  mary.local
```

`GET /health` returns `{"status":"ok"}` for uptime checks.

## Serving it globally

The Node server serves static files only — no accounts, no writes, no data collected server-side. All app state stays in each visitor's browser. To put it on the public internet:

1. Run it on a host with a public IP, with port 8080 open in its firewall/security group.
2. Put HTTPS in front of it. The server supports TLS directly if you set `TLS_KEY` and `TLS_CERT` to a PEM key and certificate:

   ```bash
   TLS_KEY=/path/to/key.pem TLS_CERT=/path/to/cert.pem npm start
   ```

   The simpler option is a TLS reverse proxy such as Caddy or nginx, which also handles certificate renewal:

   ```text
   mary.example.com {
     reverse_proxy 127.0.0.1:8080
   }
   ```

   With a reverse proxy, run the Node server bound to loopback (`HOST=127.0.0.1`) so it is only reachable through the proxy.

3. For a home machine without port forwarding, a tunnel such as Cloudflare Tunnel or ngrok can expose it without opening inbound ports.

The server sends `nosniff`, `X-Frame-Options`, a restrictive Content-Security-Policy, and other hardening headers. It accepts only `GET` and `HEAD`, blocks path traversal, and disables caching.

**Note on Mesh Chat:** it uses `BroadcastChannel`, which only connects tabs on the same device. Making the site public does not turn it into a cross-device chat; that would need a WebSocket backend and its own moderation rules. The APK reads its files from local storage and is unaffected by this server.

## What's in the simulated OS

- **Invitation** — pick one of the four paths; the choice is remembered in your browser.
- **Mesh Chat** — a local-only demo. It uses `BroadcastChannel`, so open two tabs of the page and they can message each other on the same device. Nothing is sent over the network.
- **Magnet Log** — a private log of places and finds.
- **One Wish** — a saved wish, with a few prompt ideas.
- **Sketchpad** — a simple canvas for gadget ideas.
- **About** — what this is and isn't.

All data lives in this browser's `localStorage`. There are no accounts and no external network calls.

To use it like an installed app without an APK, open the page in a browser and use **Add to Home screen** / **Install app**.

## Android APK

A signed APK is included at **`MaryOS.apk`**. It wraps the exact same local web files in a minimal WebView activity. It requests no permissions, makes no network calls, and contains no attack tools.

Install it on an Android device by transferring the file and opening it (you'll need to allow "Install unknown apps" for the file manager or browser), or with:

```bash
adb install MaryOS.apk
```

It is self-signed with the keystore at `android-app/maryos.jks` (store/alias password `maryos123`), so it is for sideloading, not for app stores. Keep that keystore if you want later updates to install over the top of this one.

To rebuild it from source:

```powershell
.\android-app\build.ps1
```

The script compiles resources with `aapt2`, Java with `javac`, dexes with `D8`, packs the web assets into `assets/`, and signs with `jarsigner`. It needs Java on `JAVA_HOME` and the three small tool jars it downloads into `%LOCALAPPDATA%\Temp\opencode\apkbuild` (`aapt2.jar`, `r8.jar`, `android.jar`); a full Android Studio SDK is not required.

## What is intentionally not included

The request also asked for a WiFi deauthentication flood tool, an "evil portal" (a fake captive portal used to collect credentials), and a cross-platform APK bundling these for download and sharing. Those are offensive tools aimed at other people's networks and accounts, so they are not part of this project. This build contains no network attacks, no credential collection, and no shareable attack-tool package.

If your actual goal is learning, safe directions include: a local capture-the-flag lab you control, a ROS/Arduino reverse-engineering journal, a Bluetooth LE sensor demo between your own devices, or a PWA version of this invitation.
