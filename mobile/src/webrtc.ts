import {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
} from "react-native-webrtc";
import {
  STUN_SERVERS,
  encryptPayload,
  decryptPayload,
  splitArrayBuffer,
  arrayBufferToBase64,
  SIGNAL_EVENTS,
  type TextMessage,
} from "@localdrop/shared";
import type { Socket } from "socket.io-client";
import * as FileSystem from "expo-file-system";

export type ConnectionCallbacks = {
  onIceState: (state: string) => void;
  onConnected: () => void;
  onLog: (msg: string) => void;
};

export async function startWebRTCAsInitiator(
  socket: Socket,
  sessionId: string,
  sessionKey: string,
  callbacks: ConnectionCallbacks,
): Promise<{
  sendText: (text: string) => void;
  sendFile: (uri: string, name: string, mimeType: string) => Promise<void>;
  close: () => void;
}> {
  const pc = new RTCPeerConnection({ iceServers: STUN_SERVERS });
  const channel = pc.createDataChannel("localdrop", { ordered: true });

  pc.addEventListener("iceconnectionstatechange", () => {
    callbacks.onIceState(pc.iceConnectionState ?? "unknown");
    if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
      callbacks.onConnected();
    }
  });

  pc.addEventListener("icecandidate", (event) => {
    const candidate = event.candidate;
    if (candidate) {
      socket.emit(SIGNAL_EVENTS.ICE_CANDIDATE, candidate.toJSON());
    }
  });

  socket.on(SIGNAL_EVENTS.ICE_CANDIDATE, async (candidate) => {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {
      callbacks.onLog(`ICE error: ${e}`);
    }
  });

  socket.on(SIGNAL_EVENTS.WEBRTC_ANSWER, async (encryptedAnswer: string) => {
    try {
      const sdpJson = decryptPayload(encryptedAnswer, sessionKey);
      const answer = JSON.parse(sdpJson);
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      callbacks.onLog("WebRTC answer applied");
    } catch (e) {
      callbacks.onLog(`Answer error: ${e}`);
    }
  });

  const offer = await pc.createOffer({});
  await pc.setLocalDescription(offer);
  const encryptedOffer = encryptPayload(JSON.stringify(offer), sessionKey);
  socket.emit(SIGNAL_EVENTS.WEBRTC_OFFER, encryptedOffer);
  callbacks.onLog("Encrypted offer sent");

  const sendOnChannel = (payload: string) => {
    if (channel.readyState === "open") {
      channel.send(payload);
    } else {
      channel.addEventListener("open", () => channel.send(payload), { once: true });
    }
  };

  return {
    sendText(text: string) {
      const meta: TextMessage = { type: "text", content: text };
      sendOnChannel(JSON.stringify({ meta }));
    },
    async sendFile(uri: string, name: string, mimeType: string) {
      const b64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const buffer = bytes.buffer;

      const chunks = splitArrayBuffer(buffer, name, mimeType);
      for (const chunk of chunks) {
        const envelope = {
          meta: chunk.meta,
          data: arrayBufferToBase64(chunk.data),
        };
        sendOnChannel(JSON.stringify(envelope));
      }
      callbacks.onLog(`Sent ${name} (${chunks.length} chunks)`);
    },
    close() {
      channel.close();
      pc.close();
    },
  };
}
