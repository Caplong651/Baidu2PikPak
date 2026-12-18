<p align="center"><img src="assets/icon.svg" width="76" alt=""></p>
<h1 align="center">Baidu2PikPak</h1>
<p align="center">在百度网盘勾选文件，直接保存到自己的 PikPak 云盘。</p>
<p align="center"><a href=".agents/skills/baidu2pikpak-setup/SKILL.md">AI 配置助手</a> · <a href="INSTALL.md">部署与安装</a> · <a href="dist/Baidu2PikPak.user.js">通用脚本</a> · <a href="#常见问题">常见问题</a></p>

Baidu2PikPak 由一个浏览器用户脚本和一个自托管的 Cloudflare Worker 组成。浏览器负责选文件和提交任务，PikPak 通过 Worker 从百度网盘拉取文件。**等这一批任务提交完，就可以关闭页面和电脑**，无需先下载到本地再上传。

<p align="center"><img src="assets/preview.png" width="410" alt="确认转存窗口，展示目标文件夹、可选后缀和改名前后的文件名"></p>

## 第一次使用

**推荐让 AI 帮你配置。** 用可以操作本机文件和终端的 AI 打开仓库，把下面这段话发给它。

> 请阅读并执行 `.agents/skills/baidu2pikpak-setup/SKILL.md`，通过命令行或 API 帮我配置 Baidu2PikPak。需要操作浏览器或桌面时，请给我链接和具体步骤，由我操作。完成后请继续配置和验证。

AI 会生成本地 `.private/config.json`，自动补齐可获取的信息。你只需填写提示缺少的字段，保存后回复「已填好」。[查看各字段来源](INSTALL.md#配置文件怎么填) · [空白模板](config.example.json)

每位使用者需要自己的 Cloudflare Worker、可用的百度网盘开放平台应用和 PikPak 个人访问令牌。自用可先尝试[申请个人应用](INSTALL.md#申请百度网盘个人应用)，实际权限以首次授权和转存结果为准。也可以按以下步骤手动安装。

1. 按[安装指南](INSTALL.md)部署 Worker，配置密钥，安装用户脚本。
2. 打开[百度网盘](https://pan.baidu.com/disk/main)，点击右下角的设置图标，选择 **测试连接并保存**。
3. 在「我的文件」中勾选一个小文件，点击 **存到 PikPak**。进入目标文件夹，点击 **保存到这里**。
4. 保持后缀为空，点击 **开始转存**。首次使用时，在新标签页完成百度授权。
5. 在 **转存记录** 中刷新进度。看到 **已保存** 后，到指定的 PikPak 文件夹核对文件名和大小。

## 日常使用

| 想做什么 | 操作 |
| --- | --- |
| 批量转存 | 在当前目录勾选多个文件。每个文件会创建一个独立任务。 |
| 固定目标文件夹 | 选择目录时勾选「记住此位置」。用右下角的文件夹图标修改，或在设置中恢复每次询问。 |
| 恢复文件后缀 | 输入 `7z`、`.zip` 或 `tar.gz`，核对预览后提交。后缀只应用于这一次的全部文件。 |
| 查看进度 | 点击时钟图标查看最近 30 条记录，选择「刷新进度」。已提交表示 PikPak 已接收，已保存表示下载完成。 |

后缀留空会保留原名。填写后只替换最后一段，例如 `资料.dat` 改为 `资料.7z`，`备份.tar.gz` 改为 `备份.tar.zip`。没有后缀的文件会追加后缀。若改名后本批文件重名，请分批处理。文件内容和百度原件保持不变，脚本不会解压或转换文件。

## 数据如何流转

```text
浏览器 ── 文件名、授权下载地址、目标目录 ──▶ 自己的 Worker ── 创建任务 ──▶ PikPak
百度网盘 ──────────────── 文件流 ─────────▶ 自己的 Worker ── 文件流 ───▶ PikPak
```

- 浏览器的脚本存储中保留连接配置、百度授权以及最多 200 条任务记录。记录不含下载链接、Cookie 或令牌。
- Worker 持有 PikPak 令牌，并将百度下载地址等信息封装到 AES-GCM 加密的临时链接中。链接默认有效两小时，拿到它的人在有效期内可以读取对应文件。请勿公开链接或请求日志。
- 默认不传百度登录 Cookie。兼容模式会把 `BDUSS` 交给配置的 Worker。普通模式下下载地址也包含百度授权信息，请只使用自己控制的服务。
- Worker 按流转发，支持分段请求。实际成功率和速度受百度源链接、云端网络、PikPak 配额及剩余空间影响。

## 常见问题

**页面上没有按钮？** 检查 Tampermonkey、脚本开关、浏览器的用户脚本权限及百度站点访问权限，然后刷新网页。分享链接需先保存到自己的百度网盘。暂不支持递归转存文件夹，请进入目录勾选文件。

**已提交但文件没出现？** 先在 PikPak 查看云下载任务。网络超时时任务可能已经创建，请先核对再重试。目标目录被删除时，用文件夹图标重新选择。源链接过期后需回百度网盘重新提交。

**改完后缀仍不能解压？** 后缀只影响名称。请核对实际格式、密码、分卷和文件完整性。

## 开发

使用 Node.js 22.12 或更高版本，在仓库根目录执行 `npm ci`。

| 命令 | 用途 |
| --- | --- |
| `npm run config:init` | 创建或迁移本地配置，复用已有密钥 |
| `npm run config:check` | 检查账号和配置，自动补齐已验证的本地授权信息 |
| `npm run setup` | 部署 Worker、写入密钥、验证连接并生成个人脚本 |
| `npm run configure` | 更新已有服务的密钥、验证连接并重建个人脚本 |
| `npm run config:verify` | 只读检查线上服务和 PikPak 文件读取权限 |
| `npm run build` | 生成无个人配置的 `dist/Baidu2PikPak.user.js` |
| `npm test` | 构建通用脚本，运行授权、命名、Worker 和中转测试 |
| `npm run test:browser` | 使用已安装的 Chrome 和模拟接口，验证桌面与窄屏操作。Edge 用户可将 `BROWSER_CHANNEL` 设为 `msedge` |
| `npm run check:worker` | 仅检查 Worker 打包，不部署 |
| `npm run format` | 格式化源码与测试 |

`userscript/` 负责百度接入、界面和任务管理，`worker/` 负责接口鉴权、PikPak 请求、临时链接和流式转发。`shared/` 存放两端共用的规则，`scripts/` 提供构建和配置工具。修改前端后请重新构建并一并提交通用脚本。

本项目采用 [AGPL-3.0-or-later](LICENSE) 许可，与百度网盘、PikPak 和 Cloudflare 均无官方隶属关系。

## 参考

项目早期参考了 [网盘直链下载助手](https://github.com/syhyz1990/baiduyun) 的百度网盘选取与下载授权流程。
