import { request } from './client.js';

const loginOrigin = 'https://openapi.baidu.com';
const userAgent = 'pan.baidu.com';

export function selection(page) {
  if (/^\/(share|s)\//.test(page.location.pathname))
    throw Error('请先保存到自己的百度网盘，再从「我的文件」转存。');
  const host = page.document.querySelector('.wp-s-core-pan');
  const model = host?.__vueParentComponent?.proxy ?? host?.__vue__;
  let rows = model?.selectedList?.value ?? model?.selectedList;
  if (!Array.isArray(rows)) {
    try {
      const context = page.require('system-core:context/context.js');
      rows = context.instanceForSystem.list.getSelected();
    } catch {
      throw Error('未能读取文件列表，请刷新百度网盘后重试。');
    }
  }
  if (!rows?.length) throw Error('先在百度网盘勾选一个或多个文件。');
  return Array.from(rows, (row) => {
    if (Number(row.isdir)) throw Error('请打开文件夹，再勾选里面的文件。');
    const id = String(row.fs_id);
    const name = row.server_filename || row.filename;
    if (!/^\d+$/.test(id) || !name) throw Error('文件信息不完整，请刷新页面后重试。');
    return { id, name, size: Number(row.size) || 0 };
  });
}

// Only consume a callback opened by this script, for the pending authorization.
export function acceptAuthorization(url) {
  if (url.origin !== loginOrigin || url.pathname !== '/oauth/2.0/login_success') return false;
  const params = new URLSearchParams(url.hash.slice(1));
  const pending = GM_getValue('pending');
  const state = params.get('state') || url.searchParams.get('state');
  const token = params.get('access_token');
  if (!pending || pending.until < Date.now() || !state || state !== pending.state || !token)
    return false;
  GM_setValue('authorization', { token, appKey: pending.appKey, state });
  GM_deleteValue('pending');
  return true;
}

async function authorize(appKey) {
  const state = crypto.randomUUID();
  const until = Date.now() + 120000;
  const params = new URLSearchParams({
    response_type: 'token',
    client_id: appKey,
    scope: 'basic,netdisk',
    redirect_uri: 'oob',
    state,
  });
  GM_setValue('pending', { state, until, appKey });
  GM_openInTab(loginOrigin + '/oauth/2.0/authorize?' + params, { active: true, setParent: true });
  while (Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    const auth = GM_getValue('authorization');
    if (auth?.state === state) return auth.token;
    if (GM_getValue('pending')?.state !== state) break;
  }
  if (GM_getValue('pending')?.state === state) GM_deleteValue('pending');
  throw Error('百度授权未完成，请核对 AppKey 和应用权限后重试。');
}

export async function links(files, appKey, login = authorize) {
  const auth = GM_getValue('authorization');
  let token = (auth?.appKey === appKey && auth.token) || (await login(appKey));
  const result = new Map();
  for (let start = 0; start < files.length; start += 50) {
    const ids = files.slice(start, start + 50).map((file) => file.id);
    const query = new URLSearchParams({
      method: 'filemetas',
      dlink: '1',
      fsids: '[' + ids.join(',') + ']',
    });
    const load = () => {
      query.set('access_token', token);
      return request('https://pan.baidu.com/rest/2.0/xpan/multimedia?' + query, {
        headers: { 'User-Agent': userAgent },
      });
    };
    let data = await load();
    if ([112, 9019, -6].includes(Number(data.errno))) {
      token = await login(appKey);
      data = await load();
    }
    if (Number(data.errno) !== 0 || !Array.isArray(data.list))
      throw Error(`百度未返回下载链接（${data.errno ?? '响应异常'}），请检查应用权限。`);
    for (const item of data.list) {
      if (!item.dlink || Number(item.isdir)) continue;
      const url = new URL(item.dlink);
      url.searchParams.set('access_token', token);
      result.set(String(item.fs_id), url.href);
    }
  }
  return result;
}

export function loginCookie() {
  return new Promise((resolve, reject) => {
    GM_cookie('list', { name: 'BDUSS' }, (cookies, error) => {
      const value = cookies?.[0]?.value;
      if (error || !value) reject(Error('无法读取百度登录信息，请检查脚本权限或关闭兼容模式。'));
      else resolve('BDUSS=' + value);
    });
  });
}
