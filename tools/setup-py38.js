/* ============================================================
 * setup-py38.js —— 准备「能打出 Win7 可用 exe」的构建工具链
 *
 *   node tools/setup-py38.js
 *
 * 为什么需要它：
 *   Python 3.9+ 的 python3x.dll 依赖 api-ms-win-core-path-l1-1-0.dll，
 *   这个 API Set 是 **Windows 10 才引入** 的，Win7 上 DLL 加载直接失败；
 *   PyInstaller 6.0+ 也一并放弃了对 Win7/8 的支持。
 *   所以要兼容 Win7，只能用：
 *       Python 3.8（官方支持 Win7 的最后一版，且必须是 **32 位**，
 *                  因为 32 位 exe 在 32/64 位 Windows 上都能跑）
 *     + PyInstaller 5.13.2
 *
 * 为什么用「嵌入式包」而不是安装器：
 *   · 不需要管理员权限、不写注册表、不碰系统 PATH
 *   · 装在项目内的 build/py38/，删掉就干净了
 *
 * 产出：build/py38/python/python.exe（Python 3.8.10 32 位 + pip + PyInstaller）
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'build', 'py38');
const PYDIR = path.join(DIR, 'python');
const PYEXE = path.join(PYDIR, 'python.exe');

const PY_EMBED = 'https://mirrors.huaweicloud.com/python/3.8.10/python-3.8.10-embed-win32.zip';
const PYPI = 'https://mirrors.cloud.tencent.com/pypi/simple';

function log(m) { console.log(m); }
function fail(m) { console.error('❌ ' + m); process.exit(1); }

/* ---------------------------------------------------- 下载 */
function download(url, dest, timeoutMs) {
  return new Promise((resolve, reject) => {
    log('   下载 ' + url);
    const req = (u, hops) => {
      if (hops > 5) return reject(new Error('重定向次数过多'));
      https.get(u, { timeout: timeoutMs || 60000 }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return req(new URL(res.headers.location, u).href, hops + 1);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error('HTTP ' + res.statusCode));
        }
        const f = fs.createWriteStream(dest);
        res.pipe(f);
        f.on('finish', () => f.close(() => resolve(dest)));
        f.on('error', reject);
      }).on('error', reject).on('timeout', function () {
        this.destroy(new Error('下载超时'));
      });
    };
    req(url, 0);
  });
}

function fetchText(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { timeout: 60000 }, (res) => {
      let b = '';
      res.on('data', (d) => { b += d; });
      res.on('end', () => resolve(b));
    }).on('error', reject);
  });
}

/* ---------------------------------------------------- 主流程 */
(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const sysPy = process.env.PYTHON || 'python';   // 只用它来解压 zip

  /* ① 嵌入式 Python 3.8 32 位 */
  if (fs.existsSync(PYEXE)) {
    log('① Python 3.8 已就位，跳过下载');
  } else {
    log('① 下载并解压 Python 3.8.10 32 位（嵌入式包）…');
    const zip = path.join(DIR, 'embed-win32.zip');
    await download(PY_EMBED, zip, 300000);
    fs.mkdirSync(PYDIR, { recursive: true });
    execFileSync(sysPy, ['-c',
      'import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',
      zip, PYDIR], { stdio: 'inherit' });
    fs.unlinkSync(zip);
    log('   ✅ ' + path.relative(ROOT, PYEXE));
  }

  /* ② 打开 site 模块，否则 pip 装的包找不到 */
  log('② 配置 python38._pth（打开 site 模块）…');
  fs.writeFileSync(path.join(PYDIR, 'python38._pth'), [
    'python38.zip',
    '.',
    'Lib\\',
    'Lib\\site-packages\\',
    'Scripts\\',
    '',
    '# 嵌入式包默认禁用 site 模块，pip 装的东西就找不到了，这里打开',
    'import site',
    ''
  ].join('\n'));
  fs.mkdirSync(path.join(PYDIR, 'Lib', 'site-packages'), { recursive: true });
  fs.mkdirSync(path.join(PYDIR, 'Scripts'), { recursive: true });
  log('   ✅');

  /* ③ pip（纯 Python 包，直接解压 wheel 即可，绕开 pip 的自我保护） */
  let hasPip = true;
  try {
    execFileSync(PYEXE, ['-m', 'pip', '--version'], { stdio: 'ignore' });
  } catch (e) { hasPip = false; }

  if (hasPip) {
    log('③ pip 已就位，跳过');
  } else {
    log('③ 安装 pip …');
    const idx = await fetchText(PYPI + '/pip/');
    const re = /href="([^"]*\/pip-(\d+)\.(\d+)(?:\.(\d+))?-py3-none-any\.whl)/g;
    let best = null, m;
    while ((m = re.exec(idx))) {
      const v = [+m[2], +m[3], +(m[4] || 0)];
      if (v[0] === 23 && v[1] === 3 && (!best || v[2] > best.v[2])) best = { v: v, url: m[1] };
    }
    if (!best) fail('镜像上找不到 pip 23.3.x 的 wheel');
    const full = new URL(best.url, PYPI + '/pip/').href;
    const whl = path.join(DIR, 'pip-23.3.2-py3-none-any.whl');
    await download(full, whl, 300000);
    execFileSync(sysPy, ['-c',
      'import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',
      whl, path.join(PYDIR, 'Lib', 'site-packages')], { stdio: 'inherit' });
    fs.unlinkSync(whl);
    log('   ✅ pip ' + best.v.join('.'));
  }

  /* ④ PyInstaller（最后一个支持 Win7 的版本） */
  log('④ 安装 PyInstaller 5.13.2 …');
  execFileSync(PYEXE, ['-m', 'pip', 'install', '-q',
    '-i', PYPI, '--trusted-host', new URL(PYPI).host,
    'pyinstaller==5.13.2', 'setuptools', 'wheel'], { stdio: 'inherit' });
  log('   ✅');

  /* ⑤ 汇总 */
  const out = execFileSync(PYEXE, ['-c',
    'import sys,platform;print("%d.%d.%d"%sys.version_info[:3], platform.architecture()[0])'
  ], { encoding: 'utf8' }).trim();
  const pi = execFileSync(PYEXE, ['-m', 'PyInstaller', '--version'],
    { encoding: 'utf8' }).trim();

  log('\n' + '─'.repeat(56));
  log('✅ 工具链就绪：Python ' + out + ' + PyInstaller ' + pi);
  log('   位置：' + path.relative(ROOT, PYEXE));
  log('   下一步：node tools/build-exe.js');
  log('─'.repeat(56));
  log('\n产物兼容性：Windows 7 SP1 / 8 / 10 / 11（32 位与 64 位系统均可）');
  log('Win7 额外要求：需安装 KB2999226（通用 C 运行库 UCRT），');
  log('               否则 python38.dll 加载失败。一般装过 Chrome 的机器都有。');
})().catch((e) => fail(e.message || String(e)));
