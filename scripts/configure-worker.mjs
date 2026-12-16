import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { workerOrigin } from '../shared/endpoint.js';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
async function optional(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw new Error('请检查 JSON 配置文件 ' + path);
  }
}
const clientPath = '.private/client-config.json';
const serverPath = '.private/server-config.json';
const client = await optional(clientPath);
const server = await optional(serverPath);
const token =
  process.env.PIKPAK_TOKEN || (await optional(join(homedir(), '.pikpak', '.pat.json'))).token;
if (!token?.trim()) throw Error('请设置环境变量 PIKPAK_TOKEN 或先登录 PikPak CLI，详见 INSTALL.md');
const input = createInterface({ input: process.stdin, output: process.stdout });
try {
  client.workerUrl = workerOrigin(
    process.env.WORKER_URL ||
      client.workerUrl ||
      (await input.question('已部署的 Worker 地址（https://…） ')).trim(),
  );
  client.appKey =
    process.env.BAIDU_APP_KEY ||
    client.appKey ||
    (await input.question('百度网盘应用的 AppKey ')).trim();
} finally {
  input.close();
}
if (!/^[a-zA-Z0-9_-]+$/.test(client.appKey)) throw Error('百度 AppKey 格式无效');
const deployment = JSON.parse(await readFile('wrangler.jsonc', 'utf8'));
if (
  client.workerUrl.endsWith('.workers.dev') &&
  new URL(client.workerUrl).hostname.split('.')[0] !== deployment.name
) {
  throw Error('Worker 地址和 wrangler.jsonc 中的 name 不匹配，请先核对目标。');
}
client.apiKey ||= randomBytes(32).toString('hex');
server.encryptionKey ||= randomBytes(32).toString('base64url');
await mkdir('.private', { recursive: true, mode: 0o700 });
for (const [path, value] of [
  [clientPath, client],
  [serverPath, server],
]) {
  await writeFile(path, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
}
const secrets = {
  ADMIN_KEY: client.apiKey,
  RELAY_ENCRYPTION_KEY: server.encryptionKey,
  PIKPAK_TOKEN: token.trim(),
};
const result = spawnSync(
  process.execPath,
  ['node_modules/wrangler/bin/wrangler.js', 'secret', 'bulk'],
  {
    input: JSON.stringify(secrets),
    stdio: ['pipe', 'inherit', 'inherit'],
    windowsHide: true,
    timeout: 120000,
  },
);
if (result.status !== 0)
  throw Error('写入 Cloudflare Secrets 失败，检查 Wrangler 登录和部署后重试。');
console.log('已完成配置。运行 npm run build:personal 生成个人安装包。');
