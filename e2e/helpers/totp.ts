import { createHmac } from "node:crypto";

/** Código TOTP (RFC 6238, SHA-1, 30 s, 6 dígitos) a partir de la clave base32, como Google Authenticator. */
export function totp(secret: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h.readUInt8(h.length - 1) & 0xf;
  const n = h.readUInt32BE(o) & 0x7fffffff;
  return String(n % 1_000_000).padStart(6, "0");
}
