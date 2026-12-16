---
name: baidu2pikpak-setup
description: 通过命令行或 API 配置、更新和排查 Baidu2PikPak（百度网盘转存到 PikPak），部署 Cloudflare Worker 并生成个人脚本。所有桌面和浏览器操作由用户完成。适用于首次配置、迁移旧版和更换令牌，不用于普通网盘文件操作。
---

# Baidu2PikPak 配置助手

## 操作分工

- 你通过命令行、项目脚本或服务 API 完成所有已授权且能代办的步骤，包括安装依赖、生成配置、读取已有授权、查找账号 ID、回填部署地址、写入 Worker Secrets、构建和验证。用户只要求检查时，不部署。
- 所有图形界面操作由用户完成。不要调用电脑控制、浏览器自动化、截图或模拟键鼠工具，也不要通过命令启动浏览器、编辑器、文件管理器或其他图形窗口。命令默认会打开界面时，使用无界面参数。命令或 API 失败时先排查原因，不要改用界面自动化。
- 只有必须操作界面、本人授权或无法确定目标时才交接。提供可点击的链接、最短操作步骤和完成标志。继续做其他不依赖该步骤的工作，用户回复后从中断处恢复，不要求用户代跑剩余命令。

## 准备本地工作区

1. 找到包含 `package.json`、`config.example.json` 和 `scripts/configure-worker.mjs` 的项目根目录。随仓库分发时它在本文件上三级目录。若用户要新装且还没有源码，用现有 Git 授权克隆 https://github.com/Caplong651/Baidu2PikPak.git 。已有目录保留本地改动和 `.private/`。
2. 检查 Node.js ≥ 22.12、npm 和依赖。缺失时在授权范围内通过命令行安装，首次安装或锁文件变化时执行 `npm ci`。优先复用现有代理和 Wrangler 登录。Windows 下如受 PowerShell 脚本策略限制，使用 `npm.cmd`、`npx.cmd`。
3. 在项目根目录运行 `npm run config:init`。只使用本机 `.private/config.json`，模板 `config.example.json` 保持空白。配置脚本会迁移旧地址、应用标识及密钥。不要覆盖用户已有配置或为了排错重置密钥。
4. 执行 `npm run config:check`。它不部署，会补齐能唯一确定的 Cloudflare 账号 ID，并在令牌栏为空时检查环境变量或本机 PikPak CLI 的令牌。只导入能读取文件的令牌。根据结果处理缺失项。可同时做 `npm test`、`npm run check:worker` 等不依赖授权的工作。

不要把真实配置、个人安装包或授权链接读到对话上下文。用上述命令检查状态。确需查看配置结构时只输出字段是否存在，修改非敏感字段用本地程序读改写并保留其他值。密钥只经配置文件和程序传递，不用聊天、剪贴板回显、命令行参数、截图或 Git 传递。不要从第三方脚本提取应用标识，也不要代填示例令牌。

## 只有缺什么才提示什么

仅在需要用户补填字段时，给出指向 **本机配置文件绝对路径** 的可点击链接，能确定行号就定位到该行。把缺失项合并成一条简短提示，说明用户应打开哪个页面、选什么权限、写哪个字段。让用户自行打开文件，在双引号内填写，保存后回复「已填好」。不要让用户把密钥发给你。

- **Cloudflare**。先区分网络错误和未登录。已有 Wrangler 登录无需额外申请 API Token。需要登录时，在用户可见且授权信息不会回显到聊天的终端中使用 `npx wrangler login --browser=false`，由用户自行打开终端里的链接并授权。若无法私下展示授权链接，让用户在项目目录自行执行这条登录命令。也可由用户将限于目标账号的 Workers 脚本编辑令牌填入 `cloudflareApiToken` 并填写账号 ID。多账号时请用户选择目标，由你代填 `cloudflareAccountId`。需要注册 workers.dev 子域名时优先用已授权的 API，必须网页操作时请用户前往 [Workers & Pages](https://dash.cloudflare.com/) 完成。
- **PikPak**。缺失或确认失效才申请。请用户打开 [PikPak 账号与安全](https://mypikpak.com/drive/account/basic)，进入「已连接的应用 → 个人访问令牌 → 创建令牌」，选择读取文件、查看和创建云下载任务所需权限，复制只显示一次的值到 `pikpakToken`。不要把它填进浏览器的连接密钥框。遇到 403 先排查权限，网络超时先处理网络。不要擅自撤销其他设备正在使用的令牌。
- **百度网盘**。请用户从有权使用的[开放平台应用](https://yun.baidu.com/open/platform)取 AppKey 填入 `baiduAppKey`，支持网盘文件信息、下载链接和 OAuth 简化模式。不要填 SecretKey、账号密码、Cookie 或 access_token。若平台要求企业认证且用户没有可用应用，说明该限制并继续其余本地工作，不能声称已能转存。
- **项目自动生成的字段**。`workerName` 默认可用。新部署 `workerUrl` 留空，部署后自动回填。`apiKey` 和 `encryptionKey` 自动生成。已有服务缺少密钥时先恢复原配置。遇到同名非本项目服务，给新服务选择未占用的名称，保留原服务。

## 授权完成后接着做

重新运行 `npm run config:check`。确认用户要求的动作和目标账号，不重复索要已经给出的授权。只做本次请求对应的操作。

| 用户目的 | 由你执行 |
| --- | --- |
| 首次部署，或更新 Worker 代码 | `npm run check:worker` 成功后执行 `npm run setup` |
| 只更新现有 Worker 的 PikPak 令牌或密钥 | `npm run configure`，保留现有 Worker 代码 |
| 只改百度 AppKey 或重建个人包 | `npm run build:personal`，不必重新部署 |
| 只验证已部署服务 | `npm run config:verify`，不创建转存任务 |

`setup` 和 `configure` 会写入三项 Cloudflare Secrets、验证 `/health` 和 `/api/check`、生成个人包。不要把整份配置上传 Cloudflare。若命令在云端写入后报错，先确认远端状态。验证延迟时先执行 `npm run config:verify`，构建失败只重试构建。不要循环部署或盲目更换密钥。仅检查打包用 `npm run check:worker`，不要通过 npm 临时追加 dry-run 参数。

## 完成安装和验证

1. 生成 `.private/Baidu2PikPak.personal.user.js` 后，若需安装，给出本机个人包的可点击链接，让用户自行在 Tampermonkey 导入或更新脚本并授予站点权限。详见项目根目录 `INSTALL.md`。不要将个人包托管到公网。仅更新 PAT 且地址和连接密钥未变时，已有脚本无需重装。
2. 需要网页验证时，请用户刷新[百度网盘](https://pan.baidu.com/disk/main)，在右下角设置里测试连接，首次使用时自行确认百度 OAuth。旧设置可能覆盖预填值，换账号或地址后提醒用户核对。
3. 有用户指定或授权的测试文件和目的地时，能通过命令或 API 提交就直接提交。若必须网页选文件，请用户提交一次，由你通过 API 查询结果，核对目标目录、名称和大小，避免重复提交。没有获准的测试文件时，只做只读验证。区分 Worker 可访问、PikPak 可读、浏览器安装、百度授权和真实转存五项结果，未验证的不能宣称通过。
4. 汇报实际完成的步骤、安装包和配置文件位置、剩余的最少人工操作。不要在汇报中包含密钥。
