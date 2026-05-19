export const STUN_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];

export const CHUNK_SIZE = 16 * 1024;

export const SIGNAL_EVENTS = {
  JOIN_ROOM: "join-room",
  ROOM_JOINED: "room-joined",
  PEER_JOINED: "peer-joined",
  PING: "ping",
  PONG: "pong",
  WEBRTC_OFFER: "webrtc-offer",
  WEBRTC_ANSWER: "webrtc-answer",
  ICE_CANDIDATE: "ice-candidate",
} as const;

export type SignalPing = { from: "web" | "mobile"; message: string };

export type FileChunkMeta = {
  type: "file-chunk";
  filename: string;
  mimeType: string;
  totalChunks: number;
  chunkIndex: number;
};

export type TextMessage = {
  type: "text";
  content: string;
};

export type DataMessage = TextMessage | FileChunkMeta;

export function parsePairUri(uri: string): { sessionId: string; key: string } | null {
  try {
    const url = new URL(uri);
    const sessionId = url.searchParams.get("session");
    const key = url.searchParams.get("key");
    if (!sessionId || !key) return null;
    return { sessionId, key };
  } catch {
    return null;
  }
}

export function buildPairUri(sessionId: string, key: string): string {
  return `localdrop://pair?session=${encodeURIComponent(sessionId)}&key=${encodeURIComponent(key)}`;
}
