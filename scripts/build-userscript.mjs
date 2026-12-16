import { build } from 'esbuild';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const personal = process.argv.includes('--personal');
const defaults = {};
if (personal) {
  const { workerUrl, apiKey, appKey } = JSON.parse(
    await readFile('.private/client-config.json', 'utf8'),
  );
  if (!workerUrl || !apiKey || !appKey) throw Error('请先执行 npm run configure');
  Object.assign(defaults, { workerUrl, apiKey, appKey });
}
const source = 'https://github.com/Caplong651/Baidu2PikPak';
const icon = (await readFile('assets/icon.svg')).toString('base64');
const grants = [
  'unsafeWindow',
  'GM_xmlhttpRequest',
  'GM_getValue',
  'GM_setValue',
  'GM_deleteValue',
  'GM_openInTab',
  'GM_registerMenuCommand',
  'GM_cookie',
  'window.close',
];
const metadata = [
  ['name', 'Baidu2PikPak'],
  ['namespace', source],
  ['author', 'Caplong651'],
  ['version', version],
  ['description', '选中百度网盘文件，直接转存到你的 PikPak 文件夹。'],
  ['homepageURL', source],
  ['license', 'AGPL-3.0-or-later'],
  ['icon', 'data:image/svg+xml;base64,' + icon],
  ...['pan', 'yun'].flatMap((host) =>
    ['disk/main*', 'disk/home*', 's/*', 'share/*'].map((route) => [
      'match',
      `https://${host}.baidu.com/${route}`,
    ]),
  ),
  ['match', 'https://openapi.baidu.com/oauth/2.0/login_success*'],
  ['connect', 'pan.baidu.com'],
  ['connect', personal ? new URL(defaults.workerUrl).hostname : 'workers.dev'],
  ['noframes', ''],
  ['run-at', 'document-start'],
  ...grants.map((name) => ['grant', name]),
];
const header = [
  '// ==UserScript==',
  ...metadata.map(([k, v]) => ('// @' + k.padEnd(15) + v).trimEnd()),
  '// ==/UserScript==',
].join('\n');
const dir = personal ? '.private' : 'dist';
await mkdir(dir, { recursive: true });
const outfile = dir + (personal ? '/Baidu2PikPak.personal.user.js' : '/Baidu2PikPak.user.js');
const result = await build({
  entryPoints: ['userscript/main.js'],
  bundle: true,
  write: false,
  format: 'iife',
  charset: 'utf8',
  target: 'es2022',
  loader: { '.svg': 'text', '.css': 'text' },
  define: { __DEFAULTS__: JSON.stringify(defaults) },
  banner: { js: header },
  legalComments: 'none',
});
await writeFile(outfile, result.outputFiles[0].contents, { mode: personal ? 0o600 : 0o644 });
console.log('Built ' + outfile);
