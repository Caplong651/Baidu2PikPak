import { worker } from './client.js';
import { destination } from './views.js';
import { escape as esc, icon } from './ui.js';
import { previewNames } from '../shared/filenames.js';

export function recent() {
  return GM_getValue('history', []).slice(0, 30);
}

function remember(task) {
  const { id, name, originalName, phase, progress, folder } = task;
  const previous = GM_getValue('history', []).filter((item) => item.id !== id);
  GM_setValue(
    'history',
    [{ id, name, originalName, phase, progress, folder }, ...previous].slice(0, 200),
  );
}

export async function submitFiles(config, files, links, extension, cookie, onProgress) {
  const results = [];
  const planned = previewNames(
    files.map((file) => file.name),
    extension,
  );
  for (const [i, { name, originalName }] of planned.entries()) {
    const folder = destination(config.trail);
    onProgress(i + 1, name);
    const url = links.get(files[i].id);
    try {
      if (!url) throw Error('百度未返回下载链接');
      const { task } = await worker(config, '/api/transfers', {
        url,
        name: originalName,
        extension,
        parentId: config.trail.at(-1)?.id ?? '',
        ...(cookie ? { cookie } : {}),
      });
      if (!task?.id) throw Error('未收到任务编号，请先检查 PikPak。');
      const saved = {
        id: task.id,
        phase: task.phase,
        progress: task.progress,
        name,
        originalName,
        folder,
      };
      remember(saved);
      results.push(saved);
    } catch (error) {
      results.push({ name, originalName, folder, error: error.message });
    }
  }
  return results;
}

function status(task) {
  if (task.error) return task.error;
  switch (task.phase) {
    case 'PHASE_TYPE_COMPLETE':
      return '已保存';
    case 'PHASE_TYPE_ERROR':
      return '下载失败';
    case 'PHASE_TYPE_RUNNING':
      return task.progress == null ? '保存中' : `保存中 ${task.progress}%`;
    default:
      return '已提交';
  }
}

export async function history(ui, config, tasks = recent()) {
  for (;;) {
    const count = tasks.filter((t) => t.id).length;
    const rows = tasks.map(
      (task) => `<div class="row">${icon('file')}<div>${esc(task.name)}
      ${task.originalName && task.originalName !== task.name ? `<small>原名 ${esc(task.originalName)}</small>` : ''}
      <small>${esc(task.folder)}</small></div>
      <span class="${task.error || task.phase === 'PHASE_TYPE_ERROR' ? 'failed' : ''}">${esc(status(task))}</span></div>`,
    );
    const refresh = await ui.prompt({
      title: '转存记录',
      confirm: count ? icon('refresh') + ' 刷新进度' : '知道了',
      cancel: count ? '关闭' : '',
      html: tasks.length
        ? `<p>已提交 ${count} / ${tasks.length} 项。已提交的任务会在云端继续。</p>
        <div class="list">${rows.join('')}</div><p class="hint">显示「已保存」才代表下载完成。超时后请先检查 PikPak，避免重复提交。</p>`
        : '<p>暂无记录。在百度网盘勾选文件后，点击「存到 PikPak」。</p>',
    });
    if (!refresh || !count) return;
    ui.loading('刷新进度');
    for (const item of [...tasks].reverse()) {
      if (!item.id) continue;
      try {
        const { task } = await worker(config, '/api/tasks/' + encodeURIComponent(item.id));
        item.phase = task.phase;
        item.progress = task.progress;
        delete item.error;
        remember(item);
      } catch (e) {
        item.error = e.message;
      }
    }
  }
}
