import { spawnSync } from 'node:child_process';
import { configPath, initialize, problems, root, saveConfig } from './config.mjs';

async function run(mode) {
  if (!['init', 'check', 'verify', 'setup', 'configure'].includes(mode))
    throw Error('请选择 init、check、verify、setup 或 configure。');
  const config = await initialize();
  console.log('本地配置：' + configPath);
  if (mode === 'init') {
    console.log(
      '已保留现有配置，补齐首次部署所需的随机密钥。运行 npm run config:check 检查账号和待填字段。',
    );
    return;
  }
  const { checkAccount, checkPikPak, publish, verify } = await import('./services.mjs');
  if (mode === 'verify') {
    await verify(config);
    console.log('服务检查通过，Worker 已通过鉴权并可读取 PikPak 文件。');
    return;
  }
  const before = JSON.stringify(config);
  const failures = problems(config);
  for (const [label, check] of [
    ['PikPak', checkPikPak],
    ['Cloudflare', checkAccount],
  ]) {
    try {
      await check(config);
      console.log(label + ' 检查通过。');
    } catch (error) {
      failures.push(label + '：' + error.message);
    }
  }
  if (before !== JSON.stringify(config)) await saveConfig(config);
  if (failures.length) throw Error(failures.map((message) => '• ' + message).join('\n'));
  console.log('部署前检查通过。百度应用授权和云下载写入能力需在首次转存时验证。');
  if (mode === 'check') return;
  await publish(config, mode, saveConfig);
  console.log('Worker 密钥已写入，正在检查服务。');
  await verify(config);
  console.log('Worker 鉴权和 PikPak 读取验证通过。');
  const build = spawnSync(process.execPath, ['scripts/build-userscript.mjs', '--personal'], {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (build.status !== 0)
    throw Error('个人脚本生成失败，请检查依赖后运行 npm run build:personal。');
}

run(process.argv[2] || 'configure').catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
