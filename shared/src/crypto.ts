import { gcm } from "@noble/ciphers/aes.js";

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

const IV_LENGTH = 12;

function keyFromBase64Url(keyB64Url: string): Uint8Array {
  const padded = keyB64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const b64 = padded + "=".repeat(padLen);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  if (bytes.length !== 32) {
    throw new Error("Symmetric key must be 256 bits (32 bytes)");
  }
  return bytes;
}

export function generateSessionId(): string {
  return crypto.randomUUID();
}

export function generateSymmetricKey(): string {
  const key = randomBytes(32);
  return bytesToBase64Url(key);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToBytes(b64Url: string): Uint8Array {
  return keyFromBase64Url(b64Url);
}

export function encryptPayload(plaintext: string, keyB64Url: string): string {
  const key = keyFromBase64Url(keyB64Url);
  const iv = randomBytes(IV_LENGTH);
  const aes = gcm(key, iv);
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = aes.encrypt(encoded);
  const combined = new Uint8Array(iv.length + ciphertext.length);
  combined.set(iv, 0);
  combined.set(ciphertext, iv.length);
  return bytesToBase64Url(combined);
}

export function decryptPayload(ciphertextB64Url: string, keyB64Url: string): string {
  const key = keyFromBase64Url(keyB64Url);
  const combined = base64UrlToBytes(ciphertextB64Url);
  if (combined.length < IV_LENGTH + 16) {
    throw new Error("Ciphertext too short");
  }
  const iv = combined.subarray(0, IV_LENGTH);
  const data = combined.subarray(IV_LENGTH);
  const aes = gcm(key, iv);
  const decrypted = aes.decrypt(data);
  return new TextDecoder().decode(decrypted);
}
