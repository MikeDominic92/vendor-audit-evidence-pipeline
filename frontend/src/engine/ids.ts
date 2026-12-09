// Twin of backend/app/ids.py.
import { sha1Bytes, sha1Hex, toHex } from './sha1.ts';

const SEED = 20261207;
const NAMESPACE_URL = '6ba7b811-9dad-11d1-80b4-00c04fd430c8';

function uuidBytes(u: string): Uint8Array {
  const hex = u.replace(/-/g, '');
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function uuid5(name: string, namespace: string): string {
  const ns = uuidBytes(namespace);
  const nb = new TextEncoder().encode(name);
  const data = new Uint8Array(ns.length + nb.length);
  data.set(ns);
  data.set(nb, ns.length);
  const h = sha1Bytes(data).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = toHex(h);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export const NAMESPACE = uuid5('https://github.com/MikeDominic92/vendor-audit-evidence-pipeline', NAMESPACE_URL);
export const vaUuid5 = (name: string): string => uuid5(name, NAMESPACE);
export const hex32 = (name: string): string => sha1Hex(`vendoraudit:${SEED}:${name}`).slice(0, 32);

const LABEL = /^([A-Z]{2})-(\d+)(?:\((\d+)\))?$/;
export function labelToOscalId(label: string): string {
  const m = LABEL.exec(label);
  if (!m) throw new Error(`not a SP 800-53 label: ${label}`);
  return `${m[1].toLowerCase()}-${parseInt(m[2], 10)}${m[3] ? `.${parseInt(m[3], 10)}` : ''}`;
}
