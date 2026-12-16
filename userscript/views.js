import { escape as esc, icon } from './ui.js';
import { worker, settings } from './client.js';
import { workerOrigin } from '../shared/endpoint.js';
import { normalizeExtension, previewNames } from '../shared/filenames.js';

export function destination(trail) {
  return ['PikPak', ...trail.map((item) => item.name)].join(' / ');
}

export function configure(ui) {
  const current = settings();
  return ui.prompt({
    title: '连接设置',
    confirm: '测试连接并保存',
    html: `<p>请使用自己部署的中转服务。</p>
      <label class="field">Worker 地址<input id="endpoint" type="url" required autofocus placeholder="https://baidu2pikpak.example.workers.dev"></label>
      <label class="field">连接密钥<input id="secret" type="password" required autocomplete="off" placeholder="ADMIN_KEY"></label>
      <label class="field">百度 AppKey<input id="app" required pattern="[a-zA-Z0-9_\\-]+" placeholder="网盘开放平台应用的 AppKey"></label>
      <label class="check"><input type="checkbox" id="ask">每次转存前选择保存位置</label>
      <label class="check"><input type="checkbox" id="cookie">兼容模式 · 向 Worker 发送百度登录 Cookie</label>
      <p class="hint">默认关闭。仅在普通转存失败且信任该服务时启用。</p>`,
    setup({ find }) {
      find('#endpoint').value = current.workerUrl;
      find('#secret').value = current.apiKey;
      find('#app').value = current.appKey;
      find('#ask').checked = current.askFolder;
      find('#cookie').checked = current.withCookie;
    },
    async submit(find) {
      const next = {
        workerUrl: workerOrigin(find('#endpoint').value.trim()),
        apiKey: find('#secret').value.trim(),
        appKey: find('#app').value.trim(),
        askFolder: find('#ask').checked,
        withCookie: find('#cookie').checked,
        trail: current.trail,
      };
      if (next.workerUrl !== current.workerUrl || next.apiKey !== current.apiKey) next.trail = [];
      const result = await worker(next, '/api/check');
      if (!result?.ok) throw Error('连接测试失败，请检查 Worker 版本。');
      if (next.appKey !== current.appKey) GM_deleteValue('authorization');
      GM_setValue('settings', next);
      return next;
    },
  });
}

export async function chooseFolder(ui, config) {
  let trail = config.trail,
    remember = !config.askFolder,
    cursor = '';
  const folders = new Map();
  for (;;) {
    ui.loading('读取保存位置', destination(trail));
    const query = new URLSearchParams({ parentId: trail.at(-1)?.id ?? '', pageToken: cursor });
    let page;
    try {
      page = await worker(config, '/api/folders?' + query);
      for (const { id, name } of page.folders) folders.set(id, { id, name });
    } catch (e) {
      if (
        !(await ui.prompt({
          title: '读取文件夹失败',
          html: `<p>${esc(e.message)}</p>`,
          confirm: trail.length ? '返回根目录' : '重试',
        }))
      )
        return null;
      trail = [];
      cursor = '';
      folders.clear();
      continue;
    }
    const available = [...folders.values()];
    const crumbs = ['PikPak', ...trail.map((f) => f.name)]
      .map((name, i) => `<button type="button" data-level="${i}">${esc(name)}</button>`)
      .join(icon('next'));
    const rows = available.map(
      (folder, i) =>
        `<button class="row" type="button" data-item="${i}">${icon('folder')}<div>${esc(folder.name)}</div>${icon('next')}</button>`,
    );
    const more = page.nextPageToken && page.nextPageToken !== cursor;
    const action = await ui.prompt({
      title: '选择保存位置',
      confirm: '保存到这里',
      html: `<div class="crumbs">${crumbs}</div>
        <div class="list">${rows.join('') || '<p>没有子文件夹，可以直接保存到这里。</p>'}
        ${more ? '<button class="more" type="button">加载更多</button>' : ''}</div>
        <label class="check"><input id="remember" type="checkbox">记住此位置，下次跳过选择</label>`,
      setup({ find, done }) {
        const checkbox = find('#remember');
        checkbox.checked = remember;
        checkbox.onchange = () => {
          remember = checkbox.checked;
        };
        find('form').onclick = (event) => {
          const button = event.target.closest('button');
          if (!button) return;
          if (button.hasAttribute('data-level'))
            done({ trail: trail.slice(0, Number(button.dataset.level)) });
          if (button.hasAttribute('data-item'))
            done({ trail: [...trail, available[button.dataset.item]] });
          if (button.matches('.more')) done({ more: true });
        };
      },
    });
    if (!action) return null;
    if (action === true) {
      const next = { ...config, trail, askFolder: !remember };
      GM_setValue('settings', next);
      return next;
    }
    if (action.more) {
      cursor = page.nextPageToken;
      continue;
    }
    cursor = '';
    trail = action.trail;
    folders.clear();
  }
}

function sizeLabel(bytes) {
  if (!bytes) return '';
  const power = Math.min(4, Math.floor(Math.log2(bytes) / 10));
  return (
    (bytes / 1024 ** power).toFixed(power ? 1 : 0) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][power]
  );
}

export function options(ui, files, trail) {
  const names = files.map((file) => file.name);
  return ui.prompt({
    title: '确认转存',
    confirm: '开始转存 ' + icon('arrow'),
    html: `<div class="path">${icon('folder')}${esc(destination(trail))}</div>
      <label class="field">修改后缀<span>可选 · 仅本次生效</span>
        <input id="suffix" maxlength="40" autocomplete="off" placeholder="留空保持原名，例如 7z 或 .zip">
      </label>
      <small>替换最后一段后缀，只改保存名称，文件内容不变。</small>
      <div class="line"><b>文件预览</b><small>${names.length} 个文件</small></div>
      <div id="preview" class="list"></div>`,
    setup({ find, error, ok }) {
      const field = find('#suffix');
      field.oninput = () => {
        try {
          const planned = previewNames(names, field.value);
          find('#preview').innerHTML = planned
            .map(
              ({ name, originalName }, i) =>
                `<div class="row">${icon('file')}<div>${esc(name)}${name === originalName ? '' : `<small>原名 ${esc(originalName)}</small>`}</div><small>${sizeLabel(files[i].size)}</small></div>`,
            )
            .join('');
          error('');
          ok.disabled = false;
        } catch (e) {
          find('#preview').textContent = '';
          error(e.message);
          ok.disabled = true;
        }
      };
      field.oninput();
    },
    submit: (find) => ({ extension: normalizeExtension(find('#suffix').value) }),
  });
}
