"use strict";
const Box = (() => {
// ---- 암호: SHA-256, HMAC, X25519 (노트북과 같은 방식)
const utf8 = s => Uint8Array.from(unescape(encodeURIComponent(s)), c => c.charCodeAt(0)), words = b => decodeURIComponent(escape(b.reduce((s, c) => s + String.fromCharCode(c), "")));
const hex = b => [...b].map(v => v.toString(16).padStart(2, "0")).join(""), unhex = s => Uint8Array.from(s.match(/../g) ?? [], v => parseInt(v, 16));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const H0 = [], KS = [];
for (let n = 2; KS.length < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
  const part = x => ((x - Math.floor(x)) * 4294967296) >>> 0;
  if (prime) { if (H0.length < 8) H0.push(part(Math.sqrt(n))); KS.push(part(Math.cbrt(n))); }
}
const rot = (x, n) => (x >>> n) | (x << (32 - n));
function sha(...parts) {
  const bytes = join(...parts), size = ((bytes.length + 72) >> 6) << 6, data = new Uint8Array(size), view = new DataView(data.buffer), h = H0.slice(), w = new Uint32Array(64);
  data.set(bytes); data[bytes.length] = 128; view.setUint32(size - 4, bytes.length * 8);
  for (let p = 0; p < size; p += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(p + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10)); }
    let [a, b, c, d, e, f, g, x] = h;
    for (let i = 0; i < 64; i++) {
      const t = (x + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + KS[i] + w[i]) | 0, s = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      x = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + s) | 0;
    }
    [a, b, c, d, e, f, g, x].forEach((v, i) => { h[i] = (h[i] + v) >>> 0; });
  }
  const out = new Uint8Array(32), end = new DataView(out.buffer);
  h.forEach((v, i) => end.setUint32(i * 4, v));
  return out;
}
const hmac = (key, data) => { const k = new Uint8Array(64); k.set(key); return sha(k.map(v => v ^ 0x5c), sha(k.map(v => v ^ 0x36), data)); };
const big = b => BigInt("0x" + hex([...b].reverse())), P = 2n ** 255n - 19n, mod = x => ((x % P) + P) % P;
function x25519(secret, point) {
  const k = (big(secret) & ~7n & (2n ** 254n - 1n)) | (2n ** 254n), u = big(point) & (2n ** 255n - 1n);
  let a = 1n, b = 0n, c = u, d = 1n, swap = 0n;
  for (let t = 254n; t >= 0n; t--) {
    const bit = (k >> t) & 1n;
    if (swap ^ bit) [a, b, c, d] = [c, d, a, b];
    swap = bit;
    const e = a + b, f = a - b, g = c + d, h = c - d, aa = e * e, bb = f * f, da = h * e, cb = g * f, w = aa - bb;
    c = mod((da + cb) ** 2n); d = mod(u * (da - cb) ** 2n); a = mod(aa * bb); b = mod(w * (aa + 121665n * w));
  }
  if (swap) [a, b] = [c, d];
  let r = 1n; for (let e = P - 2n, x = mod(b); e > 0n; e >>= 1n) { if (e & 1n) r = mod(r * x); x = mod(x * x); }
  return unhex(mod(a * r).toString(16).padStart(64, "0")).reverse();
}
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const to64 = b => { let s = ""; for (let i = 0; i < b.length; i += 3) { const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0); s += ABC[n >> 18] + ABC[(n >> 12) & 63] + (i + 1 < b.length ? ABC[(n >> 6) & 63] : "=") + (i + 2 < b.length ? ABC[n & 63] : "="); } return s; };
const from64 = s => { const c = s.replace(/=+$/, ""), out = new Uint8Array(Math.floor((c.length * 3) / 4)); let n = 0, bits = 0, at = 0; for (const x of c) { n = ((n << 6) | ABC.indexOf(x)) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; out[at++] = (n >> bits) & 255; } } return out; };
const flow = (key, label, nonce, data) => { const k = sha(key, utf8("enc"), utf8(label)), out = new Uint8Array(data.length); for (let i = 0, pad; i < data.length; i++) { if (i % 32 === 0) pad = sha(k, nonce, Uint8Array.of(0, 0, i >> 13, (i >> 5) & 255)); out[i] = data[i] ^ pad[i % 32]; } return out; };
const signOf = (key, label, body) => hmac(sha(key, utf8("mac"), utf8(label)), body);
const seal = (key, label, nonce, text) => { const body = join(nonce, flow(key, label, nonce, utf8(text))); return to64(join(body, signOf(key, label, body))); };
function unseal(key, label, text) {
  const raw = from64(text), body = raw.slice(0, -32);
  if (raw.length < 48 || hex(signOf(key, label, body)) !== hex(raw.slice(-32))) return null;
  return JSON.parse(words(flow(key, label, body.slice(0, 16), body.slice(16))));
}

return { sha, x25519, seal, unseal, hex, unhex, utf8, to64, from64 };
})();
window.Box = Box;
