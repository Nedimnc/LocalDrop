import { STUN_SERVERS } from "./protocol.js";

export function createPeerConnection(): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: STUN_SERVERS });
}

export type IceConnectionState = RTCIceConnectionState;
