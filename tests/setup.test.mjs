import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  initialize,
  root,
  configPath,
  personalDefaults,
  problems,
  saveConfig,
} from '../scripts/config.mjs';
import { checkAccount, checkPikPak, publish, verify } from '../scripts/services.mjs';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'b2p-config-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, '.private'));
  for (const file of ['config.example.json', 'wrangler.jsonc'])
    await copyFile(join(root, file), join(dir, file));
  return dir;
}

const health = { status: 200, data: { service: 'Baidu2PikPak' } };
const url = 'https://baidu2pikpak.example.workers.dev';
const accountId = 'a'.repeat(32);
const identity =
  (...ids) =>
  () =>
    JSON.stringify({ loggedIn: true, accounts: ids.map((id) => ({ id })) });

test('fresh setup auto-fills validated data and separates browser and Worker credentials', async (t) => {
  const dir = await fixture(t);
  const config = await initialize(dir, {});
  assert.deepEqual(problems(config), ['baiduAppKey 缺失或格式无效']);
  assert.equal(Buffer.from(config.encryptionKey, 'base64url').length, 32);
  assert.equal(config.apiKey.length, 64);
  assert.notEqual(config.apiKey, (await initialize(await fixture(t), {})).apiKey);
  config.baiduAppKey = 'demo-client';
  config.cloudflareApiToken = 'cloud-only';
  checkAccount(config, identity(accountId));
  assert.equal(config.cloudflareAccountId, accountId);
  await checkPikPak(
    config,
    async (endpoint, token) => {
      assert.equal(endpoint, 'https://api-drive.mypikpak.com/drive/v1/files?limit=1');
      assert.equal(token, 'pat-only');
      return { status: 200, data: { files: [] } };
    },
    { PIKPAK_TOKEN: 'pat-only' },
  );
  const calls = [];
  const run = (_, args, stdin) => {
    calls.push(args[0]);
    assert.ok(args.includes(config.workerName));
    assert.ok(!args.includes(config.pikpakToken));
    if (args[0] === 'versions') return null;
    if (args[0] === 'deploy') return 'Uploaded baidu2pikpak\n  ' + url + '\n';
    assert.deepEqual(stdin, {
      ADMIN_KEY: config.apiKey,
      RELAY_ENCRYPTION_KEY: config.encryptionKey,
      PIKPAK_TOKEN: 'pat-only',
    });
  };
  await publish(config, 'setup', (value) => saveConfig(value, dir), run);
  assert.deepEqual(calls, ['versions', 'deploy', 'secret']);
  assert.deepEqual(await initialize(dir, {}), config);
  assert.deepEqual(personalDefaults(config), {
    workerUrl: url,
    apiKey: config.apiKey,
    appKey: 'demo-client',
  });
  const checks = [];
  await verify(config, async (endpoint, token) => {
    checks.push([endpoint, token]);
    return endpoint.endsWith('/health') ? health : { status: 200, data: { ok: true } };
  });
  assert.deepEqual(checks, [
    [url + '/health', undefined],
    [url + '/api/check', config.apiKey],
  ]);
});

test('migration retains the original service and keys and only runs once', async (t) => {
  const dir = await fixture(t);
  const client = {
    workerUrl: 'https://previous.example.workers.dev',
    appKey: 'legacy',
    apiKey: 'a'.repeat(64),
  };
  const server = { encryptionKey: Buffer.alloc(32, 2).toString('base64url') };
  await writeFile(join(dir, '.private/client-config.json'), JSON.stringify(client));
  await writeFile(join(dir, '.private/server-config.json'), JSON.stringify(server));
  const config = await initialize(dir, {});
  assert.equal(config.workerName, 'previous');
  assert.equal(config.baiduAppKey, 'legacy');
  assert.equal(config.apiKey, client.apiKey);
  assert.equal(config.encryptionKey, server.encryptionKey);
  config.baiduAppKey = 'replacement';
  await saveConfig(config, dir);
  assert.deepEqual(await initialize(dir, { BAIDU_APP_KEY: 'stale' }), config);
  assert.match(problems({ ...config, workerName: 'other' }).join(), /不同/);
  await saveConfig({ ...config, encryptionKey: '' }, dir);
  await assert.rejects(initialize(dir, {}), /原配置/);
});

test('invalid JSON does not disclose secrets or overwrite the file', async (t) => {
  const dir = await fixture(t);
  const file = join(dir, configPath);
  const broken = '{"pikpakToken": "private-value" missing}';
  await writeFile(file, broken);
  await assert.rejects(
    initialize(dir, {}),
    (e) => !e.message.includes('private-value') && e.message.includes('JSON'),
  );
  assert.equal(await readFile(file, 'utf8'), broken);
});

test('failed CLI tokens are not imported, and a user-supplied PAT takes precedence', async (t) => {
  const dir = await fixture(t);
  const config = await initialize(dir, {});
  await mkdir(join(dir, '.pikpak'));
  await writeFile(join(dir, '.pikpak/.pat.json'), JSON.stringify({ token: 'expired' }));
  await assert.rejects(
    checkPikPak(config, async () => ({ status: 401, data: { error: 'unauthenticated' } }), {}, dir),
    /失效/,
  );
  assert.equal(config.pikpakToken, '');
  config.pikpakToken = 'fresh';
  await checkPikPak(
    config,
    async (_, token) => {
      assert.equal(token, 'fresh');
      return { status: 200, data: { files: [] } };
    },
    { PIKPAK_TOKEN: 'wrong' },
    dir,
  );
});

test('multiple Cloudflare accounts and unexpected deployment targets do not silently overwrite', async (t) => {
  const config = await initialize(await fixture(t), {});
  assert.throws(() => checkAccount(config, identity(accountId, 'b'.repeat(32))), /唯一/);
  assert.equal(config.cloudflareAccountId, '');
  const existing = (_, args) => {
    assert.equal(args[0], 'versions');
    return '[]';
  };
  await assert.rejects(publish(config, 'setup', assert.fail, existing), /同名/);
  config.workerUrl = url;
  await assert.rejects(
    publish(config, 'setup', assert.fail, existing, async () => ({
      status: 200,
      data: { service: 'other' },
    })),
    /停止覆盖/,
  );
  await assert.rejects(
    publish(config, 'configure', assert.fail, () => null),
    /找不到/,
  );
});

test('PAT rotation updates secrets without deploying code and checks do not accept a failed login', async (t) => {
  const config = await initialize(await fixture(t), {});
  config.workerUrl = url;
  config.pikpakToken = 'refreshed';
  const calls = [];
  await publish(
    config,
    'configure',
    assert.fail,
    (_, args, input) => {
      calls.push(args[0]);
      if (args[0] === 'secret') assert.equal(input.PIKPAK_TOKEN, 'refreshed');
      return '[]';
    },
    async () => health,
  );
  assert.deepEqual(calls, ['versions', 'secret']);
  await assert.rejects(
    verify(
      config,
      async (endpoint) =>
        endpoint.endsWith('/health') ? health : { status: 502, data: { error: 'unauthenticated' } },
      async () => {},
    ),
    /令牌失效/,
  );
});
