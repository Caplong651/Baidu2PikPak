import { workerOrigin } from '../shared/endpoint.js';

export function settings() {
  return {
    workerUrl: '',
    apiKey: '',
    appKey: '',
    askFolder: true,
    withCookie: false,
    trail: [],
    ...__DEFAULTS__,
    ...GM_getValue('settings', {}),
  };
}

export function request(url, options = {}) {
  const origin = new URL(url).origin;
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      timeout: 30000,
      anonymous: true,
      redirect: 'error',
      url,
      ...options,
      onerror: () => reject(Error('连接失败，请检查网络和脚本的域名权限')),
      ontimeout: () => reject(Error('请求超时，请先查看 PikPak 任务，避免重复提交')),
      onload(response) {
        try {
          if (response.finalUrl && new URL(response.finalUrl).origin !== origin) throw Error();
          const data = JSON.parse(response.responseText);
          if (response.status < 200 || response.status >= 300) {
            reject(
              Error(
                typeof data?.error === 'string'
                  ? data.error
                  : `请求失败（HTTP ${response.status}）`,
              ),
            );
            return;
          }
          resolve(data);
        } catch {
          reject(Error('响应异常，请检查服务地址和授权状态'));
        }
      },
    });
  });
}

export function worker(config, path, body) {
  if (!config.apiKey) throw Error('请填写连接密钥');
  const url = workerOrigin(config.workerUrl) + path;
  return request(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + config.apiKey, 'Content-Type': 'application/json' },
    data: body ? JSON.stringify(body) : undefined,
  });
}
