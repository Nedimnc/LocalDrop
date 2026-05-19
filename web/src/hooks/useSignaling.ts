import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { SIGNAL_EVENTS, type SignalPing } from "@localdrop/shared";

const DEFAULT_SIGNAL_URL =
  import.meta.env.VITE_SIGNAL_URL ?? "http://localhost:3001";

export function useSignaling(sessionId: string | null) {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [peerJoined, setPeerJoined] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);

  const log = useCallback((msg: string) => {
    setLogs((prev) => [...prev.slice(-49), `${new Date().toLocaleTimeString()} ${msg}`]);
  }, []);

  useEffect(() => {
    if (!sessionId) return;

    const socket = io(DEFAULT_SIGNAL_URL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      log("Signaling connected");
      socket.emit(SIGNAL_EVENTS.JOIN_ROOM, sessionId);
    });

    socket.on("disconnect", () => {
      setConnected(false);
      log("Signaling disconnected");
    });

    socket.on(SIGNAL_EVENTS.ROOM_JOINED, (data: { peerCount: number }) => {
      log(`Joined room (${data.peerCount} peer(s))`);
    });

    socket.on(SIGNAL_EVENTS.PEER_JOINED, () => {
      setPeerJoined(true);
      log("Mobile peer joined room");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [sessionId, log]);

  const onPing = useCallback((handler: (payload: SignalPing) => void) => {
    const socket = socketRef.current;
    if (!socket) return () => {};
    socket.on(SIGNAL_EVENTS.PING, handler);
    return () => socket.off(SIGNAL_EVENTS.PING, handler);
  }, []);

  const onPong = useCallback((handler: (payload: SignalPing) => void) => {
    const socket = socketRef.current;
    if (!socket) return () => {};
    socket.on(SIGNAL_EVENTS.PONG, handler);
    return () => socket.off(SIGNAL_EVENTS.PONG, handler);
  }, []);

  const sendPong = useCallback((payload: SignalPing) => {
    socketRef.current?.emit(SIGNAL_EVENTS.PONG, payload);
  }, []);

  const onEncryptedOffer = useCallback((handler: (encrypted: string) => void) => {
    const socket = socketRef.current;
    if (!socket) return () => {};
    socket.on(SIGNAL_EVENTS.WEBRTC_OFFER, handler);
    return () => socket.off(SIGNAL_EVENTS.WEBRTC_OFFER, handler);
  }, []);

  const sendEncryptedAnswer = useCallback((encrypted: string) => {
    socketRef.current?.emit(SIGNAL_EVENTS.WEBRTC_ANSWER, encrypted);
  }, []);

  const onIceCandidate = useCallback((handler: (c: RTCIceCandidateInit) => void) => {
    const socket = socketRef.current;
    if (!socket) return () => {};
    socket.on(SIGNAL_EVENTS.ICE_CANDIDATE, handler);
    return () => socket.off(SIGNAL_EVENTS.ICE_CANDIDATE, handler);
  }, []);

  const sendIceCandidate = useCallback((candidate: RTCIceCandidateInit) => {
    socketRef.current?.emit(SIGNAL_EVENTS.ICE_CANDIDATE, candidate);
  }, []);

  const disconnectSignaling = useCallback(() => {
    socketRef.current?.disconnect();
  }, []);

  return {
    connected,
    peerJoined,
    logs,
    onPing,
    onPong,
    sendPong,
    onEncryptedOffer,
    sendEncryptedAnswer,
    onIceCandidate,
    sendIceCandidate,
    disconnectSignaling,
  };
}
