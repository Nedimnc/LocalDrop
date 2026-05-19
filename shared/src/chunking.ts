import { CHUNK_SIZE, type FileChunkMeta } from "./protocol.js";

export function splitArrayBuffer(
  buffer: ArrayBuffer,
  filename: string,
  mimeType: string,
): { meta: FileChunkMeta; data: ArrayBuffer }[] {
  const totalChunks = Math.ceil(buffer.byteLength / CHUNK_SIZE) || 1;
  const chunks: { meta: FileChunkMeta; data: ArrayBuffer }[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, buffer.byteLength);
    chunks.push({
      meta: {
        type: "file-chunk",
        filename,
        mimeType,
        totalChunks,
        chunkIndex: i,
      },
      data: buffer.slice(start, end),
    });
  }
  return chunks;
}

export class FileReassembler {
  private chunks = new Map<number, ArrayBuffer>();
  private meta: Pick<FileChunkMeta, "filename" | "mimeType" | "totalChunks"> | null =
    null;

  addChunk(meta: FileChunkMeta, data: ArrayBuffer): boolean {
    if (!this.meta) {
      this.meta = {
        filename: meta.filename,
        mimeType: meta.mimeType,
        totalChunks: meta.totalChunks,
      };
    }
    this.chunks.set(meta.chunkIndex, data);
    return this.chunks.size === meta.totalChunks;
  }

  assemble(): Blob | null {
    if (!this.meta || this.chunks.size !== this.meta.totalChunks) return null;
    const parts: ArrayBuffer[] = [];
    for (let i = 0; i < this.meta.totalChunks; i++) {
      const chunk = this.chunks.get(i);
      if (!chunk) return null;
      parts.push(chunk);
    }
    return new Blob(parts, { type: this.meta.mimeType });
  }

  getFilename(): string | null {
    return this.meta?.filename ?? null;
  }

  reset(): void {
    this.chunks.clear();
    this.meta = null;
  }
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
