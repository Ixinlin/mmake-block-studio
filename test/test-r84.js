/* ============================================================
 * 第八十四轮测试：左上角 logo 圆角矩形卡片
 *   · 青绿渐变外框 + 白色圆角内芯、高光、投影、hover 反馈
 *   · 手机端尺寸收敛、不溢出顶栏
 *   · 品牌文字与 logo 资源保持不变
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 380) : '')); }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第八十四轮：左上角 logo 圆角矩形美化');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const win = dom.window, doc = win.document;
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const q = (sel) => doc.querySelector(sel);

  /* ================= A. DOM 结构 ================= */
  section('A. 圆角矩形卡片结构');
  check('★ logo 外层新增 .brand-logo-box 圆角卡片',
    !!q('.brand .brand-logo-box'));
  check('★ 卡片是 span 且直接包住 img',
    q('.brand-logo-box').tagName.toLowerCase() === 'span' &&
    q('.brand-logo-box > img') === q('.brand img'));
  check('★ 图片仍是 assets/Mmake.png，alt 为 Mmake',
    /src="assets\/Mmake\.png"/.test(q('.brand img').outerHTML) &&
    q('.brand img').getAttribute('alt') === 'Mmake');
  check('★ 品牌文字未被改动',
    q('.brand-text strong').textContent === 'Mmake图形化编程' &&
    /个人学习版/.test(q('.brand-text span').textContent));
  check('★ 页面标题仍是 Mmake图形化编程', /<title>Mmake图形化编程/.test(html));
  check('★ logo 资源文件存在', fs.existsSync(path.join(ROOT, 'assets', 'Mmake.png')));

  /* ================= B. 卡片样式 ================= */
  section('B. 圆角矩形视觉样式');
  const boxRule = (css.match(/\.brand-logo-box\{[^}]*\}/) || [''])[0];
  const imgRule = (css.match(/\.brand-logo\{[^}]*\}/) || [''])[0];
  check('★ 卡片是 40×40 的圆角矩形（radius 12px）',
    /width:40px;\s*height:40px/.test(boxRule) && /border-radius:12px/.test(boxRule));
  check('★ 卡片为 flex 居中并有内边距，形成描边感',
    /display:inline-flex/.test(boxRule) && /align-items:center/.test(boxRule) &&
    /justify-content:center/.test(boxRule) && /padding:2px/.test(boxRule));
  check('★ 卡片用品牌青绿渐变背景',
    /background:linear-gradient\(145deg,#2ad0b6/.test(boxRule) &&
    /#0f9d8e/.test(boxRule) && /#0b7a9a/.test(boxRule));
  check('★ 卡片有投影 + 细亮边，深色顶栏上更有层次',
    /box-shadow:0 2px 8px rgba\(0,0,0,\.30\)/.test(boxRule) &&
    /rgba\(255,255,255,\.14\)/.test(boxRule));
  check('★ 卡片顶部有高光伪元素',
    /\.brand-logo-box::after\{/.test(css) &&
    /linear-gradient\(160deg,rgba\(255,255,255,\.38\)/.test(css));
  check('★ hover 有抬起 / 提亮 / 加深投影反馈',
    /\.brand-logo-box:hover\{/.test(css) &&
    /transform:translateY\(-1px\)/.test(css) && /brightness\(1\.07\)/.test(css));
  check('★ 卡片 overflow:hidden 保证圆角裁切',
    /overflow:hidden/.test(boxRule));
  check('★ 内芯图片为白色圆角，与外框形成双层圆角矩形',
    /border-radius:9px/.test(imgRule) && /background:#fff/.test(imgRule) &&
    /object-fit:contain/.test(imgRule) && /width:100%;\s*height:100%/.test(imgRule));
  check('★ 旧方形 34px 硬编码已移除',
    !/\.brand-logo\{width:34px; height:34px/.test(css));

  /* ================= C. 手机端与兼容性 ================= */
  section('C. 手机端与旧结构清理');
  const m900 = (css.match(/@media \(max-width:900px\)\{[^@]*?\.corner-pop\{width:210px;\}/s) || [''])[0];
  check('★ 900px 断点卡片缩为 32px / radius 10px',
    /\.brand-logo-box\{width:32px; height:32px; border-radius:10px;\}/.test(m900) &&
    /\.brand-logo\{border-radius:8px;\}/.test(m900));
  check('★ 旧 svg logo 的手机端规则已清理', !/\.brand svg\{width:22px/.test(css));
  check('★ 品牌区仍保留 flex 排列与文字样式',
    /\.brand\{display:flex; align-items:center; gap:8px/.test(css) &&
    /\.brand-text strong\{font-size:15px/.test(css));
  check('★ 顶栏高度 52px，40px 卡片可容纳',
    /--topbar-h:\s*52px/.test(css));
  check('★ 圆角卡片不影响 SIoT / 赞赏等悬浮层',
    /\.iot-brand\{/.test(css) && /\.corner-pop\{/.test(css));
  check('★ CSS 大括号配对正常',
    (css.match(/\{/g) || []).length === (css.match(/\}/g) || []).length);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
