// ==UserScript==
// @name           Baidu2PikPak
// @namespace      https://github.com/Caplong651/Baidu2PikPak
// @author         Caplong651
// @version        1.0.2
// @description    选中百度网盘文件，直接转存到你的 PikPak 文件夹。
// @homepageURL    https://github.com/Caplong651/Baidu2PikPak
// @license        AGPL-3.0-or-later
// @icon           data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCIgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiBmaWxsPSJub25lIj4KICA8cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHJ4PSIxNyIgZmlsbD0iIzMwMzIzYSIvPgogIDxyZWN0IHg9IjEuNSIgeT0iMS41IiB3aWR0aD0iNjEiIGhlaWdodD0iNjEiIHJ4PSIxNS41IiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS1vcGFjaXR5PSIuMTYiLz4KICA8cGF0aCBkPSJNMTkgNDRhMTAgMTAgMCAwIDEtMi0xOS44IDE1IDE1IDAgMCAxIDI4LTIuNSIgc3Ryb2tlPSIjZmNmZGZmIiBzdHJva2Utd2lkdGg9IjUuNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPHBhdGggZD0iTTI3IDM3aDI1bS0xMC0xMCAxMCAxMC0xMCAxMCIgc3Ryb2tlPSIjYzFjOGQ1IiBzdHJva2Utd2lkdGg9IjUuNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+Cjwvc3ZnPgo=
// @match          https://pan.baidu.com/disk/main*
// @match          https://pan.baidu.com/disk/home*
// @match          https://pan.baidu.com/s/*
// @match          https://pan.baidu.com/share/*
// @match          https://yun.baidu.com/disk/main*
// @match          https://yun.baidu.com/disk/home*
// @match          https://yun.baidu.com/s/*
// @match          https://yun.baidu.com/share/*
// @match          https://openapi.baidu.com/oauth/2.0/login_success*
// @connect        pan.baidu.com
// @connect        workers.dev
// @noframes
// @run-at         document-start
// @grant          unsafeWindow
// @grant          GM_xmlhttpRequest
// @grant          GM_getValue
// @grant          GM_setValue
// @grant          GM_deleteValue
// @grant          GM_openInTab
// @grant          GM_registerMenuCommand
// @grant          GM_cookie
// @grant          window.close
// ==/UserScript==
(() => {
  // <define:__DEFAULTS__>
  var define_DEFAULTS_default = {};

  // assets/icon.svg
  var icon_default = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">\n  <rect width="64" height="64" rx="17" fill="#30323a"/>\n  <rect x="1.5" y="1.5" width="61" height="61" rx="15.5" stroke="#ffffff" stroke-opacity=".16"/>\n  <path d="M19 44a10 10 0 0 1-2-19.8 15 15 0 0 1 28-2.5" stroke="#fcfdff" stroke-width="5.5" stroke-linecap="round"/>\n  <path d="M27 37h25m-10-10 10 10-10 10" stroke="#c1c8d5" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>\n</svg>\n';

  // userscript/ui.css
  var ui_default = ":host {\n  all: initial;\n  color-scheme: light;\n  --ink: #202228;\n  --muted: #626773;\n  --accent: #41454f;\n  --line: #dfe2e9;\n  --soft: #edf0f5;\n  --surface: #f8f9fc;\n  --ash: linear-gradient(175deg, #444750, #2b2d34 85%);\n  --rim: inset 0 1px 0 #ffffff38, 0 1px 2px #17192126, 0 3px 7px #1719210d;\n  font:\n    14px/1.55 system-ui,\n    'Microsoft YaHei',\n    sans-serif;\n  color: var(--ink);\n}\n* {\n  box-sizing: border-box;\n}\nsvg {\n  display: block;\n  flex: none;\n  width: 19px;\n  height: 19px;\n}\nbutton,\ninput {\n  color: inherit;\n  font: inherit;\n}\nbutton {\n  background: none;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 8px;\n  border: 0;\n  border-radius: 10px;\n  min-height: 36px;\n  padding: 7px 12px;\n  cursor: pointer;\n  font-weight: 550;\n  transition:\n    background-color 0.15s,\n    box-shadow 0.15s;\n}\nbutton:hover {\n  background: var(--soft);\n}\nbutton:disabled {\n  cursor: default;\n  opacity: 0.55;\n}\n:focus-visible {\n  outline: 2px solid #686f7d;\n  outline-offset: 2px;\n}\nnav {\n  display: flex;\n  align-items: center;\n  gap: 2px;\n  position: fixed;\n  bottom: 24px;\n  right: 24px;\n  padding: 6px;\n  box-shadow:\n    inset 0 1px 0 white,\n    0 2px 5px #1719210d,\n    0 10px 28px #181b2621;\n  border: 1px solid #d5d9e1;\n  background: linear-gradient(180deg, #fff, #f2f4f8);\n  border-radius: 19px;\n  z-index: 2147483646;\n}\nnav button {\n  padding: 9px;\n  color: var(--accent);\n}\nnav .save,\n.primary {\n  background: var(--ash);\n  color: #fcfdff;\n  border: 1px solid #282b32;\n  box-shadow: var(--rim);\n}\nnav .save {\n  padding: 6px 15px 6px 6px;\n  border-radius: 13px;\n  margin-right: 4px;\n}\nnav .save:hover,\n.primary:hover {\n  background: linear-gradient(175deg, #373a42, #202228);\n}\nnav .save:active,\n.primary:active {\n  background: #25272e;\n  box-shadow: inset 0 2px 4px #0003;\n}\n.save svg {\n  width: 30px;\n  height: 30px;\n}\n.save svg rect {\n  display: none;\n}\ndialog {\n  padding: 0;\n  width: min(494px, calc(100vw - 24px));\n  max-height: calc(100dvh - 28px);\n  border: 1px solid #ffffffde;\n  box-shadow:\n    0 0 0 1px #23283418,\n    0 5px 14px #17192112,\n    0 24px 70px #14172138;\n  border-radius: 22px;\n  background: linear-gradient(160deg, #fff 2%, var(--surface) 55%, #f3f5f9);\n  color: var(--ink);\n  font: inherit;\n  overscroll-behavior: contain;\n  overflow: auto;\n}\ndialog::backdrop {\n  background: #1c1e2752;\n  backdrop-filter: blur(5px) saturate(65%);\n}\nheader,\nfooter,\n.row,\n.path,\n.crumbs,\n.line,\n.check {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n}\nheader {\n  padding: 17px 24px;\n  background: linear-gradient(180deg, #fff, #f6f7fa);\n  border-bottom: 1px solid var(--line);\n  box-shadow: 0 1px 0 white;\n  font-size: 16px;\n  letter-spacing: -0.3px;\n}\nheader > svg {\n  width: 32px;\n  height: 32px;\n}\n#close {\n  margin-left: auto;\n  padding: 8px;\n  color: var(--muted);\n}\nmain {\n  padding: 20px 26px 24px;\n}\nh2 {\n  margin: 0 0 16px;\n  font-size: 22px;\n  letter-spacing: -0.45px;\n  line-height: 1.35;\n}\np {\n  margin: 8px 0;\n  color: var(--muted);\n  overflow-wrap: anywhere;\n}\nsmall,\n.hint {\n  color: var(--muted);\n  font-size: 12px;\n  font-weight: 400;\n}\nsmall {\n  display: block;\n  overflow-wrap: anywhere;\n}\n.field {\n  display: block;\n  margin: 15px 0 6px;\n  font-weight: 600;\n}\n.field span {\n  font-size: 12px;\n  font-weight: 400;\n  color: var(--muted);\n  margin-left: 6px;\n}\ninput:not([type='checkbox']) {\n  width: 100%;\n  padding: 10px 12px;\n  border-radius: 10px;\n  border: 1px solid #cfd3dc;\n  background: white;\n  box-shadow:\n    inset 0 1px 3px #2429390a,\n    0 1px 0 white;\n  line-height: 1.5;\n  margin-top: 6px;\n  font-weight: 400;\n}\ninput:not([type='checkbox']):focus {\n  outline: none;\n  border-color: #777e8d;\n  box-shadow:\n    0 0 0 3px #656c801c,\n    inset 0 1px 3px #24293908;\n}\ninput::placeholder {\n  color: #777d89;\n}\ninput[type='checkbox'] {\n  accent-color: var(--accent);\n  width: 16px;\n  height: 16px;\n  margin: 0;\n  flex: none;\n}\n.check {\n  font-size: 13px;\n  cursor: pointer;\n  margin-top: 14px;\n}\n.error {\n  color: #b73839;\n  font-size: 13px;\n}\n.error:empty {\n  display: none;\n}\nfooter {\n  justify-content: flex-end;\n  margin-top: 22px;\n  gap: 12px;\n}\nfooter button {\n  min-height: 42px;\n  padding: 9px 20px;\n}\n#cancel {\n  color: var(--accent);\n  border: 1px solid #d7dae2;\n  background: linear-gradient(#fff, #f9fafc);\n  box-shadow: 0 1px 2px #1719210a;\n}\n#cancel:hover {\n  background: var(--soft);\n}\n.path {\n  background: linear-gradient(110deg, #e9ecf2, #f2f4f8);\n  border: 1px solid var(--line);\n  box-shadow: inset 0 1px 0 #ffffffab;\n  padding: 13px 14px;\n  border-radius: 12px;\n  color: var(--accent);\n  font-weight: 600;\n  overflow-wrap: anywhere;\n}\n.line {\n  justify-content: space-between;\n  margin: 18px 0 9px;\n  font-size: 13px;\n}\n.list {\n  max-height: min(32dvh, 300px);\n  overflow: auto;\n  border-radius: 12px;\n  border: 1px solid var(--line);\n  background: #ffffffed;\n  box-shadow: 0 1px 3px #20232e06;\n  overscroll-behavior: contain;\n}\n.list > p {\n  padding: 18px;\n  text-align: center;\n}\n.row {\n  border-radius: 0;\n  width: 100%;\n  text-align: left;\n  justify-content: flex-start;\n  padding: 12px 14px;\n  font-size: 13px;\n  font-weight: 500;\n  overflow-wrap: anywhere;\n}\n.row + .row {\n  border-top: 1px solid var(--line);\n}\n.row > svg {\n  color: var(--muted);\n}\n.row > div {\n  flex: 1;\n  min-width: 0;\n}\n.row > span {\n  max-width: 42%;\n  color: var(--accent);\n  font-size: 12px;\n}\n.row .failed {\n  color: #b73839;\n}\n.crumbs {\n  flex-wrap: wrap;\n  gap: 2px;\n  margin: 0 0 10px;\n}\n.crumbs button,\n.more {\n  color: var(--accent);\n  padding: 4px;\n  overflow-wrap: anywhere;\n  text-align: left;\n  min-height: 30px;\n}\n.crumbs svg {\n  width: 14px;\n  color: #898f9a;\n}\n.loading {\n  height: 4px;\n  margin: 24px 0 5px;\n  background: linear-gradient(90deg, var(--line), var(--accent), var(--line));\n  background-size: 200%;\n  animation: slide 1s infinite linear;\n  border-radius: 6px;\n}\n@keyframes slide {\n  to {\n    background-position: 200%;\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .loading {\n    animation: none;\n  }\n}\n@media (max-width: 520px) {\n  nav {\n    right: 12px;\n    bottom: 12px;\n  }\n  main {\n    padding: 16px;\n  }\n  header {\n    padding: 12px 16px;\n  }\n  footer button {\n    padding: 8px 14px;\n  }\n}\n";

  // userscript/ui.js
  var shapes = {
    folder: "M3 7V5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 2h18",
    history: "M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6m3-4v5l3 2",
    settings: "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
    file: "M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h4",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    next: "m9 6 6 6-6 6",
    close: "M6 6l12 12M18 6 6 18",
    refresh: "M4 11a8 8 0 1 1 1 6m-1-6V5m0 6h6"
  };
  function icon(name) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
  }
  function escape(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
    );
  }
  function isolatePaste(host, root) {
    function guard(event) {
      if (event.target !== host || !root.activeElement?.matches("input:not([type=checkbox])")) return;
      if (event.type === "beforeinput" && event.inputType !== "insertFromPaste") return;
      if (event.type === "keydown" || event.type === "keyup") {
        const shortcut = (event.ctrlKey || event.metaKey) && ["a", "v"].includes(event.key.toLowerCase());
        if (!shortcut && !(event.shiftKey && event.key === "Insert")) return;
      }
      event.stopImmediatePropagation();
    }
    for (const type of ["keydown", "keyup", "paste", "beforeinput", "contextmenu"]) {
      window.addEventListener(type, guard, true);
    }
  }
  function mount(actions) {
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "closed" });
    isolatePaste(host, root);
    root.innerHTML = `<style>${ui_default}</style>
    <nav aria-label="Baidu2PikPak">
      <button class="save" data-action="save">${icon_default}存到 PikPak</button>
      ${[
      ["folder", "路径"],
      ["history", "记录"],
      ["settings", "设置"]
    ].map(
      ([key, label]) => `<button data-action="${key}" title="${label}" aria-label="${label}">${icon(key)}</button>`
    ).join("")}
    </nav>
    <dialog aria-labelledby="heading"></dialog>`;
    for (const button of root.querySelectorAll("nav button")) {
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
    else document.addEventListener("DOMContentLoaded", observe, { once: true });
    const dialog = root.querySelector("dialog");
    const find = (selector) => dialog.querySelector(selector);
    dialog.addEventListener("cancel", (event) => {
      if (dialog.hasAttribute("aria-busy")) event.preventDefault();
    });
    function frame(title, html, busy = false) {
      dialog.toggleAttribute("aria-busy", busy);
      dialog.innerHTML = `<header>${icon_default}<b>Baidu2PikPak</b>${busy ? "" : `<button aria-label="关闭" id="close">${icon("close")}</button>`}</header>
      <main><h2 id="heading">${escape(title)}</h2>${html}</main>`;
      if (!dialog.open) dialog.showModal();
    }
    function loading(title, detail = "") {
      frame(title, `<p role="status">${escape(detail)}</p><div class="loading"></div>`, true);
    }
    function prompt({ title, html = "", confirm = "确定", cancel = "取消", setup, submit }) {
      return new Promise((resolve) => {
        frame(
          title,
          `<form>${html}<p class="error" role="alert"></p><footer>
        ${cancel ? `<button type="button" id="cancel">${cancel}</button>` : ""}
        <button class="primary" type="submit">${confirm}</button>
      </footer></form>`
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
        find("#close").onclick = () => done(null);
        if (cancel) find("#cancel").onclick = () => done(null);
        const error = (message) => {
          find(".error").textContent = message;
        };
        const ok = find(".primary");
        find("form").onsubmit = async (event) => {
          event.preventDefault();
          if (ok.disabled) return;
          ok.disabled = true;
          dialog.setAttribute("aria-busy", "true");
          for (const el of dialog.querySelectorAll("button,input")) el.disabled = true;
          try {
            const value = submit ? await submit(find) : true;
            done(value);
          } catch (e) {
            for (const el of dialog.querySelectorAll("button,input")) el.disabled = false;
            dialog.removeAttribute("aria-busy");
            error(e.message);
          }
        };
        setup?.({ find, done, error, ok });
        (find("[autofocus]") ?? find("#close")).focus();
      });
    }
    return { prompt, loading };
  }

  // shared/endpoint.js
  function workerOrigin(address) {
    let url;
    try {
      url = new URL(address);
    } catch {
    }
    if (!url || url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      throw Error("请填写完整的 HTTPS Worker 地址，不含路径或参数");
    }
    return url.origin;
  }

  // userscript/client.js
  function settings() {
    return {
      workerUrl: "",
      apiKey: "",
      appKey: "",
      askFolder: true,
      withCookie: false,
      trail: [],
      ...define_DEFAULTS_default,
      ...GM_getValue("settings", {})
    };
  }
  function request(url, options2 = {}) {
    const origin = new URL(url).origin;
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        timeout: 3e4,
        anonymous: true,
        redirect: "error",
        url,
        ...options2,
        onerror: () => reject(Error("连接失败，请检查网络和脚本的域名权限")),
        ontimeout: () => reject(Error("请求超时，请先查看 PikPak 任务，避免重复提交")),
        onload(response) {
          try {
            if (response.finalUrl && new URL(response.finalUrl).origin !== origin) throw Error();
            const data = JSON.parse(response.responseText);
            if (response.status < 200 || response.status >= 300) {
              reject(
                Error(
                  typeof data?.error === "string" ? data.error : `请求失败（HTTP ${response.status}）`
                )
              );
              return;
            }
            resolve(data);
          } catch {
            reject(Error("响应异常，请检查服务地址和授权状态"));
          }
        }
      });
    });
  }
  function worker(config, path, body) {
    if (!config.apiKey) throw Error("请填写连接密钥");
    const url = workerOrigin(config.workerUrl) + path;
    return request(url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: "Bearer " + config.apiKey, "Content-Type": "application/json" },
      data: body ? JSON.stringify(body) : void 0
    });
  }

  // userscript/baidu.js
  var loginOrigin = "https://openapi.baidu.com";
  var userAgent = "pan.baidu.com";
  function selection(page) {
    if (/^\/(share|s)\//.test(page.location.pathname))
      throw Error("请先保存到自己的百度网盘，再从「我的文件」转存。");
    const host = page.document.querySelector(".wp-s-core-pan");
    const model = host?.__vueParentComponent?.proxy ?? host?.__vue__;
    let rows = model?.selectedList?.value ?? model?.selectedList;
    if (!Array.isArray(rows)) {
      try {
        const context = page.require("system-core:context/context.js");
        rows = context.instanceForSystem.list.getSelected();
      } catch {
        throw Error("未能读取文件列表，请刷新百度网盘后重试。");
      }
    }
    if (!rows?.length) throw Error("先在百度网盘勾选一个或多个文件。");
    return Array.from(rows, (row) => {
      if (Number(row.isdir)) throw Error("请打开文件夹，再勾选里面的文件。");
      const id = String(row.fs_id);
      const name = row.server_filename || row.filename;
      if (!/^\d+$/.test(id) || !name) throw Error("文件信息不完整，请刷新页面后重试。");
      return { id, name, size: Number(row.size) || 0 };
    });
  }
  function acceptAuthorization(url) {
    if (url.origin !== loginOrigin || url.pathname !== "/oauth/2.0/login_success") return false;
    const params = new URLSearchParams(url.hash.slice(1));
    const pending = GM_getValue("pending");
    const state = params.get("state") || url.searchParams.get("state");
    const token = params.get("access_token");
    if (!pending || pending.until < Date.now() || !state || state !== pending.state || !token)
      return false;
    GM_setValue("authorization", { token, appKey: pending.appKey, state });
    GM_deleteValue("pending");
    return true;
  }
  async function authorize(appKey) {
    const state = crypto.randomUUID();
    const until = Date.now() + 12e4;
    const params = new URLSearchParams({
      response_type: "token",
      client_id: appKey,
      scope: "basic,netdisk",
      redirect_uri: "oob",
      state
    });
    GM_setValue("pending", { state, until, appKey });
    GM_openInTab(loginOrigin + "/oauth/2.0/authorize?" + params, { active: true, setParent: true });
    while (Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      const auth = GM_getValue("authorization");
      if (auth?.state === state) return auth.token;
      if (GM_getValue("pending")?.state !== state) break;
    }
    if (GM_getValue("pending")?.state === state) GM_deleteValue("pending");
    throw Error("百度授权未完成，请核对 AppKey 和应用权限后重试。");
  }
  async function links(files, appKey, login = authorize) {
    const auth = GM_getValue("authorization");
    let token = auth?.appKey === appKey && auth.token || await login(appKey);
    const result = /* @__PURE__ */ new Map();
    for (let start2 = 0; start2 < files.length; start2 += 50) {
      const ids = files.slice(start2, start2 + 50).map((file) => file.id);
      const query = new URLSearchParams({
        method: "filemetas",
        dlink: "1",
        fsids: "[" + ids.join(",") + "]"
      });
      const load = () => {
        query.set("access_token", token);
        return request("https://pan.baidu.com/rest/2.0/xpan/multimedia?" + query, {
          headers: { "User-Agent": userAgent }
        });
      };
      let data = await load();
      if ([112, 9019, -6].includes(Number(data.errno))) {
        token = await login(appKey);
        data = await load();
      }
      if (Number(data.errno) !== 0 || !Array.isArray(data.list))
        throw Error(`百度未返回下载链接（${data.errno ?? "响应异常"}），请检查应用权限。`);
      for (const item of data.list) {
        if (!item.dlink || Number(item.isdir)) continue;
        const url = new URL(item.dlink);
        url.searchParams.set("access_token", token);
        result.set(String(item.fs_id), url.href);
      }
    }
    return result;
  }
  function loginCookie() {
    return new Promise((resolve, reject) => {
      GM_cookie("list", { name: "BDUSS" }, (cookies, error) => {
        const value = cookies?.[0]?.value;
        if (error || !value) reject(Error("无法读取百度登录信息，请检查脚本权限或关闭兼容模式。"));
        else resolve("BDUSS=" + value);
      });
    });
  }

  // shared/filenames.js
  function normalizeExtension(value = "") {
    if (typeof value !== "string") throw new Error("后缀必须是文字，例如 7z 或 .zip");
    const input = value.trim();
    if (!input) return "";
    const extension = input.startsWith(".") ? input : "." + input;
    if (extension.length > 40 || !/^\.[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/.test(extension)) {
      throw new Error("后缀格式无效，请填写 7z、.zip、tar.gz 等，不要包含路径、空格或特殊符号");
    }
    return extension;
  }
  function replaceExtension(name, value = "") {
    const extension = normalizeExtension(value);
    if (!extension) return name;
    const dot = name.lastIndexOf(".");
    const output = (dot > 0 ? name.slice(0, dot) : name) + extension;
    if (output.length > 255) throw new Error("修改后文件名超过 255 个字符，请缩短后缀");
    return output;
  }
  function previewNames(names, value = "") {
    const extension = normalizeExtension(value);
    const output = names.map((originalName) => ({
      originalName,
      name: replaceExtension(originalName, extension)
    }));
    if (extension && new Set(output.map((item) => item.name)).size !== output.length) {
      throw new Error("修改后有文件重名，请分批转存这些文件");
    }
    return output;
  }

  // userscript/views.js
  function destination(trail) {
    return ["PikPak", ...trail.map((item) => item.name)].join(" / ");
  }
  function configure(ui) {
    const current = settings();
    return ui.prompt({
      title: "连接设置",
      confirm: "测试连接并保存",
      html: `<p>请使用自己部署的中转服务。</p>
      <label class="field">Worker 地址<input id="endpoint" type="url" required autofocus placeholder="https://baidu2pikpak.example.workers.dev"></label>
      <label class="field">连接密钥<input id="secret" type="password" required autocomplete="off" placeholder="ADMIN_KEY"></label>
      <label class="field">百度 AppKey<input id="app" required pattern="[a-zA-Z0-9_\\-]+" placeholder="网盘开放平台应用的 AppKey"></label>
      <label class="check"><input type="checkbox" id="ask">每次转存前选择保存位置</label>
      <label class="check"><input type="checkbox" id="cookie">兼容模式 · 向 Worker 发送百度登录 Cookie</label>
      <p class="hint">默认关闭。仅在普通转存失败且信任该服务时启用。</p>`,
      setup({ find }) {
        find("#endpoint").value = current.workerUrl;
        find("#secret").value = current.apiKey;
        find("#app").value = current.appKey;
        find("#ask").checked = current.askFolder;
        find("#cookie").checked = current.withCookie;
      },
      async submit(find) {
        const next = {
          workerUrl: workerOrigin(find("#endpoint").value.trim()),
          apiKey: find("#secret").value.trim(),
          appKey: find("#app").value.trim(),
          askFolder: find("#ask").checked,
          withCookie: find("#cookie").checked,
          trail: current.trail
        };
        if (next.workerUrl !== current.workerUrl || next.apiKey !== current.apiKey) next.trail = [];
        const result = await worker(next, "/api/check");
        if (!result?.ok) throw Error("连接测试失败，请检查 Worker 版本。");
        if (next.appKey !== current.appKey) GM_deleteValue("authorization");
        GM_setValue("settings", next);
        return next;
      }
    });
  }
  async function chooseFolder(ui, config) {
    let trail = config.trail, remember2 = !config.askFolder, cursor = "";
    const folders = /* @__PURE__ */ new Map();
    for (; ; ) {
      ui.loading("读取保存位置", destination(trail));
      const query = new URLSearchParams({ parentId: trail.at(-1)?.id ?? "", pageToken: cursor });
      let page;
      try {
        page = await worker(config, "/api/folders?" + query);
        for (const { id, name } of page.folders) folders.set(id, { id, name });
      } catch (e) {
        if (!await ui.prompt({
          title: "读取文件夹失败",
          html: `<p>${escape(e.message)}</p>`,
          confirm: trail.length ? "返回根目录" : "重试"
        }))
          return null;
        trail = [];
        cursor = "";
        folders.clear();
        continue;
      }
      const available = [...folders.values()];
      const crumbs = ["PikPak", ...trail.map((f) => f.name)].map((name, i) => `<button type="button" data-level="${i}">${escape(name)}</button>`).join(icon("next"));
      const rows = available.map(
        (folder, i) => `<button class="row" type="button" data-item="${i}">${icon("folder")}<div>${escape(folder.name)}</div>${icon("next")}</button>`
      );
      const more = page.nextPageToken && page.nextPageToken !== cursor;
      const action = await ui.prompt({
        title: "选择保存位置",
        confirm: "保存到这里",
        html: `<div class="crumbs">${crumbs}</div>
        <div class="list">${rows.join("") || "<p>没有子文件夹，可以直接保存到这里。</p>"}
        ${more ? '<button class="more" type="button">加载更多</button>' : ""}</div>
        <label class="check"><input id="remember" type="checkbox">记住此位置，下次跳过选择</label>`,
        setup({ find, done }) {
          const checkbox = find("#remember");
          checkbox.checked = remember2;
          checkbox.onchange = () => {
            remember2 = checkbox.checked;
          };
          find("form").onclick = (event) => {
            const button = event.target.closest("button");
            if (!button) return;
            if (button.hasAttribute("data-level"))
              done({ trail: trail.slice(0, Number(button.dataset.level)) });
            if (button.hasAttribute("data-item"))
              done({ trail: [...trail, available[button.dataset.item]] });
            if (button.matches(".more")) done({ more: true });
          };
        }
      });
      if (!action) return null;
      if (action === true) {
        const next = { ...config, trail, askFolder: !remember2 };
        GM_setValue("settings", next);
        return next;
      }
      if (action.more) {
        cursor = page.nextPageToken;
        continue;
      }
      cursor = "";
      trail = action.trail;
      folders.clear();
    }
  }
  function sizeLabel(bytes) {
    if (!bytes) return "";
    const power = Math.min(4, Math.floor(Math.log2(bytes) / 10));
    return (bytes / 1024 ** power).toFixed(power ? 1 : 0) + " " + ["B", "KB", "MB", "GB", "TB"][power];
  }
  function options(ui, files, trail) {
    const names = files.map((file) => file.name);
    return ui.prompt({
      title: "确认转存",
      confirm: "开始转存 " + icon("arrow"),
      html: `<div class="path">${icon("folder")}${escape(destination(trail))}</div>
      <label class="field">修改后缀<span>可选 · 仅本次生效</span>
        <input id="suffix" maxlength="40" autocomplete="off" placeholder="留空保持原名，例如 7z 或 .zip">
      </label>
      <small>替换最后一段后缀，只改保存名称，文件内容不变。</small>
      <div class="line"><b>文件预览</b><small>${names.length} 个文件</small></div>
      <div id="preview" class="list"></div>`,
      setup({ find, error, ok }) {
        const field = find("#suffix");
        field.oninput = () => {
          try {
            const planned = previewNames(names, field.value);
            find("#preview").innerHTML = planned.map(
              ({ name, originalName }, i) => `<div class="row">${icon("file")}<div>${escape(name)}${name === originalName ? "" : `<small>原名 ${escape(originalName)}</small>`}</div><small>${sizeLabel(files[i].size)}</small></div>`
            ).join("");
            error("");
            ok.disabled = false;
          } catch (e) {
            find("#preview").textContent = "";
            error(e.message);
            ok.disabled = true;
          }
        };
        field.oninput();
      },
      submit: (find) => ({ extension: normalizeExtension(find("#suffix").value) })
    });
  }

  // userscript/tasks.js
  function recent() {
    return GM_getValue("history", []).slice(0, 30);
  }
  function remember(task) {
    const { id, name, originalName, phase, progress, folder } = task;
    const previous = GM_getValue("history", []).filter((item) => item.id !== id);
    GM_setValue(
      "history",
      [{ id, name, originalName, phase, progress, folder }, ...previous].slice(0, 200)
    );
  }
  async function submitFiles(config, files, links2, extension, cookie, onProgress) {
    const results = [];
    const planned = previewNames(
      files.map((file) => file.name),
      extension
    );
    for (const [i, { name, originalName }] of planned.entries()) {
      const folder = destination(config.trail);
      onProgress(i + 1, name);
      const url = links2.get(files[i].id);
      try {
        if (!url) throw Error("百度未返回下载链接");
        const { task } = await worker(config, "/api/transfers", {
          url,
          name: originalName,
          extension,
          parentId: config.trail.at(-1)?.id ?? "",
          ...cookie ? { cookie } : {}
        });
        if (!task?.id) throw Error("未收到任务编号，请先检查 PikPak。");
        const saved = {
          id: task.id,
          phase: task.phase,
          progress: task.progress,
          name,
          originalName,
          folder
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
      case "PHASE_TYPE_COMPLETE":
        return "已保存";
      case "PHASE_TYPE_ERROR":
        return "下载失败";
      case "PHASE_TYPE_RUNNING":
        return task.progress == null ? "保存中" : `保存中 ${task.progress}%`;
      default:
        return "已提交";
    }
  }
  async function history(ui, config, tasks = recent()) {
    for (; ; ) {
      const count = tasks.filter((t) => t.id).length;
      const rows = tasks.map(
        (task) => `<div class="row">${icon("file")}<div>${escape(task.name)}
      ${task.originalName && task.originalName !== task.name ? `<small>原名 ${escape(task.originalName)}</small>` : ""}
      <small>${escape(task.folder)}</small></div>
      <span class="${task.error || task.phase === "PHASE_TYPE_ERROR" ? "failed" : ""}">${escape(status(task))}</span></div>`
      );
      const refresh = await ui.prompt({
        title: "转存记录",
        confirm: count ? icon("refresh") + " 刷新进度" : "知道了",
        cancel: count ? "关闭" : "",
        html: tasks.length ? `<p>已提交 ${count} / ${tasks.length} 项。已提交的任务会在云端继续。</p>
        <div class="list">${rows.join("")}</div><p class="hint">显示「已保存」才代表下载完成。超时后请先检查 PikPak，避免重复提交。</p>` : "<p>暂无记录。在百度网盘勾选文件后，点击「存到 PikPak」。</p>"
      });
      if (!refresh || !count) return;
      ui.loading("刷新进度");
      for (const item of [...tasks].reverse()) {
        if (!item.id) continue;
        try {
          const { task } = await worker(config, "/api/tasks/" + encodeURIComponent(item.id));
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

  // userscript/main.js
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
    ui.loading("获取百度下载链接", "如有授权页面打开，请在新标签页确认。");
    const sources = await links(files, config.appKey);
    const cookie = config.withCookie ? await loginCookie() : "";
    const results = await submitFiles(
      config,
      files,
      sources,
      plan.extension,
      cookie,
      (index, name) => ui.loading(`正在提交 ${index} / ${files.length}`, name)
    );
    await history(ui, config, results);
  }
  function start() {
    if (location.hostname === "openapi.baidu.com") {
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
          title: "暂时无法继续",
          html: `<p>${escape(e.message)}</p>`,
          cancel: "",
          confirm: "知道了"
        });
      } finally {
        busy = false;
      }
    };
    const actions = {
      save: run(transfer),
      folder: run(async (ui2) => {
        const config = await connected(ui2);
        if (config) await chooseFolder(ui2, config);
      }),
      settings: run(configure),
      history: run((ui2) => history(ui2, settings()))
    };
    const ui = mount(actions);
    GM_registerMenuCommand("Baidu2PikPak 设置", actions.settings);
    GM_registerMenuCommand("Baidu2PikPak 转存记录", actions.history);
  }
  start();
})();
