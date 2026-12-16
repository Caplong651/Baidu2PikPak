import { mount, escape } from './ui.js';
import { settings } from './client.js';
import { selection, acceptAuthorization, links, loginCookie } from './baidu.js';
import { chooseFolder, configure, options } from './views.js';
import { history, submitFiles } from './tasks.js';

async function connected(ui) {
  const config = settings();
  return config.workerUrl && config.apiKey && config.appKey ? config : configure(ui);
}

async function transfer(ui) {
  const files = selection(unsafeWindow);
  let config = await connected(ui);
  if (!config) return;
  if (config.askFolder) config = await chooseFolder(ui, config);
  if (!config) return;
  const plan = await options(ui, files, config.trail);
  if (!plan) return;
  ui.loading('获取百度下载链接', '如有授权页面打开，请在新标签页确认。');
  const sources = await links(files, config.appKey);
  const cookie = config.withCookie ? await loginCookie() : '';
  const results = await submitFiles(config, files, sources, plan.extension, cookie, (index, name) =>
    ui.loading(`正在提交 ${index} / ${files.length}`, name),
  );
  await history(ui, config, results);
}

function start() {
  if (location.hostname === 'openapi.baidu.com') {
    if (acceptAuthorization(new URL(location.href))) window.close();
    return;
  }
  let busy = false;
  const run = (action) => async () => {
    if (busy) return;
    busy = true;
    try {
      await action(ui);
    } catch (e) {
      await ui.prompt({
        title: '暂时无法继续',
        html: `<p>${escape(e.message)}</p>`,
        cancel: '',
        confirm: '知道了',
      });
    } finally {
      busy = false;
    }
  };
  const actions = {
    save: run(transfer),
    folder: run(async (ui) => {
      const config = await connected(ui);
      if (config) await chooseFolder(ui, config);
    }),
    settings: run(configure),
    history: run((ui) => history(ui, settings())),
  };
  const ui = mount(actions);
  GM_registerMenuCommand('Baidu2PikPak 设置', actions.settings);
  GM_registerMenuCommand('Baidu2PikPak 转存记录', actions.history);
}

start();
