import { HttpError } from './http.js';
const encoder = new TextEncoder();
const AAD = encoder.encode('Baidu2PikPak:relay:v1');
function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
function unbase64url(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encoding');
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}
async function encryptionKey(env) {
  if (!env.RELAY_ENCRYPTION_KEY) throw new HttpError(503, '中转服务尚未配置加密密钥');
  const bytes = unbase64url(env.RELAY_ENCRYPTION_KEY);
  if (bytes.length !== 32) throw new HttpError(503, '中转加密密钥配置无效');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(data, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: AAD },
      await encryptionKey(env),
      encoder.encode(JSON.stringify(data)),
    ),
  );
  const bytes = new Uint8Array(iv.length + encrypted.length);
  bytes.set(iv);
  bytes.set(encrypted, iv.length);
  return base64url(bytes);
}
async function unseal(token, env) {
  try {
    if (token.length > 16000) throw new Error('Too long');
    const bytes = unbase64url(token);
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: AAD },
      await encryptionKey(env),
      bytes.slice(12),
    );
    const data = JSON.parse(new TextDecoder().decode(plaintext));
    if (data.v !== 1 || !Number.isFinite(data.exp)) throw new Error('Invalid payload');
    if (Date.now() > data.exp) throw new HttpError(410, '中转链接已过期，请回到百度网盘重新提交');

    return data;
  } catch (error) {
    if (error instanceof HttpError && [410, 503].includes(error.status)) throw error;
    throw new HttpError(404, 'Not found');
  }
}
export { seal, unseal, encryptionKey };
