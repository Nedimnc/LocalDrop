import { io, Socket } from "socket.io-client";
import { SIGNAL_EVENTS } from "@localdrop/shared";

const SIGNAL_URL = process.env.EXPO_PUBLIC_SIGNAL_URL ?? "http://localhost:3001";

export function connectSignaling(sessionId: string): Socket {
  const socket = io(SIGNAL_URL, { transports: ["websocket", "polling"] });
  socket.on("connect", () => {
    socket.emit(SIGNAL_EVENTS.JOIN_ROOM, sessionId);
  });
  return socket;
}
