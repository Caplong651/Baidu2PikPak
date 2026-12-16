import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { selection, acceptAuthorization, links } from '../userscript/baidu.js';
import { workerOrigin } from '../shared/endpoint.js';

const source = await readFile(new URL('../dist/Baidu2PikPak.user.js', import.meta.url), 'utf8');

test('the installer is standalone with no preconfigured connection or remote code', () => {
  new vm.Script(source);
  assert.match(source, /^\/\/ @namespace\s+https:\/\/github.com\/Caplong651\/Baidu2PikPak$/m);
  assert.match(source, /^\/\/ @icon\s+data:image\/svg\+xml;base64,/m);
  assert.doesNotMatch(source, /@require|@connect\s+\*|https:\/\/[\w-]+\.[\w-]+\.workers\.dev(?!")/);
  assert.match(source, /^\/\/ @connect\s+workers\.dev$/m);
});
test('only HTTPS origins without credentials are accepted', () => {
  assert.equal(workerOrigin('https://relay.example/'), 'https://relay.example');
  for (const url of [
    'https://key@relay.example',
    'http://relay.example',
    'https://x.example/redirect',
    'https://x.example/?key=1',
  ])
    assert.throws(() => workerOrigin(url));
});
test('selection uses the page list or its Vue model and refuses mixed folders', () => {
  const rows = [{ fs_id: 123, filename: '示例.txt' }];
  const page = {
    location: { pathname: '/disk/main' },
    document: { querySelector: () => null },
    require: () => ({ instanceForSystem: { list: { getSelected: () => rows } } }),
  };
  assert.deepEqual(selection(page), [{ id: '123', name: '示例.txt', size: 0 }]);
  page.document.querySelector = () => ({
    __vueParentComponent: { proxy: { selectedList: { value: rows } } },
  });
  delete page.require;
  assert.equal(selection(page)[0].name, '示例.txt');
  rows.push({ isdir: '1' });
  assert.throws(() => selection(page), /文件夹/);
  page.location.pathname = '/s/example';
  assert.throws(() => selection(page), /自己的百度网盘/);
});
test('OAuth callback requires a pending matching state and cannot be replayed', () => {
  const store = new Map([
    ['pending', { state: 'nonce', appKey: 'demo', until: Date.now() + 10000 }],
  ]);
  globalThis.GM_getValue = (k) => store.get(k);
  globalThis.GM_setValue = (k, v) => store.set(k, v);
  globalThis.GM_deleteValue = (k) => store.delete(k);
  const callback = (state) =>
    new URL('https://openapi.baidu.com/oauth/2.0/login_success#access_token=demo&state=' + state);
  assert.equal(acceptAuthorization(callback('wrong')), false);
  assert.equal(store.has('authorization'), false);
  assert.equal(acceptAuthorization(callback('nonce')), true);
  assert.equal(store.get('authorization').token, 'demo');
  assert.equal(acceptAuthorization(callback('nonce')), false);
});
test('link lookup batches IDs and retries expired authorization exactly once', async () => {
  globalThis.GM_getValue = () => ({ token: 'expired', appKey: 'demo' });
  const batches = [];
  globalThis.GM_xmlhttpRequest = ({ url, onload }) => {
    const query = new URL(url).searchParams;
    const ids = JSON.parse(query.get('fsids'));
    batches.push(ids.length);
    const data =
      query.get('access_token') === 'expired'
        ? { errno: 112 }
        : {
            errno: 0,
            list: ids.map((fs_id) => ({
              fs_id,
              dlink: 'https://d.pcs.baidu.com/file?access_token=old',
            })),
          };
    onload({ status: 200, responseText: JSON.stringify(data) });
  };
  const result = await links(
    Array.from({ length: 51 }, (_, id) => ({ id: String(id) })),
    'demo',
    async () => 'new',
  );
  assert.deepEqual(batches, [50, 50, 1]);
  assert.equal(result.size, 51);
  assert.deepEqual(new URL(result.get('50')).searchParams.getAll('access_token'), ['new']);
});
