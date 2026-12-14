/* ============================================================
 * 第五十六轮测试：exe 兼容 Windows 7 / 8 / 10 / 11
 *
 *   A. 构建工具链（Python 3.8 32 位 + PyInstaller 5.13.2）
 *   B. pe-info.py 自身的判定是否靠谱
 *   C. 产物的 PE 头与依赖（32 位？子系统版本？有没有 Win10 专属 API？）
 *   D. 启动器针对 Win7 的浏览器探测与提示
 *   E. build-exe.js 会挑对解释器、并在用错版本时报警
 *
 * 为什么必须换工具链（这轮的核心结论）：
 *   Python 3.9+ 的 python3x.dll 依赖 api-ms-win-core-path-l1-1-0.dll，
 *   这个 API Set 是 **Windows 10 才引入** 的，Win7 上 DLL 加载直接失败，
 *   而且是"无解"的——不是装个补丁能解决的。PyInstaller 6.0+ 也随之
 *   放弃 Win7/8。所以兼容 Win7 的配方只能是：
 *       Python 3.8（官方支持 Win7 的最后一版，且打 **32 位**，
 *                  32 位 exe 在 32/64 位系统上都跑得起来）
 *     + PyInstaller 5.13.2
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const EXE_DIR = path.join(ROOT, 'tools', 'exe');
const PYEXE = path.join(ROOT, 'build', 'py38', 'python', 'python.exe');
const EXE = path.join(ROOT, 'dist', 'Mmake.exe');

let pass = 0, fail = 0, skipped = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : ''));
  }
}
function skip(name, why) { skipped++; console.log('  ○ ' + name + '（跳过：' + why + '）'); }
function section(t) { console.log('\n【' + t + '】'); }

/* 用 tools/pe-info.py 解析 PE 头，返回结构化结果 */
function peInfo(file) {
  const py = fs.existsSync(PYEXE) ? PYEXE : 'python';
  const out = execFileSync(py, [path.join(ROOT, 'tools', 'pe-info.py'), file],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const g = (re) => { const m = out.match(re); return m ? m[1].trim() : null; };
  return {
    raw: out,
    machine: g(/CPU 架构\s*:\s*(0x[0-9a-f]+)/i),
    peClass: g(/PE 类型\s*:\s*(.+)/),
    subsystem: g(/子系统\s*:\s*(\d+)/),
    subver: g(/子系统版本:\s*([\d.]+)/),
    win7ok: /Win7 可运行：是/.test(out),
    corePath: /api-ms-win-core-path/.test(out),
    ucrt: /KB2999226/.test(out),
  };
}

console.log('第五十六轮：exe 兼容 Windows 7 / 8 / 10 / 11');

/* ============================================ A. 构建工具链 */
section('A. 构建工具链');

check('tools/setup-py38.js 存在（一键搭工具链）',
  fs.existsSync(path.join(ROOT, 'tools', 'setup-py38.js')));

const hasPy38 = fs.existsSync(PYEXE);
if (!hasPy38) skip('Python 3.8 32 位工具链检查', '未准备，先跑 node tools/setup-py38.js');

if (hasPy38) {
  const info = execFileSync(PYEXE, ['-c',
    'import sys,platform;print("%d.%d.%d"%sys.version_info[:3], platform.architecture()[0])'
  ], { encoding: 'utf8' }).trim().split(/\s+/);
  check('工具链是 Python 3.8.x（支持 Win7 的最后一版）',
    /^3\.8\./.test(info[0]), info[0]);
  check('工具链是 32 位（32 位 exe 在 32/64 位 Windows 上都能跑）',
    info[1] === '32bit', info[1]);

  const pth = fs.readFileSync(path.join(ROOT, 'build/py38/python/python38._pth'), 'utf8');
  check('python38._pth 打开了 site 模块（否则 pip 装的包找不到）',
    /^\s*import site\s*$/m.test(pth));

  let pi = '';
  try { pi = execFileSync(PYEXE, ['-m', 'PyInstaller', '--version'], { encoding: 'utf8' }).trim(); }
  catch (e) { pi = ''; }
  check('PyInstaller 是 5.13.2（最后一个支持 Win7 的版本）', pi === '5.13.2', pi || '未安装');

  const bl = path.join(ROOT, 'build/py38/python/Lib/site-packages/PyInstaller/bootloader');
  const dirs = fs.existsSync(bl) ? fs.readdirSync(bl) : [];
  check('引导器是 32 位的（Windows-32bit-*）',
    dirs.some((d) => d.indexOf('32bit') >= 0), dirs.join(','));
}

/* ============================================ B. pe-info.py */
section('B. pe-info.py 判定能力');

check('tools/pe-info.py 存在', fs.existsSync(path.join(ROOT, 'tools', 'pe-info.py')));

/* 造两个"已知答案"的样本：一个 32 位老引导器（Win7 可用），
   一个 64 位新 DLL（含 Win10 专属 API），验证工具说得对不对 */
const BL32 = path.join(ROOT, 'build/py38/python/Lib/site-packages/PyInstaller/bootloader');
let bl32 = null;
if (fs.existsSync(BL32)) {
  for (const d of fs.readdirSync(BL32)) {
    if (d.indexOf('32bit') >= 0) {
      const p = path.join(BL32, d, 'runw.exe');
      if (fs.existsSync(p)) { bl32 = p; break; }
    }
  }
}
if (bl32) {
  const r = peInfo(bl32);
  check('能识别 32 位引导器：machine = 0x014c', r.machine === '0x014c', r.machine);
  check('能识别 32 位引导器：子系统版本 ≤ 6.01 → Win7 可运行', r.win7ok, r.subver);
} else {
  skip('32 位引导器样本', '工具链未准备');
}

/* 系统里的 64 位 Python 3.13 的 DLL，应该被判定为"Win7 跑不了" */
const dll313 = (function () {
  const cands = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs/Python/Python313/python313.dll'),
    'C:/Python313/python313.dll',
  ];
  for (const c of cands) if (c && fs.existsSync(c)) return c;
  try {
    const where = execFileSync('where', ['python'], { encoding: 'utf8' }).trim();
    const first = where.split(/\r?\n/)[0].trim();
    const dll = path.join(path.dirname(first), 'python313.dll');
    return fs.existsSync(dll) ? dll : null;
  } catch (e) { return null; }
})();
if (dll313) {
  const r = peInfo(dll313);
  check('能识别 64 位 Python 3.13 DLL：machine = 0x8664', r.machine === '0x8664', r.machine);
  check('能识别它依赖 api-ms-win-core-path → 判定 Win7 不可用', r.corePath, r.raw.slice(0, 80));
} else {
  skip('64 位 Python 3.13 DLL 样本', '本机没找到');
}

/* ============================================ C. 产物兼容性 */
section('C. 打包产物兼容性');

if (fs.existsSync(EXE)) check('dist/Mmake.exe 已生成', true);
else skip('dist/Mmake.exe 构建产物检查', '开源仓库不含构建产物');
if (fs.existsSync(EXE)) {
  const r = peInfo(EXE);
  check('exe 是 32 位（0x014c，32/64 位 Windows 通用）', r.machine === '0x014c', r.machine);
  check('exe 是 PE32 格式', /PE32（32 位）/.test(r.peClass), r.peClass);
  check('exe 是 GUI 子系统（不弹黑框控制台）', r.subsystem === '2', r.subsystem);
  check('exe 子系统版本 ≤ 6.01 → Win7 加载器能接受', r.win7ok, r.subver);

  const b = fs.readFileSync(EXE);
  check('打进去的是 python38.dll', b.includes(Buffer.from('python38.dll')));
  check('没有 python313.dll', !b.includes(Buffer.from('python313.dll')));
  check('★ 不依赖 api-ms-win-core-path（Win10 专属，有的话 Win7 必挂）',
    !b.includes(Buffer.from('api-ms-win-core-path')));
  check('依赖 UCRT（api-ms-win-crt-*，Win7 装 KB2999226 即可）',
    b.includes(Buffer.from('api-ms-win-crt-')));
  check('exe 体积合理（5~40 MB）',
    b.length / 1048576 > 5 && b.length / 1048576 < 40,
    (b.length / 1048576).toFixed(1) + ' MB');
}

/* ============================================ D. 启动器 */
section('D. 启动器对 Win7 的处理');

const launcher = fs.readFileSync(path.join(EXE_DIR, 'launcher.py'), 'utf8');
check('能识别 Windows 版本（windows_version）', launcher.includes('def windows_version'));
check('先查注册表 App Paths 找浏览器（装在非默认目录也找得到）',
  launcher.includes('winreg') && launcher.includes('App Paths'));
check('兜底找国产 Chromium 浏览器（Win7 上常见：360/QQ/搜狗）',
  launcher.includes('360ChromeX') && launcher.includes('QQBrowser')
  && launcher.includes('SogouExplorer'));
check('提示文案区分 Win7 与 Win10/11',
  launcher.includes('browser_advice') && /major < 10/.test(launcher));
check('Win7 提示里说明了 Chrome 109 是最后一版', launcher.includes('109'));

if (hasPy38) {
  /* 真正用 Python 3.8 编译一遍，比"看代码"靠谱 */
  let ok = true, err = '';
  try {
    execFileSync(PYEXE, ['-m', 'py_compile',
      path.join(EXE_DIR, 'launcher.py'), path.join(EXE_DIR, 'pakcrypto.py')],
      { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { ok = false; err = String(e.stderr || e.message).slice(0, 200); }
  check('launcher.py / pakcrypto.py 在 Python 3.8 下能编译', ok, err);

  let imp = true, ierr = '';
  try {
    execFileSync(PYEXE, ['-c',
      'import sys;sys.path.insert(0,r"' + EXE_DIR + '");import launcher,pakcrypto'],
      { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { imp = false; ierr = String(e.stderr || e.message).slice(0, 200); }
  check('launcher / pakcrypto 在 Python 3.8 下能导入运行', imp, ierr);

  /* 浏览器提示文案：模拟 Win7 与 Win10 两种情况 */
  const advice = execFileSync(PYEXE, ['-c',
    'import sys;sys.path.insert(0,r"' + EXE_DIR + '");' +
    'import launcher;\n' +
    'launcher.windows_version = lambda: (6, 1)\n' +
    'print("WIN7::" + launcher.browser_advice())\n' +
    'launcher.windows_version = lambda: (10, 0)\n' +
    'print("WIN10::" + launcher.browser_advice())\n'
  ], { encoding: 'utf8' });
  const w7 = advice.split('WIN10::')[0].replace('WIN7::', '');
  const w10 = advice.split('WIN10::')[1] || '';
  check('Win7 提示会推荐 Chrome 109 或国产 Chromium 浏览器',
    w7.includes('109') && (w7.includes('360') || w7.includes('QQ')));
  check('Win10/11 提示会推荐装 Edge / Chrome',
    w10.includes('Edge') && w10.includes('Chrome'));
  check('两种提示都说明了 WebSerial / Firefox 不行',
    w7.includes('WebSerial') && w10.includes('WebSerial'));
} else {
  skip('Python 3.8 下的实际编译与运行', '工具链未准备');
}

/* ============================================ E. 构建脚本 */
section('E. 构建脚本');

const builder = fs.readFileSync(path.join(ROOT, 'tools', 'build-exe.js'), 'utf8');
check('build-exe.js 会优先挑 build/py38 里的 Python 3.8',
  builder.includes("build', 'py38'") && builder.includes('pickPython'));
check('build-exe.js 会校验解释器版本（< 3.9 才能上 Win7）',
  builder.includes('describePython') && builder.includes("'3.9'"));
check('用了错版本会给出醒目警告而不是无声打包',
  builder.includes('跑不了 Windows 7') && builder.includes('api-ms-win-core-path'));
check('打包后自动跑 pe-info.py 做兼容性自检',
  builder.includes('pe-info.py') && builder.includes('兼容性自检'));
check('支持用环境变量 PYTHON38 指定其它解释器', builder.includes('PYTHON38'));

const setup = fs.readFileSync(path.join(ROOT, 'tools', 'setup-py38.js'), 'utf8');
check('setup-py38.js 用嵌入式包（免安装、免管理员、不污染 PATH）',
  setup.includes('embed-win32.zip'));
check('setup-py38.js 锁了 PyInstaller 5.13.2', setup.includes('pyinstaller==5.13.2'));

/* ============================================ 汇总 */
console.log('\n' + '─'.repeat(52));
console.log('第五十六轮：通过 ' + pass + ' 项，失败 ' + fail + ' 项'
  + (skipped ? '，跳过 ' + skipped + ' 项' : ''));
process.exit(fail ? 1 : 0);
