import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';

const origin = 'https://relay.example';
const source = 'https://d.pcs.baidu.com/file/test?access_token=source-secret';
const env = {
  ADMIN_KEY: 'admin-test',
  PIKPAK_TOKEN: 'pikpak-test',
  RELAY_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64url'),
};
const post = (body) =>
  new Request(origin + '/api/transfers', {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-test', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
const transfer = (extra = {}) => ({ name: '中文课件.tar', url: source, ...extra });
async function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}
async function create(extra = {}) {
  const response = await worker.fetch(post(transfer(extra)), env);
  assert.equal(response.status, 201);
  return response.json();
}
function apiMock(onCreate) {
  return async (url, options) => {
    assert.equal(url, 'https://api-drive.mypikpak.com/drive/v1/files');
    assert.equal(options.headers.Authorization, 'Bearer pikpak-test');
    assert.equal(options.redirect, 'manual');
    const body = JSON.parse(options.body);
    assert.equal(body.upload_type, 'UPLOAD_TYPE_URL');
    assert.equal(body.folder_type, '');
    onCreate(body);
    return Response.json({
      task: { id: 'task-1', phase: 'PHASE_TYPE_RUNNING', params: { secret: 'do-not-return' } },
    });
  };
}

test('unauthorized submissions and arbitrary origins never reach upstream', async () => {
  await withFetch(
    () => {
      throw Error('Must not fetch');
    },
    async () => {
      assert.equal(
        (await worker.fetch(new Request(origin + '/api/transfers', { method: 'POST' }), env))
          .status,
        401,
      );
      for (const url of [
        'https://evil.example/file',
        'https://d.pcs.baidu.com.evil.example/file',
        'http://d.pcs.baidu.com/file',
        'https://user:pass@d.pcs.baidu.com/file',
        'https://d.pcs.baidu.com:444/file',
      ]) {
        assert.equal((await worker.fetch(post(transfer({ url })), env)).status, 400);
      }
    },
  );
});

test('creates a PikPak task using an opaque per-file encrypted relay URL', async () => {
  let target;
  await withFetch(
    apiMock((body) => {
      target = body.url.url;
      assert.equal(body.name, '中文课件.tar');
    }),
    async () => {
      const result = await create({ cookie: 'BDUSS=private-cookie' });
      assert.equal(result.task.id, 'task-1');
      assert.ok(!JSON.stringify(result).includes('do-not-return'));
      assert.ok(!target.includes('source-secret'));
      assert.ok(!target.includes('private-cookie'));
      assert.equal(new URL(target).origin, origin);
      assert.ok(new URL(target).pathname.endsWith(encodeURIComponent('中文课件.tar')));
    },
  );
});

test('relays binary Range data and approved redirects, strips source cookies', async () => {
  let target;
  await withFetch(
    apiMock((body) => {
      target = body.url.url;
    }),
    () => create({ cookie: 'BDUSS=private-cookie' }),
  );
  let count = 0;
  await withFetch(
    async (url, options) => {
      assert.equal(options.headers.get('Range'), 'bytes=0-3');
      assert.equal(options.headers.get('Cookie'), 'BDUSS=private-cookie');
      assert.equal(options.headers.get('User-Agent'), 'pan.baidu.com');
      if (count++ === 0)
        return new Response(null, {
          status: 302,
          headers: { Location: 'https://node.baidupcs.com/file' },
        });
      return new Response(new Uint8Array([0, 12, 128, 255]), {
        status: 206,
        headers: {
          'Content-Range': 'bytes 0-3/100',
          'Content-Type': 'application/x-tar',
          'Set-Cookie': 'not-for-pikpak',
        },
      });
    },
    async () => {
      const response = await worker.fetch(
        new Request(target, { headers: { Range: 'bytes=0-3' } }),
        env,
      );
      assert.equal(response.status, 206);
      assert.equal(response.headers.get('Content-Range'), 'bytes 0-3/100');
      assert.equal(response.headers.get('Set-Cookie'), null);
      assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [0, 12, 128, 255]);
    },
  );
  assert.equal(count, 2);
});

test('tampered links, mismatched names, expiry and cross-host redirects are rejected', async () => {
  let target;
  await withFetch(
    apiMock((body) => {
      target = body.url.url;
    }),
    () => create(),
  );
  await withFetch(
    () => {
      throw Error('Must not fetch');
    },
    async () => {
      const tampered = new URL(target);
      const parts = tampered.pathname.split('/');
      parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
      tampered.pathname = parts.join('/');
      assert.equal((await worker.fetch(new Request(tampered), env)).status, 404);
      assert.equal(
        (
          await worker.fetch(
            new Request(target.replace(encodeURIComponent('中文课件.tar'), 'other.tar')),
            env,
          )
        ).status,
        404,
      );
      const now = Date.now;
      Date.now = () => now() + 3 * 3600000;
      try {
        assert.equal((await worker.fetch(new Request(target), env)).status, 410);
      } finally {
        Date.now = now;
      }
    },
  );
  let count = 0;
  await withFetch(
    async () => {
      count++;
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://untrusted.example' },
      });
    },
    async () => {
      assert.equal((await worker.fetch(new Request(target), env)).status, 400);
    },
  );
  assert.equal(count, 1);
});

test('validates request size, filename, cookie and expiration before creating tasks', async () => {
  await withFetch(
    () => {
      throw Error('Must not fetch');
    },
    async () => {
      for (const invalid of [
        { name: '../escape' },
        { cookie: 'BDUSS=x\r\nAuthorization: secret' },
        { ttlSeconds: 1 },
        { parentId: '../folder' },
      ]) {
        assert.equal((await worker.fetch(post(transfer(invalid)), env)).status, 400);
      }
      assert.equal(
        (await worker.fetch(post(transfer({ padding: 'x'.repeat(25000) })), env)).status,
        413,
      );
    },
  );
});

test('preserves HEAD and 416, rejects upstream error pages while allowing real JSON files', async () => {
  let target;
  await withFetch(
    apiMock((body) => {
      target = body.url.url;
    }),
    () => create(),
  );
  await withFetch(
    async () =>
      new Response(null, {
        headers: { 'Content-Length': '1234', 'Content-Type': 'application/x-tar' },
      }),
    async () => {
      const result = await worker.fetch(new Request(target, { method: 'HEAD' }), env);
      assert.equal(result.status, 200);
      assert.equal(result.body, null);
      assert.equal(result.headers.get('Content-Length'), '1234');
    },
  );
  await withFetch(
    async () => new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */1234' } }),
    async () => {
      const result = await worker.fetch(new Request(target), env);
      assert.equal(result.status, 416);
      assert.equal(result.headers.get('Content-Range'), 'bytes */1234');
    },
  );
  await withFetch(
    async () => Response.json({ error: 'expired', private: 'upstream-secret' }),
    async () => {
      const result = await worker.fetch(new Request(target), env);
      assert.equal(result.status, 502);
      assert.ok(!(await result.text()).includes('upstream-secret'));
    },
  );
  await withFetch(
    apiMock((body) => {
      target = body.url.url;
    }),
    () => create({ name: 'data.json' }),
  );
  await withFetch(
    async () => Response.json({ hello: 'world' }),
    async () => {
      assert.deepEqual(await (await worker.fetch(new Request(target), env)).json(), {
        hello: 'world',
      });
    },
  );
});

test('isolates simultaneous files and returns only safe task fields', async () => {
  const urls = [];
  await withFetch(
    apiMock((body) => urls.push(body.url.url)),
    async () => {
      await create();
      await create({ name: 'different.tar', url: source + '&second=1' });
    },
  );
  assert.notEqual(urls[0], urls[1]);
  await withFetch(
    async () =>
      Response.json({
        id: 'task-1',
        phase: 'PHASE_TYPE_COMPLETE',
        progress: 100,
        params: { url: 'source-secret' },
        file_size: '1234',
      }),
    async () => {
      const result = await worker.fetch(
        new Request(origin + '/api/tasks/task-1', {
          headers: { Authorization: 'Bearer admin-test' },
        }),
        env,
      );
      const body = await result.json();
      assert.equal(body.task.progress, 100);
      assert.ok(!JSON.stringify(body).includes('source-secret'));
    },
  );
});

test('PikPak authorization errors are actionable and do not expose response credentials', async () => {
  await withFetch(
    async () =>
      Response.json(
        { error: 'unauthenticated', error_description: 'secret token here' },
        { status: 401 },
      ),
    async () => {
      const result = await worker.fetch(post(transfer()), env);
      assert.equal(result.status, 502);
      const body = await result.text();
      assert.ok(body.includes('授权'));
      assert.ok(!body.includes('secret token here'));
    },
  );
});

test('does not forward PikPak credentials to an API redirect target', async () => {
  let calls = 0;
  await withFetch(
    async (url, options) => {
      calls++;
      assert.equal(options.redirect, 'manual');
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://untrusted.example/' },
      });
    },
    async () => {
      assert.equal((await worker.fetch(post(transfer()), env)).status, 502);
    },
  );
  assert.equal(calls, 1);
});

test('folder listing enforces authentication, parent scope, pagination and safe fields', async () => {
  await withFetch(
    () => {
      throw Error('Must not fetch');
    },
    async () => {
      assert.equal((await worker.fetch(new Request(origin + '/api/folders'), env)).status, 401);
      assert.equal(
        (
          await worker.fetch(
            new Request(origin + '/api/folders?parentId=../bad', {
              headers: { Authorization: 'Bearer admin-test' },
            }),
            env,
          )
        ).status,
        400,
      );
    },
  );
  let count = 0;
  await withFetch(
    async (url) => {
      count++;
      if (url.endsWith('/drive/v1/files/parent'))
        return Response.json({ id: 'parent', kind: 'drive#folder', trashed: false });
      const query = new URL(url).searchParams;
      assert.equal(query.get('parent_id'), 'parent');
      assert.equal(query.get('page_token'), 'page/+2');
      assert.deepEqual(JSON.parse(query.get('filters')).kind, { eq: 'drive#folder' });
      return Response.json({
        files: [
          { id: 'child', name: '课程', kind: 'drive#folder', params: { secret: 'hidden' } },
          { id: 'file', name: 'not-a-folder', kind: 'drive#file' },
          { id: 'trash', name: 'trashed-folder', kind: 'drive#folder', trashed: true },
        ],
        next_page_token: 'page3',
      });
    },
    async () => {
      const r = await worker.fetch(
        new Request(origin + '/api/folders?parentId=parent&pageToken=page%2F%2B2', {
          headers: { Authorization: 'Bearer admin-test' },
        }),
        env,
      );
      assert.equal(r.status, 200);
      assert.deepEqual(await r.json(), {
        folders: [{ id: 'child', name: '课程' }],
        nextPageToken: 'page3',
      });
    },
  );
  assert.equal(count, 2);
});

test('explicit root overrides server default and chosen folders are validated before creating tasks', async () => {
  await withFetch(
    apiMock((body) => assert.equal(body.parent_id, '')),
    async () => {
      assert.equal(
        (
          await worker.fetch(post(transfer({ parentId: '' })), {
            ...env,
            PIKPAK_PARENT_ID: 'server-default',
          })
        ).status,
        201,
      );
    },
  );
  let checked = false,
    created = false;
  await withFetch(
    async (url, options) => {
      if (url.endsWith('/drive/v1/files/courses')) {
        checked = true;
        return Response.json({ kind: 'drive#folder', trashed: false });
      }
      assert.ok(checked);
      const body = JSON.parse(options.body);
      assert.equal(body.parent_id, 'courses');
      // Reproduce PikPak's actual destination precedence, not just the presence of parent_id.
      const actualDestination = body.folder_type === 'DOWNLOAD' ? 'my-pack' : body.parent_id;
      assert.equal(actualDestination, 'courses');
      created = true;
      return Response.json({ task: { id: 'target-task' } });
    },
    async () => {
      assert.equal((await worker.fetch(post(transfer({ parentId: 'courses' })), env)).status, 201);
    },
  );
  assert.ok(created);
});

test('deleted or invalid destinations fail without silently saving elsewhere', async () => {
  for (const metadata of [{ kind: 'drive#file' }, { kind: 'drive#folder', trashed: true }]) {
    let count = 0;
    await withFetch(
      async () => {
        count++;
        return Response.json(metadata);
      },
      async () => {
        assert.equal(
          (await worker.fetch(post(transfer({ parentId: 'unavailable' })), env)).status,
          400,
        );
      },
    );
    assert.equal(count, 1);
  }
  await withFetch(
    async () => Response.json({ error: 'not_found' }, { status: 404 }),
    async () => {
      assert.equal((await worker.fetch(post(transfer({ parentId: 'deleted' })), env)).status, 404);
    },
  );
  await withFetch(
    async () => Response.json({ error: 'file_in_recycle_bin', error_code: 9 }, { status: 400 }),
    async () => {
      assert.equal((await worker.fetch(post(transfer({ parentId: 'recycled' })), env)).status, 404);
    },
  );
});

test('suffix override reaches PikPak and relay headers without changing the downloaded bytes', async () => {
  let target;
  await withFetch(
    apiMock((body) => {
      assert.equal(body.name, '伪装的压缩包.7z');
      target = body.url.url;
      assert.ok(new URL(target).pathname.endsWith(encodeURIComponent('伪装的压缩包.7z')));
    }),
    () => create({ name: '伪装的压缩包.txt', extension: '7z' }),
  );
  const originalBytes = new Uint8Array([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0, 4]);
  await withFetch(
    async (url, options) => {
      assert.equal(String(url), source);
      assert.equal(options.headers.get('Range'), 'bytes=0-7');
      return new Response(originalBytes, {
        status: 206,
        headers: { 'Content-Type': 'text/plain', 'Content-Range': 'bytes 0-7/100' },
      });
    },
    async () => {
      const response = await worker.fetch(
        new Request(target, { headers: { Range: 'bytes=0-7' } }),
        env,
      );
      assert.equal(response.status, 206);
      assert.equal(response.headers.get('Content-Type'), 'application/x-7z-compressed');
      assert.ok(
        response.headers.get('Content-Disposition').includes(encodeURIComponent('伪装的压缩包.7z')),
      );
      assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [...originalBytes]);
    },
  );
});

test('empty extension leaves the original name unchanged and invalid overrides are rejected', async () => {
  await withFetch(
    apiMock((body) => assert.equal(body.name, '课程.TAR')),
    () => create({ name: '课程.TAR', extension: '' }),
  );
  await withFetch(
    () => {
      throw Error('Invalid extension must not create a task');
    },
    async () => {
      for (const extension of ['../7z', '..zip', 'bad ext', null]) {
        assert.equal((await worker.fetch(post(transfer({ extension })), env)).status, 400);
      }
      assert.equal(
        (await worker.fetch(post(transfer({ name: 'a'.repeat(255), extension: 'zip' })), env))
          .status,
        400,
      );
    },
  );
});
