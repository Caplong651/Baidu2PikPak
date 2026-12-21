# 配置 Baidu2PikPak

项目只需要维护一份本地配置 **`.private/config.json`**。它由程序生成，和个人安装包一起被 Git 忽略。仓库里的 [config.example.json](config.example.json) 是空模板，别把真实值填在模板里。

## 让 AI 帮你安装

用能操作本机文件和终端的 AI 打开项目，发送下面这段话。支持项目技能的 Codex 也可以直接调用 `$baidu2pikpak-setup`。

> 请阅读并执行 [.agents/skills/baidu2pikpak-setup/SKILL.md](.agents/skills/baidu2pikpak-setup/SKILL.md)，通过命令行或 API 帮我配置 Baidu2PikPak。需要操作浏览器或桌面时，请给我链接和具体步骤，由我操作。完成后请继续配置和验证，不要在聊天中显示密钥。

AI 会通过命令行或 API 安装依赖、创建配置、检查账号、部署服务并生成个人脚本。打开网页、登录授权、在编辑器里补填密钥和导入浏览器脚本都由你自己完成。按提示保存 **`.private/config.json`** 后回复「已填好」，无需把密钥发给 AI。

## 配置文件怎么填

只填写提示缺少的值，保留两边的英文双引号。JSON 不支持注释和末尾多余的逗号。

| 字段 | 来源与用途 |
| --- | --- |
| `baiduAppKey` | 在[百度网盘开放平台](https://yun.baidu.com/open/platform)的应用控制台获取 AppKey。用于授权，不是 SecretKey。 |
| `pikpakToken` | 在 [PikPak](https://mypikpak.com/) 的「账号与安全 → 已连接的应用 → 个人访问令牌」创建。勾选文件读取、查看和创建云下载任务所需权限。完整令牌只显示一次。 |
| `cloudflareAccountId` | 登录后只有一个可用账号时自动填写。多个账号时选定目标账号，填写其 Account ID。 |
| `cloudflareApiToken` | 通常留空，使用 Wrangler 浏览器登录。无浏览器时可填写自己的目标账号 Workers 脚本编辑令牌，并指定账号 ID。 |
| `workerName` | 默认 `baidu2pikpak`。如果名称已被其他服务占用，请改用未占用的名称。 |
| `workerUrl` | 首次部署留空，程序从部署结果回填。已有服务使用其 HTTPS 根地址，不带 `/health`。 |
| `apiKey` | 自动生成的连接密钥，供脚本和 Worker 的 `ADMIN_KEY` 使用。 |
| `encryptionKey` | 自动生成的临时链接加密密钥，只用于 Worker 的 `RELAY_ENCRYPTION_KEY`。 |

PikPak 令牌权限与有效期见[官方 FAQ](https://mypikpak.com/zh-CN/faq)。

## 申请百度网盘个人应用

1. 用存放文件的百度账号打开[个人应用列表](https://pan.baidu.com/union/console/applist?from=person)，按提示完成开发者注册。已有可用应用时，点「编辑」进入详情，跳到第 3 步。
2. 点「创建应用」，自选名称，类别选「软件」，用途选「个人使用」，按页面要求保存或提交。若显示「待确认用途」，点「编辑」确认用途。
3. 在应用详情的「应用凭证」里复制 **AppKey**，填入本机 `.private/config.json` 的 `baiduAppKey`。无需提供 AppID、SecretKey 或 SignKey。脚本采用 OAuth 简化模式，使用 `response_type=token`、`redirect_uri=oob` 和 `basic,netdisk`，初次配置可先保留回调设置原样。

「已上线，仅限个人场景使用」表示个人应用已上线。请在安装后用一个小文件验证授权、获取下载链接和实际转存。若账号没有个人入口或提示需要企业认证，请按平台提示办理。没有可用应用时无法完成百度授权。

## 手动部署

使用 [Node.js](https://nodejs.org/) 22.12 或更高版本。已下载源码可直接进入项目根目录，从 `npm ci` 开始。

```sh
git clone https://github.com/Caplong651/Baidu2PikPak.git
cd Baidu2PikPak
npm ci
npm run config:init
npx wrangler login
npm run config:check
```

在浏览器允许 Cloudflare 授权，必要时在 [Workers & Pages](https://dash.cloudflare.com/) 注册 workers.dev 子域名。若已登录或使用 API 令牌，跳过登录命令。检查程序在 `pikpakToken` 为空时依次尝试 `PIKPAK_TOKEN` 环境变量和 `~/.pikpak/.pat.json`，只把验证通过的令牌写入本地配置。

根据提示填好配置，保存后执行下面的命令。上一步失败时先解决提示的问题，再执行下一步。

```sh
npm run config:check
npm run check:worker
npm run setup
```

`config:check` 检查本地字段、Cloudflare 登录和 PikPak 文件读取权限。`check:worker` 只打包检查。`setup` 会部署 Worker、回填地址、写入 Cloudflare Secrets、验证服务并生成个人安装包。服务端只收到 `PIKPAK_TOKEN`、`ADMIN_KEY` 和 `RELAY_ENCRYPTION_KEY` 三项密钥。不要把完整配置或个人脚本上传到仓库，也不要将本机 `.private/` 打包分享。

## 安装与试用

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)，允许用户脚本及百度网盘和授权回调页面的站点访问权限。
2. 选择「添加新脚本」，用本机 `.private/Baidu2PikPak.personal.user.js` 的全部内容覆盖编辑器示例并保存。也可使用扩展的本地文件导入功能。若已有旧版，请更新原脚本或停用重复项。
3. 刷新[百度网盘](https://pan.baidu.com/disk/main)，点击右下角设置，选择「测试连接并保存」。个人版已预填 Worker 地址、连接密钥和百度 AppKey。若使用[通用版](dist/Baidu2PikPak.user.js)，请依次填写 `workerUrl`、`apiKey`、`baiduAppKey`。**PikPak PAT 不填在浏览器里**。
4. 在「我的文件」勾选一个小文件，点击「存到 PikPak」，进入已有目录后点「保存到这里」。核对文件名和目录，点击「开始转存」并在百度页面确认授权。
5. 刷新进度，看到「已保存」后在目标目录核对文件名和大小。连接检查只证明服务可以读取 PikPak，实际转存还需要百度授权和创建云下载任务的权限。

## 迁移、更新与排错

- **旧版迁移**。首次执行 `npm run config:init` 会从 `.private/client-config.json` 和 `.private/server-config.json` 迁移旧配置，保留地址、服务名和两把密钥。旧文件留作备份。之后只编辑 `.private/config.json`。需要换服务时先备份整份配置。
- **PikPak 令牌失效**。更新 `pikpakToken`，运行 `npm run configure`。会更新现有服务的密钥并验证，不重新部署代码。地址和连接密钥不变时无需重装脚本。
- **只改百度应用**。更新 `baiduAppKey` 后运行 `npm run build:personal` 并更新脚本。已保存的设置优先于安装包中的默认值，必要时同步修改设置。
- **服务检查**。`npm run config:verify` 会读取 `/health` 和 `/api/check`，不会创建任务。若部署已成功但验证超时，先运行此命令，验证通过后执行 `npm run build:personal`。
- **更新代码**。执行 `npm ci`、`npm test` 和 `npm run check:worker`，再运行 `npm run setup`。不要清空已有密钥，替换加密密钥会使未完成的临时链接失效。
- **能浏览目录但转存失败**。检查 PAT 的云下载权限、可用配额、剩余空间和源链接有效期。遇到网络超时先检查 PikPak，避免重复提交。

[返回使用说明](README.md)
