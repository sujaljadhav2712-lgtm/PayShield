import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generatePrefixedId(prefix) {
  const short = uuidv4().replace(/-/g, '').slice(0, 16).toUpperCase();
  return `${prefix}_${short}`;
}

function getAesKey() {
  const hex = env.webhookEncryptionKey;
  if (/^[0-9a-fA-F]{64}$/.test(hex)) {
    return Buffer.from(hex, 'hex');
  }
  return crypto.createHash('sha256').update(hex).digest();
}

export function encryptSecret(plaintext) {
  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(cipherText) {
  const [ivHex, tagHex, dataHex] = String(cipherText).split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Malformed encrypted secret');
  }
  const key = getAesKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

export function signWebhookPayload(secret, timestamp, payloadObject) {
  const serialized = typeof payloadObject === 'string' ? payloadObject : JSON.stringify(payloadObject);
  const signedContent = `${timestamp}.${serialized}`;
  const signature = crypto.createHmac('sha256', secret).update(signedContent).digest('hex');
  return `t=${timestamp},v1=${signature}`;
}

export function verifyWebhookSignature(secret, signatureHeader, payloadObject, toleranceSeconds = 300) {
  if (!signatureHeader || typeof signatureHeader !== 'string') return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((part) => {
      const idx = part.indexOf('=');
      return idx === -1 ? [part.trim(), ''] : [part.slice(0, idx).trim(), part.slice(idx + 1).trim()];
    })
  );

  const timestamp = Number(parts.t);
  const providedSig = parts.v1;
  if (!timestamp || !providedSig) return false;

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  if (ageSeconds > toleranceSeconds) return false;

  const serialized = typeof payloadObject === 'string' ? payloadObject : JSON.stringify(payloadObject);
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${serialized}`)
    .digest('hex');

  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sortKeysDeep(val) {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === 'object' && !(val instanceof Date)) {
    return Object.keys(val)
      .sort()
      .reduce((acc, k) => {
        if (val[k] !== undefined) acc[k] = sortKeysDeep(val[k]);
        return acc;
      }, {});
  }
  return val;
}

export function canonicalStringify(obj) {
  return JSON.stringify(sortKeysDeep(obj));
}
