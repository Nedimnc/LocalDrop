import { useCallback, useEffect, useRef, useState } from "react";
import {
  createPeerConnection,
  decryptPayload,
  encryptPayload,
  FileReassembler,
  base64ToArrayBuffer,
  type FileChunkMeta,
  type TextMessage,
} from "@localdrop/shared";

type WebRTCHookOptions = {
  sessionKey: string;
  onEncryptedOffer: (handler: (encrypted: string) => void) => () => void;
  sendEncryptedAnswer: (encrypted: string) => void;
  onIceCandidate: (handler: (c: RTCIceCandidateInit) => void) => () => void;
  sendIceCandidate: (candidate: RTCIceCandidateInit) => void;
  enabled: boolean;
};

export function useWebRTC({
  sessionKey,
  onEncryptedOffer,
  sendEncryptedAnswer,
  onIceCandidate,
  sendIceCandidate,
  enabled,
}: WebRTCHookOptions) {
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const reassemblerRef = useRef(new FileReassembler());

  const [iceState, setIceState] = useState<RTCIceConnectionState>("new");
  const [receivedText, setReceivedText] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState<string | null>(null);
  const [transferProgress, setTransferProgress] = useState<string | null>(null);

  const handleDataMessage = useCallback((raw: string) => {
    try {
      const envelope = JSON.parse(raw) as {
        meta: TextMessage | FileChunkMeta;
        data?: string;
      };

      if (envelope.meta.type === "text") {
        setReceivedText(envelope.meta.content);
        return;
      }

      if (envelope.meta.type === "file-chunk" && envelope.data) {
        const buffer = base64ToArrayBuffer(envelope.data);
        const done = reassemblerRef.current.addChunk(envelope.meta, buffer);
        setTransferProgress(
          `Receiving ${envelope.meta.filename}: ${envelope.meta.chunkIndex + 1}/${envelope.meta.totalChunks}`,
        );

        if (done) {
          const blob = reassemblerRef.current.assemble();
          const name = reassemblerRef.current.getFilename() ?? "download";
          if (blob) {
            if (downloadUrl) URL.revokeObjectURL(downloadUrl);
            const url = URL.createObjectURL(blob);
            setDownloadUrl(url);
            setDownloadName(name);
            setTransferProgress(`Ready: ${name}`);
          }
          reassemblerRef.current.reset();
        }
      }
    } catch {
      setReceivedText(raw);
    }
  }, [downloadUrl]);

  useEffect(() => {
    if (!enabled || !sessionKey) return;

    const pc = createPeerConnection();
    pcRef.current = pc;

    pc.oniceconnectionstatechange = () => {
      setIceState(pc.iceConnectionState);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendIceCandidate(event.candidate.toJSON());
      }
    };

    pc.ondatachannel = (event) => {
      const channel = event.channel;
      channelRef.current = channel;
      channel.binaryType = "arraybuffer";
      channel.onmessage = (msg) => {
        if (typeof msg.data === "string") {
          handleDataMessage(msg.data);
        }
      };
    };

    const unsubOffer = onEncryptedOffer(async (encrypted) => {
      try {
        const sdpJson = decryptPayload(encrypted, sessionKey);
        const offer = JSON.parse(sdpJson) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(offer);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const encryptedAnswer = encryptPayload(JSON.stringify(answer), sessionKey);
        sendEncryptedAnswer(encryptedAnswer);
      } catch (err) {
        console.error("Failed to handle offer:", err);
      }
    });

    const unsubIce = onIceCandidate(async (candidate) => {
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        console.error("ICE candidate error:", err);
      }
    });

    return () => {
      unsubOffer();
      unsubIce();
      channelRef.current?.close();
      pc.close();
      pcRef.current = null;
    };
  }, [
    enabled,
    sessionKey,
    onEncryptedOffer,
    sendEncryptedAnswer,
    onIceCandidate,
    sendIceCandidate,
    handleDataMessage,
  ]);

  return {
    iceState,
    receivedText,
    downloadUrl,
    downloadName,
    transferProgress,
  };
}
