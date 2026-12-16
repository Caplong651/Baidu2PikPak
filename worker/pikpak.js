import { HttpError } from './http.js';
const API = 'https://api-drive.mypikpak.com';
async function pikpak(env, path, options = {}) {
  if (!env.PIKPAK_TOKEN) throw new HttpError(503, '服务端尚未配置 PikPak 令牌');
  let response;
  try {
    response = await fetch(API + path, {
      ...options,
      headers: { Authorization: `Bearer ${env.PIKPAK_TOKEN}`, 'Content-Type': 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new HttpError(
      502,
      options.method === 'POST'
        ? '连接 PikPak 超时或失败；提交结果可能未知，请先检查任务列表，避免重复提交'
        : '连接 PikPak 超时或失败，请稍后重试',
    );
  }
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    throw new HttpError(502, 'PikPak 接口返回了跳转，已停止请求');
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new HttpError(502, 'PikPak 返回了无法识别的响应');
  }
  if (!response.ok || data.error) {
    const code =
      typeof data.error === 'string' && /^[A-Za-z0-9_.-]{1,100}$/.test(data.error)
        ? data.error
        : '';
    if ([401, 403].includes(response.status))
      throw new HttpError(502, `PikPak 授权失效或权限不足${code ? `（${code}）` : ''}`);
    if (response.status === 404 || ['file_not_found', 'file_in_recycle_bin'].includes(data.error))
      throw new HttpError(404, 'PikPak 中的文件或文件夹已不存在或已被删除，请重新选择');
    if (response.status === 429) throw new HttpError(429, 'PikPak 请求过于频繁，请稍后重试');
    throw new HttpError(
      502,
      `PikPak 拒绝请求（HTTP ${response.status}${code ? `，${code}` : ''}）`,
    );
  }
  return data;
}
async function ensureFolder(env, id) {
  if (!id) return;
  const folder = await pikpak(env, `/drive/v1/files/${id}`);
  if (folder.kind !== 'drive#folder' || folder.trashed)
    throw new HttpError(400, '保存位置不是可用的文件夹，请重新选择');
}
function taskView(task) {
  return {
    id: task.id,
    name: task.name || task.file_name || '',
    phase: task.phase || '',
    progress:
      task.progress !== undefined && Number.isFinite(Number(task.progress))
        ? Number(task.progress)
        : null,
    fileId: task.file_id || '',
    size: task.file_size || '',
  };
}
async function folders(env, url) {
  const parentId = url.searchParams.get('parentId') || '';
  const pageToken = url.searchParams.get('pageToken') || '';
  if (
    !/^[A-Za-z0-9_-]{0,100}$/.test(parentId) ||
    pageToken.length > 2048 ||
    /[\x00-\x1f]/.test(pageToken)
  ) {
    throw new HttpError(400, '文件夹请求参数无效');
  }
  await ensureFolder(env, parentId);
  const query = new URLSearchParams({
    parent_id: parentId,
    limit: '100',
    filters: JSON.stringify({
      kind: { eq: 'drive#folder' },
      trashed: { eq: false },
      phase: { eq: 'PHASE_TYPE_COMPLETE' },
    }),
  });
  if (pageToken) query.set('page_token', pageToken);
  const listing = await pikpak(env, `/drive/v1/files?${query}`);
  const folders = (listing.files || [])
    .filter(
      (file) =>
        file.kind === 'drive#folder' &&
        !file.trashed &&
        typeof file.id === 'string' &&
        /^[A-Za-z0-9_-]{1,100}$/.test(file.id) &&
        typeof file.name === 'string',
    )
    .map((file) => ({ id: file.id, name: file.name }));
  return { folders, nextPageToken: listing.next_page_token || '' };
}

export { pikpak, ensureFolder, taskView, folders };
