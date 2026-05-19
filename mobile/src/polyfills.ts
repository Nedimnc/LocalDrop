// Shared package uses btoa/atob; ensure they exist in Hermes.
import { decode as b64decode, encode as b64encode } from "base-64";

if (typeof globalThis.btoa === "undefined") {
  globalThis.btoa = b64encode;
}
if (typeof globalThis.atob === "undefined") {
  globalThis.atob = b64decode;
}
