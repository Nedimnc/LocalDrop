import cors from "cors";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { SIGNAL_EVENTS } from "@localdrop/shared";

const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(cors({ origin: true }));
app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "localdrop-signaling" });
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: true },
  maxHttpBufferSize: 10e6,
});

io.on("connection", (socket) => {
  let currentRoom: string | null = null;

  socket.on(SIGNAL_EVENTS.JOIN_ROOM, (sessionId: string) => {
    if (typeof sessionId !== "string" || sessionId.length < 8 || sessionId.length > 128) {
      socket.emit("error", { message: "Invalid session id" });
      return;
    }

    if (currentRoom) {
      socket.leave(currentRoom);
    }

    currentRoom = sessionId;
    socket.join(sessionId);

    const peers = io.sockets.adapter.rooms.get(sessionId);
    const count = peers?.size ?? 0;

    socket.emit(SIGNAL_EVENTS.ROOM_JOINED, { sessionId, peerCount: count });
    socket.to(sessionId).emit(SIGNAL_EVENTS.PEER_JOINED, { peerCount: count });
  });

  socket.on(SIGNAL_EVENTS.PING, (payload: unknown) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit(SIGNAL_EVENTS.PING, payload);
  });

  socket.on(SIGNAL_EVENTS.PONG, (payload: unknown) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit(SIGNAL_EVENTS.PONG, payload);
  });

  // Encrypted SDP blobs only — server never decrypts
  socket.on(SIGNAL_EVENTS.WEBRTC_OFFER, (encryptedOffer: string) => {
    if (!currentRoom || typeof encryptedOffer !== "string") return;
    socket.to(currentRoom).emit(SIGNAL_EVENTS.WEBRTC_OFFER, encryptedOffer);
  });

  socket.on(SIGNAL_EVENTS.WEBRTC_ANSWER, (encryptedAnswer: string) => {
    if (!currentRoom || typeof encryptedAnswer !== "string") return;
    socket.to(currentRoom).emit(SIGNAL_EVENTS.WEBRTC_ANSWER, encryptedAnswer);
  });

  socket.on(SIGNAL_EVENTS.ICE_CANDIDATE, (candidate: RTCIceCandidateInit) => {
    if (!currentRoom || !candidate) return;
    socket.to(currentRoom).emit(SIGNAL_EVENTS.ICE_CANDIDATE, candidate);
  });

  socket.on("disconnect", () => {
    currentRoom = null;
  });
});

httpServer.listen(PORT, () => {
  console.log(`LocalDrop signaling server listening on :${PORT}`);
});
