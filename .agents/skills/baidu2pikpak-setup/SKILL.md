---
name: baidu2pikpak-setup
description: 为用户安装、部署、更新或排查 Baidu2PikPak（百度网盘转存到 PikPak）的浏览器脚本及 Cloudflare Worker。自动检查本地配置、复用授权、配置云端密钥并验证连接。适用于首次配置、迁移旧版和更换令牌，不用于普通网盘文件操作。
---

# Baidu2PikPak 配置助手

直接完成用户授权的配置工作。不要把能代办的终端命令、依赖安装、生成随机密钥、查找账号 ID、复制部署地址、填写 Worker Secrets、构建或验证交还给用户。只有需要本人登录、验证码、申请权限、选择无法确定的账号或确认浏览器安全提示时，才让用户接手对应一步。用户只问原理或要求检查时，不部署。

## 准备本地工作区

1. 找到包含 `package.json`、`config.example.json` 和 `scripts/configure-worker.mjs` 的项目根目录。随仓库分发时它在本文件上三级目录。若用户要新装且还没有源码，用现有 Git 授权克隆 https://github.com/Caplong651/Baidu2PikPak.git 。已有目录保留本地改动和 `.private/`。
2. 检查 Node.js ≥ 22.12、npm 和依赖。缺失时在授权范围内安装，首次安装或锁文件变化时执行 `npm ci`。优先使用用户已有的终端、代理、Wrangler 登录和浏览器。Windows 下如受 PowerShell 脚本策略限制，使用 `npm.cmd`、`npx.cmd`。
3. 在项目根目录运行 `npm run config:init`。只使用本机 `.private/config.json`，模板 `config.example.json` 保持空白。配置脚本会迁移旧地址、应用标识及密钥。不要覆盖用户已有配置或为了排错重置密钥。
4. 执行 `npm run config:check`。它不部署，会补齐能唯一确定的 Cloudflare 账号 ID，并在令牌栏为空时检查环境变量或本机 PikPak CLI 的令牌。只导入能读取文件的令牌。根据结果处理缺失项。可同时做 `npm test`、`npm run check:worker`、检查 Tampermonkey 等不依赖授权的工作。

不要把真实配置、个人安装包或授权链接读到对话上下文。用上述命令检查状态。确需查看配置结构时只输出字段是否存在，修改非敏感字段用本地程序读改写并保留其他值。密钥只经配置文件和程序传递，不用聊天、剪贴板回显、命令行参数、截图或 Git 传递。不要从第三方脚本提取应用标识，也不要代填示例令牌。

## 只有缺什么才提示什么

给用户可点击的 **本机配置文件绝对路径**。能打开编辑器时替用户打开，不把内容回显到聊天。把需要人工完成的项合并成一条简短提示，每项说明进入哪个页面、选什么权限、写哪个字段。让用户在双引号内填写，保存后回复「已填好」。不要求用户把值发给你。

- **Cloudflare**。先区分网络错误和未登录。需要授权时由你启动 `npx wrangler login`，引导用户在浏览器登录并允许，等待命令返回。需要开通子域名时，带用户到 [Workers & Pages](https://dash.cloudflare.com/) 完成 workers.dev 注册。多账号且无法确定目标时，请用户选择账号，代填 `cloudflareAccountId`。无浏览器环境可由用户把限于目标账号的 Workers 脚本编辑令牌放入 `cloudflareApiToken`，并填写账号 ID。已有 Wrangler 登录无需额外申请 API Token。
- **PikPak**。缺失或确认失效才申请。进入 [PikPak](https://mypikpak.com/) 的「账号与安全 → 已连接的应用 → 个人访问令牌 → 创建令牌」，选择读取文件、查看和创建云下载任务所需权限，复制只显示一次的值到 `pikpakToken`。不要把它填进浏览器的连接密钥框。遇到 403 先排查权限，网络超时先处理网络。不要擅自撤销其他设备正在使用的令牌。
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

1. 生成 `.private/Baidu2PikPak.personal.user.js` 后，能操作浏览器时帮助用户打开 Tampermonkey 的本地脚本导入入口，尽量直接导入本机文件。不要将个人包托管到公网。必须本人确认安装、启用用户脚本或授予站点权限时，只交接最后一步。浏览器不可控时，给出个人安装包的本地链接和最短操作步骤，详见项目根目录 `INSTALL.md`。
2. 刷新[百度网盘](https://pan.baidu.com/disk/main)，检查右下角工具条并测试连接。旧设置可能覆盖预填值，换账号或地址后核对。首次百度 OAuth 由用户在百度页面确认。仅更新 PAT 且地址和连接密钥未变时，已有脚本无需重装。
3. 有用户指定或授权的测试文件和目的地时，提交一个小文件，检查「已保存」、目标目录、名称和大小。没有获准的测试文件时，只做只读验证。区分 Worker 可访问、PikPak 可读、浏览器安装、百度授权和真实转存五项结果，未验证的不能宣称通过。
4. 汇报实际完成的步骤、安装包和配置文件位置、剩余的最少人工操作。不要在汇报中包含密钥。
