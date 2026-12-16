import { HttpError, json, readJson } from './http.js';
import { seal, unseal, encryptionKey } from './links.js';
import { validateTransfer, relay } from './relay.js';
import { pikpak, ensureFolder, taskView, folders } from './pikpak.js';
import pkg from '../package.json' with { type: 'json' };
const VERSION = pkg.version;
async function createTransfer(request, env, url) {
  const data = validateTransfer(await readJson(request));
  const parentId = data.parentId ?? env.PIKPAK_PARENT_ID ?? '';
  if (typeof parentId !== 'string' || !/^[A-Za-z0-9_-]{0,100}$/.test(parentId))
    throw new HttpError(503, '默认保存位置配置无效');
  await ensureFolder(env, parentId);
  const token = await seal(data, env);
  const relayUrl = `${url.origin}/r/${token}/${encodeURIComponent(data.name)}`;
  if (relayUrl.length > 16000) throw new HttpError(400, '中转地址过长');
  const created = await pikpak(env, '/drive/v1/files', {
    method: 'POST',
    body: JSON.stringify({
      kind: 'drive#file',
      name: data.name,
      parent_id: parentId,
      // DOWNLOAD selects My Pack and overrides parent_id on PikPak.
      // parent_id is explicit here, including '' for the drive root.
      upload_type: 'UPLOAD_TYPE_URL',
      url: { url: relayUrl },
      folder_type: '',
    }),
  });
  if (!created.task?.id) throw new HttpError(502, 'PikPak 未返回任务编号，请检查网盘后再尝试');
  return json({ task: taskView(created.task), expiresAt: data.exp }, 201);
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (url.pathname === '/health' && request.method === 'GET')
        return json({ service: 'Baidu2PikPak', version: VERSION });
      if (url.pathname.startsWith('/api/')) {
        if (!env.ADMIN_KEY || request.headers.get('Authorization') !== `Bearer ${env.ADMIN_KEY}`)
          throw new HttpError(401, '连接密钥不正确');
        if (url.pathname === '/api/check' && request.method === 'GET') {
          await encryptionKey(env);
          await pikpak(env, '/drive/v1/files?limit=1');
          return json({ ok: true, version: VERSION });
        }
        if (url.pathname === '/api/folders' && request.method === 'GET') {
          return json(await folders(env, url));
        }
        if (url.pathname === '/api/transfers' && request.method === 'POST')
          return await createTransfer(request, env, url);
        const taskId = url.pathname.match(/^\/api\/tasks\/([A-Za-z0-9_-]{1,100})$/)?.[1];
        if (taskId && request.method === 'GET')
          return json({ task: taskView(await pikpak(env, `/drive/v1/tasks/${taskId}`)) });
        throw new HttpError(404, 'Not found');
      }
      const match = url.pathname.match(/^\/r\/([A-Za-z0-9_-]+)\/([^/]+)$/);
      if (match) {
        const data = await unseal(match[1], env);
        if (decodeURIComponent(match[2]) !== data.name) throw new HttpError(404, 'Not found');
        return await relay(request, data);
      }
      throw new HttpError(404, 'Not found');
    } catch (error) {
      return json(
        { error: error instanceof HttpError ? error.message : '服务暂时无法处理请求' },
        error instanceof HttpError ? error.status : 500,
      );
    }
  },
};
