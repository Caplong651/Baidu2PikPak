import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workerOrigin } from '../shared/endpoint.js';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const configPath = '.private/config.json';

export async function optionalJson(file) {
  try {
    const data = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    return data;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    // JSON.parse diagnostics may contain part of a token.
    throw Error(`无法读取 ${file}，请检查权限和 JSON 格式（使用双引号，最后一项不加逗号）。`);
  }
}

export async function saveConfig(config, dir = root) {
  await mkdir(join(dir, '.private'), { recursive: true, mode: 0o700 });
  const file = join(dir, configPath);
  const tmp = file + '.' + randomBytes(6).toString('hex') + '.tmp';
  await writeFile(tmp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  await rename(tmp, file);
}

export function workerNameFromUrl(url) {
  return new URL(workerOrigin(url)).hostname.match(/^([a-z0-9-]+)\.[a-z0-9-]+\.workers\.dev$/)?.[1];
}

export async function initialize(dir = root, env = process.env) {
  const template = await optionalJson(join(dir, 'config.example.json'));
  if (!template) throw Error('找不到 config.example.json，请检查项目目录。');
  const saved = await optionalJson(join(dir, configPath));
  const config = { ...template, ...saved };
  if (!saved) {
    const client = await optionalJson(join(dir, '.private/client-config.json'));
    const server = await optionalJson(join(dir, '.private/server-config.json'));
    const deployment = await optionalJson(join(dir, 'wrangler.jsonc'));
    config.workerUrl = env.WORKER_URL || client?.workerUrl || '';
    config.workerName =
      (config.workerUrl && workerNameFromUrl(config.workerUrl)) ||
      deployment?.name ||
      config.workerName;
    config.baiduAppKey = env.BAIDU_APP_KEY || client?.appKey || '';
    config.apiKey = client?.apiKey || '';
    config.encryptionKey = server?.encryptionKey || '';
    config.cloudflareAccountId = env.CLOUDFLARE_ACCOUNT_ID || '';
  }
  for (const key of Object.keys(template)) {
    if (typeof config[key] !== 'string') throw Error(`${key} 必须是字符串。`);
    config[key] = config[key].trim();
  }
  if (Object.keys(config).some((key) => !Object.hasOwn(template, key)))
    throw Error('配置中有未知字段，请对照 config.example.json 检查拼写。');
  if (config.workerUrl) config.workerUrl = workerOrigin(config.workerUrl);
  // Existing deployments must retain both keys so installed clients and in-flight links survive.
  if (config.workerUrl && (!config.apiKey || !config.encryptionKey))
    throw Error('已有 Worker 缺少 apiKey 或 encryptionKey，请从原配置恢复，避免意外更换密钥。');
  config.apiKey ||= randomBytes(32).toString('hex');
  config.encryptionKey ||= randomBytes(32).toString('base64url');
  if (JSON.stringify(config) !== JSON.stringify(saved)) await saveConfig(config, dir);
  return config;
}

export function problems(config) {
  const missing = [];
  if (!/^[a-zA-Z0-9_-]+$/.test(config.baiduAppKey)) missing.push('baiduAppKey 缺失或格式无效');
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(config.workerName))
    missing.push('workerName 请使用小写字母、数字和中划线');
  if (config.workerUrl) {
    const name = workerNameFromUrl(config.workerUrl);
    if (name && name !== config.workerName)
      missing.push('workerName 与 workerUrl 指向不同的 Worker');
  }
  if (config.cloudflareAccountId && !/^[a-f0-9]{32}$/i.test(config.cloudflareAccountId))
    missing.push('cloudflareAccountId 必须为 32 位十六进制');
  if (!/^[\x21-\x7e]{32,256}$/.test(config.apiKey))
    missing.push('apiKey 需为 32 至 256 位可见 ASCII 字符');
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(config.encryptionKey) ||
    Buffer.from(config.encryptionKey, 'base64url').toString('base64url') !== config.encryptionKey
  )
    missing.push('encryptionKey 必须为 32 字节的 Base64URL 编码');
  return missing;
}

export function personalDefaults(config) {
  const errors = problems(config);
  if (!config.workerUrl) errors.push('workerUrl 尚未生成，请先运行 npm run setup');
  if (errors.length) throw Error(errors.join('，'));
  return {
    workerUrl: workerOrigin(config.workerUrl),
    apiKey: config.apiKey,
    appKey: config.baiduAppKey,
  };
}

export function workerSecrets(config) {
  return {
    ADMIN_KEY: config.apiKey,
    RELAY_ENCRYPTION_KEY: config.encryptionKey,
    PIKPAK_TOKEN: config.pikpakToken,
  };
}
