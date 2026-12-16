import { HttpError } from './http.js';
import { normalizeExtension, replaceExtension } from '../shared/filenames.js';
function allowedUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(400, '百度下载地址无效');
  }
  const host = url.hostname;
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (url.port && url.port !== '443') ||
    !(
      host === 'd.pcs.baidu.com' ||
      host.endsWith('.baidupcs.com') ||
      host.endsWith('.pcs.baidu.com')
    )
  ) {
    throw new HttpError(400, '只接受百度网盘 HTTPS 文件下载地址');
  }
  return url;
}
function validateTransfer(body) {
  if (!body || typeof body !== 'object') throw new HttpError(400, '请求参数无效');
  if (
    typeof body.name !== 'string' ||
    !body.name.trim() ||
    ['.', '..'].includes(body.name) ||
    body.name.length > 255 ||
    /[\x00-\x1f\x7f/\\]/.test(body.name)
  ) {
    throw new HttpError(400, '文件名无效');
  }
  let extension, name;
  try {
    extension = normalizeExtension(body.extension);
    name = replaceExtension(body.name, extension);
  } catch (error) {
    throw new HttpError(400, error.message);
  }
  if (typeof body.url !== 'string' || body.url.length > 9000)
    throw new HttpError(400, '下载地址过长或无效');
  allowedUrl(body.url);
  const ua = body.userAgent || 'pan.baidu.com';
  if (typeof ua !== 'string' || ua.length > 512 || /[\r\n]/.test(ua))
    throw new HttpError(400, '下载客户端信息无效');
  const cookie = body.cookie || '';
  if (
    typeof cookie !== 'string' ||
    (cookie && !/^BDUSS=[A-Za-z0-9_~%+\/=.-]{1,2048}$/.test(cookie))
  )
    throw new HttpError(400, '百度登录信息格式无效');
  const parentId = body.parentId === undefined ? null : body.parentId;
  if (
    parentId !== null &&
    (typeof parentId !== 'string' || !/^[A-Za-z0-9_-]{0,100}$/.test(parentId))
  )
    throw new HttpError(400, '目标文件夹无效');
  const ttl = body.ttlSeconds ?? 7200;
  if (!Number.isInteger(ttl) || ttl < 300 || ttl > 21600)
    throw new HttpError(400, '中转有效期需在 5 分钟至 6 小时之间');
  return {
    v: 1,
    url: body.url,
    name,
    originalName: body.name,
    extension,
    ua,
    cookie,
    exp: Date.now() + ttl * 1000,
    parentId,
  };
}
async function relay(request, data) {
  if (!['GET', 'HEAD'].includes(request.method)) throw new HttpError(405, 'Method not allowed');
  const headers = new Headers({
    'User-Agent': data.ua || 'pan.baidu.com',
    'Accept-Encoding': 'identity',
  });
  if (data.cookie) headers.set('Cookie', data.cookie);
  for (const name of ['Range', 'If-Range'])
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  let target = allowedUrl(data.url);
  for (let i = 0; i < 8; i++) {
    allowedUrl(target.href);
    let upstream;
    try {
      upstream = await fetch(target, {
        method: request.method,
        headers,
        redirect: 'manual',
        cache: 'no-store',
      });
    } catch {
      throw new HttpError(502, '百度下载请求失败');
    }
    if ([301, 302, 303, 307, 308].includes(upstream.status)) {
      const location = upstream.headers.get('Location');
      await upstream.body?.cancel();
      if (!location) throw new HttpError(502, '百度下载跳转地址缺失');
      target = new URL(location, target);
      continue;
    }
    if (!upstream.ok && upstream.status !== 416) {
      await upstream.body?.cancel();
      throw new HttpError(
        upstream.status === 403 ? 403 : 502,
        `百度下载失败（HTTP ${upstream.status}），下载地址可能已经过期`,
      );
    }
    const responseType = upstream.headers.get('Content-Type') || '';
    const originalName = data.originalName || data.name;
    const unexpectedPage = /text\/html/i.test(responseType) && !/\.html?$/i.test(originalName);
    const unexpectedJson =
      /application\/json/i.test(responseType) && !/\.(?:json|jsonl)$/i.test(originalName);
    if (upstream.ok && (unexpectedPage || unexpectedJson)) {
      await upstream.body?.cancel();
      throw new HttpError(502, '百度返回错误页面，未作为文件转发');
    }
    const output = new Headers({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    for (const name of [
      'Content-Type',
      'Content-Length',
      'Content-Range',
      'Accept-Ranges',
      'ETag',
      'Last-Modified',
    ]) {
      if (upstream.headers.has(name)) output.set(name, upstream.headers.get(name));
    }
    if (upstream.ok && data.extension) {
      const archiveTypes = {
        '7z': 'application/x-7z-compressed',
        zip: 'application/zip',
        rar: 'application/vnd.rar',
        tar: 'application/x-tar',
        gz: 'application/gzip',
        tgz: 'application/gzip',
        bz2: 'application/x-bzip2',
        xz: 'application/x-xz',
        zst: 'application/zstd',
      };
      const suffix = data.extension.split('.').pop().toLowerCase();
      output.set('Content-Type', archiveTypes[suffix] || 'application/octet-stream');
    }
    if (upstream.ok)
      output.set(
        'Content-Disposition',
        "attachment; filename*=UTF-8''" + encodeURIComponent(data.name),
      );
    return new Response(request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      headers: output,
    });
  }
  throw new HttpError(502, '百度下载跳转次数过多');
}
export { validateTransfer, relay };
