# LocalDrop networking guide

Your PC runs three things:

| Service | Default URL on PC | Purpose |
|---------|-------------------|---------|
| Signaling server | `http://localhost:3001` | Socket.IO matchmaking |
| Web receiver | `http://localhost:5173` | QR + receive files/text |
| (optional) Metro | `http://localhost:8081` | React Native dev bundler |

The **phone/emulator app** must reach the signaling server. `localhost` on a phone means *the phone itself*, not your PC.

---

## Android Emulator (Pixel 9 in Android Studio)

The emulator is a separate device. Android maps **`10.0.2.2`** → your PC’s `127.0.0.1`.

**`mobile/.env`:**

```env
EXPO_PUBLIC_SIGNAL_URL=http://10.0.2.2:3001
```

**Checklist:**

1. Start signaling on PC: `npm run dev:server` (from repo root).
2. Start web on PC: `npm run dev:web`, open `http://localhost:5173` in **Chrome/Edge on the PC** (not inside the emulator).
3. Set `.env` as above.
4. Rebuild the app (env vars are baked in at bundle time):
   ```powershell
   cd mobile
   .\scripts\run-android.ps1
   ```
5. Pair:
   - **QR:** Point the emulator camera at the QR on your monitor (emulator camera must be enabled in AVD settings), **or**
   - **Manual:** Copy the `localdrop://pair?...` string from the web page → in the app choose **Manual URI entry** → paste → Connect.

**Do not use** `http://localhost:3001` in the emulator — it will fail silently or timeout.

---

## Physical Android phone (USB or Wi‑Fi)

Use your PC’s **LAN IP** (same Wi‑Fi as the phone).

Find it (PowerShell):

```powershell
ipconfig
# Look for "Wireless LAN adapter Wi-Fi" → IPv4, e.g. 10.0.0.145
```

**`mobile/.env`:**

```env
EXPO_PUBLIC_SIGNAL_URL=http://10.0.0.145:3001
```

**Windows Firewall:** allow inbound TCP **3001** (Private networks) or the phone cannot connect.

**Web receiver:** still open `http://localhost:5173` on the PC (or `http://10.0.0.145:5173` from another device on the LAN).

Rebuild after changing `.env`:

```powershell
npx expo run:android
```

---

## iPhone (physical device)

Same idea as physical Android: **LAN IP**, same Wi‑Fi.

```env
EXPO_PUBLIC_SIGNAL_URL=http://10.0.0.145:3001
```

**Important on Windows:** you cannot run `npx expo run:ios` locally — that requires macOS. Options:

1. **EAS Build** (Expo cloud) — build a dev client for your iPhone.
2. **Use a Mac** — `npx expo run:ios` with the device plugged in.
3. **For now:** use the Android emulator or a physical Android to test; keep the iPhone for later when you have a Mac or EAS set up.

Expo Go **does not** include `react-native-webrtc`; you need a **development build** on the device.

---

## iOS Simulator (Mac only)

Simulator shares the Mac’s network stack:

```env
EXPO_PUBLIC_SIGNAL_URL=http://localhost:3001
```

---

## Web client signaling URL

The web app uses `VITE_SIGNAL_URL` (defaults to `http://localhost:3001`). When the browser runs **on the same PC** as the server, you do **not** need to change this.

If you open the web UI from another machine on the LAN, create `web/.env`:

```env
VITE_SIGNAL_URL=http://10.0.0.145:3001
```

---

## End-to-end test flow (emulator)

```
┌─────────────────────────────────────────────┐
│  Your PC                                     │
│  • server :3001  ←── 10.0.2.2:3001 ── emulator│
│  • web    :5173  (browser on PC, shows QR)  │
└─────────────────────────────────────────────┘
         ▲ Socket.IO (signaling)
         │ then WebRTC P2P (may use STUN)
         ▼
┌─────────────────────────────────────────────┐
│  Android Emulator (LocalDrop app)            │
└─────────────────────────────────────────────┘
```

1. `npm run dev:server`
2. `npm run dev:web` → open localhost:5173 on PC
3. `mobile/.env` → `http://10.0.2.2:3001`
4. `.\scripts\run-android.ps1`
5. Scan QR or paste `localdrop://...` manually
6. Tap **Send clipboard** after ICE shows connected

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Gradle: *No Java compiler found* | `JAVA_HOME` unset; Java 8 JRE on PATH | Run `.\scripts\run-android.ps1` or set `JAVA_HOME` to Android Studio `jbr` |
| App can’t connect / stuck on signaling | Wrong URL in `.env` | Emulator: `10.0.2.2`; phone: LAN IP |
| Phone can’t connect | Firewall | Allow port 3001 inbound on PC |
| Changed `.env` but no effect | Env baked at build/bundle | Stop Metro, `npx expo run:android` again |
| QR won’t scan in emulator | Virtual camera | Use **Manual URI entry** |
| iOS build on Windows | No local iOS toolchain | EAS Build or Mac |

---

## JDK fix (Gradle error you hit)

Gradle needs a **JDK** (includes `javac`), not the old Java 8 **JRE** on your PATH.

**Option A — script (recommended):**

```powershell
cd mobile
.\scripts\run-android.ps1
```

**Option B — current PowerShell session:**

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
java -version   # should show OpenJDK 21
cd mobile
npx expo run:android
```

**Option C — permanent (Windows):**

1. Settings → System → About → Advanced system settings → Environment Variables  
2. New user variable: `JAVA_HOME` = `C:\Program Files\Android\Android Studio\jbr`  
3. Edit `Path` → move `%JAVA_HOME%\bin` **above** any `Java\java8path` entries  
4. Restart terminal and Android Studio

`mobile/android/gradle.properties` also sets `org.gradle.java.home` to that JBR for Gradle only.
