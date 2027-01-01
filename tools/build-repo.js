/* ============================================================
 * build-repo.js —— 生成可直接开源的干净仓库目录
 *
 *   node tools/build-repo.js              # → gitee-repo/
 *   node tools/build-repo.js github-repo  # → github-repo/
 *
 * 与 build-publish.js 的区别：
 *   publish/    = 只要网页本身（用于在线托管 / 打进 exe）
 *   gitee-repo/ = 网页 + 构建脚本 + test/ 下的回归测试 + README/LICENSE/NOTICE，
 *                 用作开源仓库根目录
 *
 * 两者共用的安全处理：
 *   · 抹掉 js/xfyun.js 里内置的讯飞 API 凭据
 *   · 把 js/textbook-examples.js 换成空壳（教材入口已隐藏，
 *     且该文件含教材样例的 WiFi 名/密码与局域网 IP，不适合公开分发）
 *   · 不包含 参考资料/、积木规范/、node_modules/
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, process.argv[2] || 'gitee-repo');
const PUB = path.join(ROOT, 'publish');

/* 依赖 参考资料/ 的测试，开源仓库里跑不了，不带 */
const SKIP_TESTS = ['test-r45.js', 'test-r49.js'];

function run(cmd, args, opts) {
  execFileSync(cmd, args, Object.assign({ stdio: 'inherit', cwd: ROOT }, opts || {}));
}
function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
function copyDir(src, dst, filter) {
  if (!fs.existsSync(src)) return;
  fs.readdirSync(src).forEach(function (n) {
    const s = path.join(src, n), d = path.join(dst, n);
    const st = fs.statSync(s);
    if (st.isDirectory()) copyDir(s, d, filter);
    else if (!filter || filter(n)) copyFile(s, d);
  });
}

console.log('① 先生成发布用的干净网页 …');
if (!fs.existsSync(path.join(PUB, 'index.html'))) run(process.execPath, [path.join(__dirname, 'build-publish.js')]);

console.log('\n② 清理 ' + path.basename(OUT) + '/ …');
/* ⚠ 保留 .git：目标目录本身就是一个 git 仓库，
   整目录删掉会把提交历史一起清空（第一次就踩了这个坑）。
   只清内容，不动 .git。 */
/* 部分受管终端会拦截 Node 的删除调用（回收站进程超时）。已手工清空目录时可设
   MMAKE_SKIP_CLEAN=1 跳过清空；正常环境保持默认行为。 */
const SKIP_CLEAN = process.env.MMAKE_SKIP_CLEAN === '1';
if (fs.existsSync(OUT) && !SKIP_CLEAN) {
  fs.readdirSync(OUT).forEach(function (n) {
    if (n === '.git') return;
    try {
      fs.rmSync(path.join(OUT, n), { recursive: true, force: true });
    } catch (e) {
      throw new Error('清空 ' + path.basename(OUT) + '/' + n + ' 失败：' + e.message +
        '\n若运行环境拦截文件删除，请先手工清空该目录（保留 .git），再用 MMAKE_SKIP_CLEAN=1 运行本脚本。');
    }
  });
}
fs.mkdirSync(OUT, { recursive: true });

console.log('③ 拷贝网页运行时 …');
copyDir(PUB, OUT);
/* GitHub 网页端上传过一个空的公众号说明文件，两个镜像都保留占位，
   否则同步会把它从远端删掉。 */
const vendorNote = path.join(OUT, 'vendor', '公众号：i心灵空间.txt');
fs.mkdirSync(path.dirname(vendorNote), { recursive: true });
if (!fs.existsSync(vendorNote)) fs.writeFileSync(vendorNote, '');

console.log('④ 拷贝构建脚本与测试（回归测试收进 test/）…');
copyFile(path.join(ROOT, 'tools/build-publish.js'), path.join(OUT, 'tools/build-publish.js'));
copyFile(path.join(ROOT, 'tools/build-exe.js'), path.join(OUT, 'tools/build-exe.js'));
copyFile(path.join(ROOT, 'tools/build-repo.js'), path.join(OUT, 'tools/build-repo.js'));
copyFile(path.join(ROOT, 'tools/pack-web.js'), path.join(OUT, 'tools/pack-web.js'));
copyFile(path.join(ROOT, 'tools/make-icon.js'), path.join(OUT, 'tools/make-icon.js'));
copyFile(path.join(ROOT, 'tools/png-info.py'), path.join(OUT, 'tools/png-info.py'));
copyFile(path.join(ROOT, 'tools/pe-info.py'), path.join(OUT, 'tools/pe-info.py'));
copyFile(path.join(ROOT, 'tools/setup-py38.js'), path.join(OUT, 'tools/setup-py38.js'));
copyFile(path.join(ROOT, 'tools/exe/launcher.py'), path.join(OUT, 'tools/exe/launcher.py'));
copyFile(path.join(ROOT, 'tools/exe/pakcrypto.py'), path.join(OUT, 'tools/exe/pakcrypto.py'));
copyFile(path.join(ROOT, 'tools/exe/version-info.txt'), path.join(OUT, 'tools/exe/version-info.txt'));
/* ⚠ 不拷贝 tools/exe/_buildkey.py：那是打包时生成的一次性密钥 */

console.log('   logo 素材 …');
copyFile(path.join(ROOT, 'docs/logo/Mmake-source.png'), path.join(OUT, 'docs/logo/Mmake-source.png'));
copyFile(path.join(ROOT, 'docs/logo/Mmake.png'), path.join(OUT, 'docs/logo/Mmake.png'));
/* 第九十二轮：README 界面预览用的截图，必须随仓库一起分发，否则 GitHub 上图片会裂 */
['docs/shot-r90-stage.png', 'docs/shot-r85-cards.png',
  'docs/shot-r72-wire.png', 'docs/shot-r91-fan.png',
  /* 4.11.39（R94–R98）：心率血氧、3.0 3D / 2D 模型、贴板传感器弹窗 */
  'docs/shot-r96-heart-art.png', 'docs/shot-r97-board3-3d.png',
  'docs/shot-r98-board3-2d.png', 'docs/shot-r95-panel-dock.png',
  /* 第九十九轮：3.0 离线语音 AI / 全彩 TFT / 素材库彩图 */
  'docs/shot-r99-toolbox.png', 'docs/shot-r99-tft-color.png',
  'docs/shot-r99-color-image.png', 'docs/shot-r99-matlib-color.png',
  /* 第一百轮：舞台路灯 / LED 联动 */
  'docs/shot-r100-roadlamp-off.png', 'docs/shot-r100-roadlamp-on.png',
  'docs/shot-r100-library.png',
  /* 第一百零一轮：旧版 Chrome 弹窗兼容 */
  'docs/shot-r101-old-chrome.png', 'docs/shot-r101-new-variable.png',
  /* 第一百零二轮：3.0 彩屏白色文字不再被自动调色板染色 */
  'docs/shot-r102-white-5lines.png', 'docs/shot-r102-colors.png',
  'docs/shot-r102-board.png',
  /* 第一百零三轮：3.0 彩屏文字横线与高清渲染 */
  'docs/shot-r103-board3.png', 'docs/shot-r103-tft-text.png',
  /* 第一百零四轮：3.0 屏幕逻辑坐标 320×172 */
  'docs/shot-r104-tft-320x172.png', 'docs/shot-r104-board3.png',
  /* 第一百零五轮：空闲态板载灯默认关闭 */
  'docs/shot-r105-board3-off.png', 'docs/shot-r105-board3-on.png',
  'docs/shot-r105-photo-off.png',
  /* 第一百零六轮：素材库 UI + 官方 bluebit MP3 积木与扬声器仿真 */
  'docs/shot-r106-matlib.png', 'docs/shot-r106-blocks.png',
  'docs/shot-r106-mp3-card.png',
  /* 第一百零七轮：MP3 官方引脚列表 + 移除播放文件夹积木 */
  'docs/shot-r107-tx-pins.png', 'docs/shot-r107-mp3-toolbox.png',
  /* 第一百零八轮：真机状态回投（虚拟板与舞台同步 / 灯光灯带联动） */
  'docs/shot-r108-hw-cast-panel.png', 'docs/shot-r108-hw-cast-stage.png',
  'docs/shot-r108-hw-cast-board.png', 'docs/shot-r108-hw-cast-roadlamp.png'].forEach(function (rel) {
  copyFile(path.join(ROOT, rel), path.join(OUT, rel));
});
/* 真实浏览器校验（可选，需要 npx playwright install chromium） */
['browser-check-r50.js', 'browser-check-r52.js', 'browser-check-r57.js',
  'browser-check-r58.js', 'browser-check-r59.js', 'browser-check-r60.js',
  'browser-check-r61.js', 'browser-check-r62.js',
  'browser-check-r64.js', 'browser-check-r65.js',
  'browser-check-r66.js', 'browser-check-r68.js',
  'browser-check-r69.js', 'browser-check-r70.js',
  'browser-check-r71.js', 'browser-check-r72.js',
  'browser-check-r73.js', 'browser-check-r74.js',
  'browser-check-r75.js', 'browser-check-r76.js',
  'browser-check-r77.js',   'browser-check-r78.js',
  'browser-check-r79.js',
  'browser-check-r80.js',
  'browser-check-r81.js',
  'browser-check-r82.js',
  'browser-check-r83.js',
  'browser-check-r84.js',
  'browser-check-r85.js',
  'browser-check-r86.js',
  'browser-check-r87.js',
  'browser-check-r88.js',
  'browser-check-r89.js',
  'browser-check-r90.js',
  'browser-check-r91.js',
  'browser-check-r94.js', 'browser-check-r95.js',
  'browser-check-r96.js', 'browser-check-r97.js',
  'browser-check-r98.js', 'browser-check-r99.js',
  'browser-check-r100.js', 'browser-check-r101.js',
  'browser-check-r102.js', 'browser-check-r103.js',
  'browser-check-r104.js', 'browser-check-r105.js',
  'browser-check-r106.js', 'browser-check-r107.js',
  'browser-check-r108.js'].forEach(function (f) {
  const src = path.join(ROOT, 'tools', f);
  if (fs.existsSync(src)) copyFile(src, path.join(OUT, 'tools', f));
});
/* 一键跑全部测试 */
copyFile(path.join(ROOT, 'tools/run-tests.js'), path.join(OUT, 'tools/run-tests.js'));
/* 第七十轮：三个官方参考程序（水位 / 旋钮 / 有源蜂鸣器）很小且无凭据，
   带进仓库让 test-r70.js 的导入兼容测试在开源仓库里也能跑。 */
['水位传感器.mxml', '旋钮电位器.mxml', '有源蜂鸣器.mxml',
  '水位传感器.py', '旋钮电位器.py', '有源蜂鸣器.py'].forEach(function (f) {
  const src = path.join(ROOT, '参考资料', '参考', f);
  if (fs.existsSync(src)) copyFile(src, path.join(OUT, 'docs', 'reference', f));
});

/* 测试依赖的一张旧截图（test-r20.js 读取），一并带进仓库 */
copyFile(path.join(ROOT, 'tools', 'shots', 'r19-camera-card.png'),
  path.join(OUT, 'tools', 'shots', 'r19-camera-card.png'));

console.log('   文档与仓库元数据 …');
const TPL = path.join(ROOT, 'docs/repo-templates');
['README.md', 'LICENSE', 'NOTICE', 'THIRD-PARTY-LICENSES.md',
  '.gitignore', '.gitattributes', 'package.json'].forEach(function (f) {
  const src = path.join(TPL, f);
  if (!fs.existsSync(src)) { console.warn('   ⚠ 缺少模板 ' + f); return; }
  copyFile(src, path.join(OUT, f));
});

/* 4.11.39 起，回归测试统一放在仓库的 test/ 目录，根目录不再散落 test-r*.js。
   测试源文件里 `const ROOT = __dirname;` 指向自己所在目录，进 test/ 后必须改成
   仓库根，否则读不到 css/ js/ docs/ 等运行时文件。 */
const tests = fs.readdirSync(ROOT).filter(f => /^test-r\d+b?\.js$/.test(f) && SKIP_TESTS.indexOf(f) < 0);
tests.forEach(function (f) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8')
    .replace(/\bconst ROOT = __dirname;/g, "const ROOT = path.resolve(__dirname, '..');");
  const dst = path.join(OUT, 'test', f);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, src);
});
console.log('   测试 ' + tests.length + ' 个（test/ 目录），跳过 ' + SKIP_TESTS.join(' / '));

/* ---------- 校验 ----------
   ⚠ 不把密钥写死在这里：本脚本自己也会进开源仓库。
   运行时从源文件里抽出 DEFAULT_CREDS 的字符串，再查产物里有没有残留。 */
const SECRETS = (function () {
  const src = path.join(ROOT, 'js/xfyun.js');
  if (!fs.existsSync(src)) return [];
  const m = fs.readFileSync(src, 'utf8').match(/var DEFAULT_CREDS = \{[\s\S]*?\n  \};/);
  if (!m) return [];
  return Array.from(new Set((m[0].match(/'([^']{6,})'/g) || []).map(q => q.slice(1, -1))));
})();
let leak = [];
(function scan(rel) {
  const full = path.join(OUT, rel);
  if (fs.statSync(full).isDirectory()) {
    fs.readdirSync(full).forEach(n => scan(path.join(rel, n)));
    return;
  }
  if (!/\.(html|js|css|json|md|txt|py)$/i.test(rel)) return;
  const s = fs.readFileSync(full, 'utf8');
  SECRETS.forEach(k => { if (s.indexOf(k) >= 0) leak.push(rel); });
})('.');

let files = 0, bytes = 0;
(function walk(rel) {
  fs.readdirSync(path.join(OUT, rel)).forEach(function (n) {
    if (n === '.git') return;      /* 别把 git 对象算进源码体积 */
    const sub = path.join(rel, n);
    const st = fs.statSync(path.join(OUT, sub));
    if (st.isDirectory()) walk(sub);
    else { files++; bytes += st.size; }
  });
})('.');

console.log('\n✅ ' + path.basename(OUT) + '/ 生成完成：' + files + ' 个文件，' + (bytes / 1048576).toFixed(2) + ' MB');
if (leak.length) {
  console.error('❌ 凭据残留：' + leak.join(', '));
  process.exit(1);
}
console.log('✅ 凭据自检通过');
