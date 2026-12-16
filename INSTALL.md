# 部署和安装 Baidu2PikPak

首次部署需要一台装有 Git 和 [Node.js](https://nodejs.org/) 22.12 以上版本的电脑。日常转存只需要浏览器和已经部署的 Worker。

## 1. 准备账号和权限

- 在浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)，允许用户脚本在百度网盘和百度授权回调页面运行。
- 登录[百度网盘开放平台](https://yun.baidu.com/open/platform)，在控制台创建自己的应用，开通网盘文件信息和下载链接访问能力，记录 **AppKey**。应用需要支持 OAuth 简化模式，使用 `response_type=token`、`redirect_uri=oob` 和 `basic,netdisk` 权限。脚本无需应用的 SecretKey。可参考[百度网盘官方接入说明](https://github.com/baidu-netdisk/mcp#readme)。
- 在 PikPak 的 **账号与安全 → 已连接应用 → 个人访问令牌** 创建 PAT。授予读取文件、查看和创建云下载任务所需权限，妥善保存令牌。详见 [PikPak 官方 FAQ](https://mypikpak.com/zh-CN/faq)。
- 准备一个 [Cloudflare](https://dash.cloudflare.com/) 账号，启用 Workers 和 `workers.dev` 子域名。无需配置数据库或对象存储。

## 2. 部署 Worker

在终端逐行运行。已经下载源码的用户可直接进入项目根目录，从 `npm ci` 开始。

```sh
git clone https://github.com/Caplong651/Baidu2PikPak.git
cd Baidu2PikPak
npm ci
npx wrangler login
npm run check:worker
```

确认 Wrangler 登录了预期的 Cloudflare 账号。默认服务名为 `baidu2pikpak`。如果该账号已有同名的其他服务，请先修改 [wrangler.jsonc](wrangler.jsonc) 中的 `name`，避免覆盖。

```sh
npm run deploy
```

复制终端输出的 HTTPS 地址，例如 `https://baidu2pikpak.example.workers.dev`。打开该地址后加上 `/health`，应看到服务名和版本号。此时任务接口仍需下一步配置密钥。

## 3. 写入密钥

如果电脑上已有 PikPak CLI 的 `~/.pikpak/.pat.json`，可以直接运行 `npm run configure`。也可以在当前终端临时提供 `PIKPAK_TOKEN`，它优先于本地文件。下面的命令会隐藏输入内容。

**PowerShell 7**

```powershell
$env:PIKPAK_TOKEN = Read-Host 'PikPak PAT' -MaskInput
try { npm run configure } finally { Remove-Item Env:PIKPAK_TOKEN }
```

**Bash**

```bash
read -rsp 'PikPak PAT: ' PIKPAK_TOKEN
export PIKPAK_TOKEN
npm run configure
unset PIKPAK_TOKEN
```

按提示输入 **Worker 地址** 和 **百度 AppKey**。地址从 `https://` 开始，不带 `/health` 或其他路径。配置程序会生成两把随机密钥，并通过 Wrangler 将三项 Secret 写入当前项目指向的 Worker。

| 配置项 | 用途 | 放在哪里 |
| --- | --- | --- |
| `PIKPAK_TOKEN` | Worker 访问 PikPak | Cloudflare Secret，安装包中不包含 |
| `ADMIN_KEY` | 用户脚本连接 Worker | Cloudflare Secret 和 `.private/client-config.json` 的 `apiKey` |
| `RELAY_ENCRYPTION_KEY` | 加密临时链接 | Cloudflare Secret 和 `.private/server-config.json` 的 `encryptionKey` |

本地 `.private/` 存放明文配置和个人安装包，已被 Git 忽略。请自行保管，避免将它打包或上传。重新配置时会复用已有密钥。更换地址或应用时，可先在当前终端设置 `WORKER_URL` 和 `BAIDU_APP_KEY` 再运行配置程序。程序读取的是标准 JSON，请勿给 `wrangler.jsonc` 添加注释。

## 4. 安装脚本

在下面两种方式中选一种即可。

- **个人安装包**。运行 `npm run build:personal`，用文本编辑器打开 `.private/Baidu2PikPak.personal.user.js`。它已预填地址、连接密钥和百度 AppKey，只供本人使用。
- **通用安装包**。打开 [dist/Baidu2PikPak.user.js](dist/Baidu2PikPak.user.js)，复制完整源码。首次使用时，按 `.private/client-config.json` 中的 `workerUrl`、`apiKey` 和 `appKey` 填写设置。通用包允许访问 `workers.dev`，自定义域名请使用个人安装包。

在 Tampermonkey 中选择 **添加新脚本**，清空编辑器示例，粘贴全部源码并保存。若旧版仍在运行，请先停用它，避免工具条重复。新版使用独立命名空间，旧设置和历史记录不会自动迁移。

刷新[百度网盘](https://pan.baidu.com/disk/main)，点击右下角的设置图标，选择 **测试连接并保存**。测试会验证 Worker 密钥和 PikPak 文件读取权限。百度授权和云下载写入权限会在首次转存时使用。

## 5. 验证一次转存

1. 在「我的文件」中勾选一个小文件，点击 **存到 PikPak**。
2. 进入 PikPak 的一个已有文件夹。点击顶部路径可以返回上级。确认路径后点击 **保存到这里**。
3. 查看文件名预览，第一次建议留空后缀。点击 **开始转存**，在新打开的百度页面确认授权。授权完成后回到原页面。
4. 等待提交结果，点击 **刷新进度**，在 PikPak 对应目录核对文件。批量提交时请等全部任务创建后再关闭页面。

## 更新与排错

| 现象 | 处理 |
| --- | --- |
| 连接失败 | 在浏览器中访问 Worker 的 `/health`，核对域名、脚本跨域权限和网络。 |
| 连接密钥不正确 | 填写 `apiKey`，不要粘贴 PikPak 令牌或加密密钥。 |
| 百度授权未完成 | 确认使用正确的 AppKey，允许新标签页，检查回调页的脚本权限。超时后回百度网盘重试。 |
| 能浏览目录却无法创建任务 | 检查 PAT 的云下载权限、账号配额和剩余空间。 |
| 授权失效 | 令牌到期后用新 PAT 再次运行 `npm run configure`。如果两把密钥未改变，无需重新安装脚本。 |
| 文件下载失败 | 检查源文件是否可下载。若确实需要百度登录态，只在自己的 Worker 上启用兼容模式。 |

更新源码后运行 `npm ci`、`npm test` 和 `npm run check:worker`。确认目标账号和服务名后运行 `npm run deploy`。脚本有更新时重新安装对应版本。更换中转加密密钥会使尚未完成的旧链接失效。

[返回使用说明](README.md)
