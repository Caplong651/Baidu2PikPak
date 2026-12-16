// Run the built installer in a disposable browser context. No cloud requests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 740 },
    deviceScaleFactor: 1.5,
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="zh"><body style="background:#eef0f5"></body></html>',
    }),
  );
  function setupDrive() {
    // Expose the test fixture's shadow tree to Playwright.
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function () {
      return attach.call(this, { mode: 'open' });
    };
    window.unsafeWindow = window;
    window.rows = [
      { filename: '课程笔记.dat', fs_id: 1, size: 8420000 },
      { filename: '设计素材.dat', fs_id: 2, size: 214000000 },
    ];
    window.require = () => ({ instanceForSystem: { list: { getSelected: () => window.rows } } });
    window.storage = {};
    window.requests = [];
    window.GM_getValue = (key, fallback) => storage[key] ?? fallback;
    window.GM_setValue = (key, value) => {
      storage[key] = structuredClone(value);
    };
    window.GM_deleteValue = (key) => delete storage[key];
    window.GM_registerMenuCommand = () => {};
    window.GM_xmlhttpRequest = (opts) => {
      const url = new URL(opts.url),
        path = url.pathname;
      const body = opts.data && JSON.parse(opts.data);
      requests.push({ path, body });
      let result;
      if (path === '/api/check') result = { ok: true };
      else if (path === '/api/folders') {
        if (url.searchParams.get('parentId')) result = { folders: [] };
        else if (url.searchParams.has('pageToken') && url.searchParams.get('pageToken'))
          result = { folders: [{ id: 'archive', name: '课程资料' }] };
        else result = { folders: [{ id: 'one', name: '工作文档' }], nextPageToken: 'more' };
      } else if (path.endsWith('/multimedia'))
        result = {
          errno: 0,
          list: rows.map((row) => ({
            fs_id: row.fs_id,
            dlink: 'https://d.pcs.baidu.com/file/example',
          })),
        };
      else if (path === '/api/transfers' && body.name.includes('设计'))
        result = { error: '示例错误' };
      else if (path === '/api/transfers')
        result = { task: { id: 't1', phase: 'PHASE_TYPE_RUNNING', progress: 25 } };
      else if (path === '/api/tasks/t1')
        result = { task: { id: 't1', phase: 'PHASE_TYPE_COMPLETE' } };
      else throw Error('Unexpected request ' + path);
      opts.onload({ status: result.error ? 502 : 200, responseText: JSON.stringify(result) });
    };
  }
  const installer = await readFile('dist/Baidu2PikPak.user.js', 'utf8');
  await page.addInitScript({ content: `(${setupDrive.toString()})();\n${installer}` });
  await page.goto('https://pan.baidu.com/disk/main');
  // Simulate the drive's global file-paste shortcut, including capture listeners.
  await page.evaluate(() => {
    window.driveEvents = [];
    function intercept(event) {
      if (event.type === 'keydown' && !(event.ctrlKey && event.key.toLowerCase() === 'v')) return;
      if (event.type === 'beforeinput' && event.inputType !== 'insertFromPaste') return;
      driveEvents.push(event.type);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    for (const type of ['keydown', 'paste', 'beforeinput', 'contextmenu']) {
      window.addEventListener(type, intercept, true);
      document.addEventListener(type, intercept, true);
    }
  });
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const fill = (selector, text) => page.locator(selector).fill(text);
  const submit = () => click('存到 PikPak');
  assert.equal(await page.evaluate(() => requests.length), 0);
  await click('设置');
  await fill('#endpoint', 'https://relay.example');
  const secret = page.locator('#secret');
  await fill('#secret', 'replace-me');
  await secret.press('Control+a');
  await page.context().grantPermissions(['clipboard-write']);
  await page.evaluate(() => navigator.clipboard.writeText('demo-key'));
  await secret.press('Control+v');
  assert.equal(await secret.inputValue(), 'demo-key');
  // Context-menu paste has no preceding keydown.
  await fill('#secret', '');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', commands: ['Paste'] });
  assert.equal(await secret.inputValue(), 'demo-key');
  assert.equal(
    await secret.evaluate((el) =>
      el.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      ),
    ),
    true,
  );
  assert.deepEqual(await page.evaluate(() => driveEvents), []);
  await fill('#app', 'example');
  await click('测试连接并保存');
  assert.equal(await page.evaluate(() => storage.settings.apiKey), 'demo-key');
  await page.keyboard.press('Control+v');
  assert.deepEqual(await page.evaluate(() => driveEvents.splice(0)), ['keydown']);
  await page.evaluate(() => {
    storage.authorization = { token: 'test-only', appKey: 'example' };
  });
  await submit();
  await click('加载更多');
  await click('课程资料');
  await page.locator('#remember').check();
  await click('保存到这里');
  await fill('#suffix', '../');
  assert.equal(await page.locator('.primary').isDisabled(), true);
  await fill('#suffix', '7z');
  await page.getByText('课程笔记.7z', { exact: false }).first().waitFor();
  if (process.argv.includes('--preview')) {
    const box = await page.locator('dialog').boundingBox();
    await page.screenshot({
      path: 'assets/preview.png',
      clip: { x: box.x - 36, y: box.y - 30, width: box.width + 72, height: box.height + 72 },
    });
  }
  await click('取消');
  assert.equal(
    await page.evaluate(() =>
      requests.some((r) => r.path.endsWith('multimedia') || r.path === '/api/transfers'),
    ),
    false,
  );
  await submit();
  assert.equal(await page.locator('#suffix').inputValue(), '');
  await fill('#suffix', '.7z');
  await click('开始转存');
  await page.getByText('示例错误').waitFor();
  const sent = await page.evaluate(() =>
    requests.filter((r) => r.path === '/api/transfers').map((r) => r.body),
  );
  assert.deepEqual(
    sent.map((body) => [body.name, body.extension, body.parentId, body.cookie]),
    [
      ['课程笔记.dat', '.7z', 'archive', undefined],
      ['设计素材.dat', '.7z', 'archive', undefined],
    ],
  );
  await click('刷新进度');
  await page.getByText('已保存', { exact: true }).waitFor();
  await page.getByText('关闭', { exact: true }).click();
  const history = await page.evaluate(() => storage.history);
  assert.equal(history[0].name, '课程笔记.7z');
  assert.equal(history.length, 1);
  assert.doesNotMatch(JSON.stringify(history), /test-only|access_token|demo-key/);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.evaluate(() => {
    rows = [{ filename: '<img src=x onerror=alert(1)>.dat', fs_id: 3 }];
  });
  await submit();
  assert.equal(await page.locator('dialog img').count(), 0);
  assert.ok(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('Passed desktop and narrow-screen transfer flows');
} finally {
  await browser.close();
}
