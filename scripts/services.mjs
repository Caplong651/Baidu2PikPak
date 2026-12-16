import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { EnvHttpProxyAgent, fetch } from 'undici';
import { root, optionalJson, workerSecrets, workerNameFromUrl } from './config.mjs';

const dispatcher = new EnvHttpProxyAgent();

export async function probe(url, token) {
  try {
    const response = await fetch(url, {
      dispatcher,
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  } catch {
    throw Error('网络请求失败，请检查网络或代理后重试。');
  }
}

export async function checkPikPak(config, request = probe, env = process.env, home = homedir()) {
  const imported = !config.pikpakToken;
  const token =
    config.pikpakToken ||
    env.PIKPAK_TOKEN ||
    (await optionalJson(join(home, '.pikpak/.pat.json')))?.token;
  if (typeof token !== 'string' || !token.trim())
    throw Error('缺少 pikpakToken，请在 PikPak 中创建个人访问令牌。');
  const { status, data } = await request(
    'https://api-drive.mypikpak.com/drive/v1/files?limit=1',
    token.trim(),
  );
  if (status === 401 || data?.error === 'unauthenticated')
    throw Error('PikPak 令牌失效，请在 pikpakToken 填写有效的新令牌。');
  if (status === 403) throw Error('PikPak 拒绝读取文件，请核对令牌权限。');
  if (status !== 200 || data?.error || !Array.isArray(data?.files))
    throw Error(`PikPak 文件读取检查失败（HTTP ${status}），请检查网络和配额。`);
  if (imported) config.pikpakToken = token.trim();
}

// Keep process arguments and output free of credentials, including on errors.
export function wrangler(config, args, input) {
  const env = { ...process.env, NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false' };
  delete env.PIKPAK_TOKEN;
  if (config.cloudflareAccountId) env.CLOUDFLARE_ACCOUNT_ID = config.cloudflareAccountId;
  if (config.cloudflareApiToken) env.CLOUDFLARE_API_TOKEN = config.cloudflareApiToken;
  const result = spawnSync(
    process.execPath,
    [join(root, 'node_modules/wrangler/bin/wrangler.js'), ...args],
    {
      cwd: root,
      env,
      encoding: 'utf8',
      input: input ? JSON.stringify(input) : '',
      timeout: 150000,
      windowsHide: true,
    },
  );
  if (result.error) throw Error('Wrangler 未能完成操作。请检查安装和网络，重试前核实云端状态。');
  const output = result.stdout || '';
  if (result.status === 0) return output;
  const detail = output + '\n' + result.stderr;
  if (
    args[0] === 'versions' &&
    /\b10007\b|This Worker does not exist on your account/i.test(detail)
  )
    return null;
  if (args[0] === 'whoami' || /not authenticated|authentication error|not logged in/i.test(detail))
    throw Error(
      'Cloudflare 身份未确认，请检查网络、登录状态或 API 令牌，必要时运行 npx wrangler login。',
    );
  if (/subdomain.*workers\.dev|workers\.dev.*subdomain/i.test(detail))
    throw Error('请先在 Cloudflare Workers & Pages 中启用 workers.dev 子域名。');
  const code = detail.match(/\[code:\s*(\d+)\]/i)?.[1];
  throw Error(
    `Wrangler ${args[0]} 执行失败${code ? '（错误码 ' + code + '）' : ''}，请核对账号、Worker 权限和网络。`,
  );
}

export function checkAccount(config, run = wrangler) {
  let profile;
  const output = run(config, ['whoami', '--json']);
  try {
    profile = JSON.parse(output);
  } catch {
    throw Error('无法解析 Wrangler 账号信息，请运行 npm ci 并检查登录状态。');
  }
  if (!profile.loggedIn) throw Error('Cloudflare 未登录，请运行 npx wrangler login。');
  const accounts = profile.accounts || [];
  const requested = config.cloudflareAccountId;
  if (requested && accounts.some((a) => a.id === requested)) return;
  if (
    requested &&
    !accounts.length &&
    (config.cloudflareApiToken || process.env.CLOUDFLARE_API_TOKEN)
  )
    return;
  if (requested) throw Error('当前登录账号与 cloudflareAccountId 不匹配，请核对选中的账号。');
  if (accounts.length !== 1)
    throw Error('无法唯一选择 Cloudflare 账号，请在 cloudflareAccountId 填写目标账号 ID。');
  if (!/^[0-9a-f]{32}$/i.test(accounts[0].id)) throw Error('未获得有效 Cloudflare 账号 ID。');
  config.cloudflareAccountId = accounts[0].id;
}

export async function publish(config, mode, save, run = wrangler, request = probe) {
  const target = ['--name', config.workerName];
  const exists = run(config, ['versions', 'list', ...target, '--json']) !== null;
  if (exists) {
    if (!config.workerUrl)
      throw Error('同名 Worker 已存在。请为新部署换一个 workerName，或恢复原有配置。');
    const health = await request(config.workerUrl + '/health');
    if (health.status !== 200 || health.data?.service !== 'Baidu2PikPak')
      throw Error('无法确认原服务为 Baidu2PikPak，已停止覆盖。请检查 workerUrl。');
  } else if (mode === 'configure' || config.workerUrl) {
    throw Error(
      '目标账号下找不到已配置的 Worker，请核对账号和服务名。首次部署请将 workerUrl 留空并运行 npm run setup。',
    );
  }
  if (mode === 'setup') {
    const output = run(config, ['deploy', ...target]);
    const url = output.match(/https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\b/i)?.[0];
    if (!url || workerNameFromUrl(url) !== config.workerName)
      throw Error(
        '部署命令已结束，但未识别到对应的 workers.dev 地址。请在控制台核对后填写 workerUrl。',
      );
    if (!config.workerUrl) {
      config.workerUrl = url;
      await save(config);
    } else if (workerNameFromUrl(config.workerUrl) && url !== config.workerUrl) {
      throw Error('部署返回的地址与 workerUrl 不一致，未写入密钥，请核对 Cloudflare 账号。');
    }
  }
  run(config, ['secret', 'bulk', ...target], workerSecrets(config));
}

export async function verify(config, request = probe, wait = delay) {
  if (!config.workerUrl) throw Error('尚未配置 workerUrl。');
  let issue = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await wait(2000 * attempt);
    const health = await request(config.workerUrl + '/health');
    if (health.status !== 200 || health.data?.service !== 'Baidu2PikPak') {
      issue = '未识别到 Baidu2PikPak 服务，请核对 workerUrl。';
      continue;
    }
    const check = await request(config.workerUrl + '/api/check', config.apiKey);
    if (check.status === 200 && check.data?.ok === true) return;
    issue =
      check.status === 401
        ? 'Worker 的 ADMIN_KEY 与 apiKey 不一致。'
        : check.data?.error?.includes?.('unauthenticated')
          ? 'Worker 的 PikPak 令牌失效，请更新 pikpakToken。'
          : `Worker 连接验证失败（HTTP ${check.status}），请核对密钥和 PikPak 读取权限。`;
  }
  throw Error(issue);
}
