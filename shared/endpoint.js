export function workerOrigin(address) {
  let url;
  try {
    url = new URL(address);
  } catch {}
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw Error('请填写完整的 HTTPS Worker 地址，不含路径或参数');
  }
  return url.origin;
}
