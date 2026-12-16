import logo from '../assets/icon.svg';
import styles from './ui.css';

const shapes = {
  folder: 'M3 7V5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 2h18',
  history: 'M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6m3-4v5l3 2',
  settings:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  file: 'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h4',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  next: 'm9 6 6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  refresh: 'M4 11a8 8 0 1 1 1 6m-1-6V5m0 6h6',
};
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
}
export function escape(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
}

// Shadow DOM retargets composed events to the host. Stop the drive's file
// shortcuts in capture, but leave the browser's native edit action intact.
function isolatePaste(host, root) {
  function guard(event) {
    if (event.target !== host || !root.activeElement?.matches('input:not([type=checkbox])')) return;
    if (event.type === 'beforeinput' && event.inputType !== 'insertFromPaste') return;
    if (event.type === 'keydown' || event.type === 'keyup') {
      const shortcut =
        (event.ctrlKey || event.metaKey) && ['a', 'v'].includes(event.key.toLowerCase());
      if (!shortcut && !(event.shiftKey && event.key === 'Insert')) return;
    }
    event.stopImmediatePropagation();
  }
  for (const type of ['keydown', 'keyup', 'paste', 'beforeinput', 'contextmenu']) {
    window.addEventListener(type, guard, true);
  }
}

export function mount(actions) {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  isolatePaste(host, root);
  root.innerHTML = `<style>${styles}</style>
    <nav aria-label="Baidu2PikPak">
      <button class="save" data-action="save">${logo}存到 PikPak</button>
      ${[
        ['folder', '路径'],
        ['history', '记录'],
        ['settings', '设置'],
      ]
        .map(
          ([key, label]) =>
            `<button data-action="${key}" title="${label}" aria-label="${label}">${icon(key)}</button>`,
        )
        .join('')}
    </nav>
    <dialog aria-labelledby="heading"></dialog>`;
  for (const button of root.querySelectorAll('nav button')) {
    button.onclick = actions[button.dataset.action];
  }
  const attach = () => {
    if (!host.isConnected) document.body.append(host);
  };
  const observe = () => {
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true });
  };
  if (document.body) observe();
  else document.addEventListener('DOMContentLoaded', observe, { once: true });
  const dialog = root.querySelector('dialog');
  const find = (selector) => dialog.querySelector(selector);
  dialog.addEventListener('cancel', (event) => {
    if (dialog.hasAttribute('aria-busy')) event.preventDefault();
  });
  function frame(title, html, busy = false) {
    dialog.toggleAttribute('aria-busy', busy);
    dialog.innerHTML = `<header>${logo}<b>Baidu2PikPak</b>${busy ? '' : `<button aria-label="关闭" id="close">${icon('close')}</button>`}</header>
      <main><h2 id="heading">${escape(title)}</h2>${html}</main>`;
    if (!dialog.open) dialog.showModal();
  }
  function loading(title, detail = '') {
    frame(title, `<p role="status">${escape(detail)}</p><div class="loading"></div>`, true);
  }
  function prompt({ title, html = '', confirm = '确定', cancel = '取消', setup, submit }) {
    return new Promise((resolve) => {
      frame(
        title,
        `<form>${html}<p class="error" role="alert"></p><footer>
        ${cancel ? `<button type="button" id="cancel">${cancel}</button>` : ''}
        <button class="primary" type="submit">${confirm}</button>
      </footer></form>`,
      );
      const done = (value) => {
        dialog.oncancel = null;
        dialog.close();
        resolve(value);
      };
      dialog.oncancel = (event) => {
        if (!event.defaultPrevented) {
          event.preventDefault();
          done(null);
        }
      };
      find('#close').onclick = () => done(null);
      if (cancel) find('#cancel').onclick = () => done(null);
      const error = (message) => {
        find('.error').textContent = message;
      };
      const ok = find('.primary');
      find('form').onsubmit = async (event) => {
        event.preventDefault();
        if (ok.disabled) return;
        ok.disabled = true;
        dialog.setAttribute('aria-busy', 'true');
        for (const el of dialog.querySelectorAll('button,input')) el.disabled = true;
        try {
          const value = submit ? await submit(find) : true;
          done(value);
        } catch (e) {
          for (const el of dialog.querySelectorAll('button,input')) el.disabled = false;
          dialog.removeAttribute('aria-busy');
          error(e.message);
        }
      };
      setup?.({ find, done, error, ok });
      (find('[autofocus]') ?? find('#close')).focus();
    });
  }
  return { prompt, loading };
}
