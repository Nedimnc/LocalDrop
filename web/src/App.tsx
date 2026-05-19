import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  buildPairUri,
  generateSessionId,
  generateSymmetricKey,
  type SignalPing,
} from "@localdrop/shared";
import { useSignaling } from "./hooks/useSignaling";
import { useWebRTC } from "./hooks/useWebRTC";

function iceStatusLabel(state: RTCIceConnectionState): string {
  switch (state) {
    case "checking":
      return "Checking connection…";
    case "connected":
    case "completed":
      return "P2P connected";
    case "disconnected":
      return "Disconnected";
    case "failed":
      return "Connection failed";
    case "closed":
      return "Closed";
    default:
      return "Waiting for peer…";
  }
}

function iceStatusClass(state: RTCIceConnectionState): string {
  if (state === "connected" || state === "completed") return "connected";
  if (state === "checking") return "checking";
  if (state === "failed" || state === "disconnected") return "failed";
  return "";
}

export default function App() {
  const [sessionId] = useState(() => generateSessionId());
  const [sessionKey] = useState(() => generateSymmetricKey());
  const pairUri = useMemo(
    () => buildPairUri(sessionId, sessionKey),
    [sessionId, sessionKey],
  );

  const signaling = useSignaling(sessionId);

  const webrtc = useWebRTC({
    sessionKey,
    enabled: signaling.connected,
    onEncryptedOffer: signaling.onEncryptedOffer,
    sendEncryptedAnswer: signaling.sendEncryptedAnswer,
    onIceCandidate: signaling.onIceCandidate,
    sendIceCandidate: signaling.sendIceCandidate,
  });

  useEffect(() => {
    return signaling.onPing((payload: SignalPing) => {
      signaling.sendPong({ from: "web", message: `pong: ${payload.message}` });
    });
  }, [signaling]);

  useEffect(() => {
    if (webrtc.iceState === "connected" || webrtc.iceState === "completed") {
      signaling.disconnectSignaling();
    }
  }, [webrtc.iceState, signaling]);

  return (
    <div className="app">
      <h1>LocalDrop</h1>
      <p className="subtitle">Zero-install receiver — scan QR from your phone to pair</p>

      <div className={`status ${iceStatusClass(webrtc.iceState)}`}>
        <span className="status-dot" />
        {iceStatusLabel(webrtc.iceState)}
      </div>

      <div className="card">
        <label>Session (room)</label>
        <p className="session-id">{sessionId}</p>
        <p style={{ fontSize: "0.85rem", color: "#9aa0a6", margin: "0.5rem 0" }}>
          Symmetric key stays on this device only — never sent to the signaling server.
        </p>
        <div className="qr-wrap">
          <QRCodeSVG value={pairUri} size={220} level="M" />
        </div>
        <p style={{ fontSize: "0.75rem", color: "#6b7280", wordBreak: "break-all" }}>
          {pairUri}
        </p>
      </div>

      {webrtc.receivedText && (
        <div className="card">
          <strong>Clipboard received</strong>
          <pre className="received-text">{webrtc.receivedText}</pre>
        </div>
      )}

      {webrtc.transferProgress && (
        <div className="card">
          <strong>File transfer</strong>
          <p>{webrtc.transferProgress}</p>
          {webrtc.downloadUrl && webrtc.downloadName && (
            <p style={{ marginTop: "0.75rem" }}>
              <a href={webrtc.downloadUrl} download={webrtc.downloadName}>
                Download {webrtc.downloadName}
              </a>
            </p>
          )}
        </div>
      )}

      <div className="card">
        <strong>Signaling log</strong>
        <div className="log">
          {signaling.logs.length === 0 ? (
            <div>Waiting…</div>
          ) : (
            signaling.logs.map((line, i) => <div key={i}>{line}</div>)
          )}
        </div>
      </div>

      <div className="card drop-zone">
        Drag &amp; drop works on the mobile sender. This host receives via WebRTC data
        channel.
      </div>
    </div>
  );
}
