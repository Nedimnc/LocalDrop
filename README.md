# LocalDrop

Zero-install P2P bridge: send clipboard text and files from your phone to a browser on your PC. The signaling server only does matchmaking — payloads never touch it, and SDP is encrypted with a key embedded in the QR code (never sent to the server).

## Architecture

| Node | Stack | Role |
|------|-------|------|
| **web** | Vite + React | Host/receiver: session + AES key, QR, WebRTC answerer |
| **mobile** | Expo + react-native-webrtc | Initiator: scan QR, encrypted offer, send data |
| **server** | Express + Socket.IO | Room-based signaling only |
| **shared** | TypeScript | Crypto (AES-GCM), chunking, protocol constants |

```
Phone --[encrypted SDP / ICE via Socket.IO]--> PC
Phone <======== RTCDataChannel (DTLS) ========> PC
```

## Quick start

### 1. Install

```bash
npm install
npm run build -w shared
```

### 2. Signaling server

```bash
npm run dev:server
# http://localhost:3001
```

### 3. Web receiver

```bash
npm run dev:web
# http://localhost:5173 — open on your PC, show QR
```

Optional: `VITE_SIGNAL_URL=http://your-host:3001` in `web/.env`

### 4. Mobile sender

`react-native-webrtc` needs a **development build** (not Expo Go):

```bash
cd mobile
npm install
npx expo prebuild
npx expo run:android   # or run:ios
```

**Networking (read this):** [docs/NETWORKING.md](docs/NETWORKING.md)

| Where you run the app | `EXPO_PUBLIC_SIGNAL_URL` in `mobile/.env` |
|-----------------------|-------------------------------------------|
| Android Emulator | `http://10.0.2.2:3001` |
| Physical phone (same Wi‑Fi) | `http://YOUR_PC_LAN_IP:3001` |
| iOS Simulator (Mac) | `http://localhost:3001` |

**Android build on Windows** (fixes “No Java compiler found”):

```powershell
cd mobile
.\scripts\run-android.ps1
```

`react-native-webrtc` does not work in Expo Go. **iOS dev builds require macOS or EAS Build** — see networking doc.

## Security model

1. Web generates `session` (UUID) + `key` (256-bit, base64url).
2. QR: `localdrop://pair?session=…&key=…` — key never hits the server.
3. Mobile encrypts WebRTC offer with AES-GCM before `webrtc-offer`.
4. Web decrypts, answers, sends encrypted `webrtc-answer`.
5. After ICE connects, Socket.IO may disconnect; data flows over WebRTC (DTLS + SRTP).

## Features by phase

- **Phase 1**: Socket.IO rooms, ping/pong
- **Phase 2**: WebRTC data channel, clipboard text mobile → web
- **Phase 3**: 16KB file chunking with reassembly + download on web
- **Phase 4**: AES-GCM SDP encryption + QR pairing

## STUN

Both peers use `stun:stun.l.google.com:19302` for NAT traversal.

## Deploy signaling

Deploy `server/` to Render, Railway, or a small VPS. Set `PORT`. Point web `VITE_SIGNAL_URL` and mobile `EXPO_PUBLIC_SIGNAL_URL` at that URL.

Do **not** deploy file payloads through the server — it is matchmaking only by design.
