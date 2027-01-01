/* ============================================================
 * 第一百零三轮测试：掌控板 3.0 彩屏汉字横线丢失
 *
 * 根因：3.0 沿用 2.0 单色 OLED 的 image-rendering:pixelated + 256×128
 *       低密度画布 + 细字体，经 3D 倾斜 / 不同 DPI 缩放做最近邻重采样时，
 *       细横笔画会被整行丢掉（「好」看成「女了」），只在部分电脑上出现。
 * 修复：3.0 用 384×192（3 倍）画布、平滑缩放、粗字重与宽中文回退栈、
 *       同色描边，并把自动调色板行带对齐到真实 12px 行高。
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
  console.log('第一百零三轮：3.0 全彩 TFT 文字横线与显示效果');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain'
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2200));

  const Z = dom.window.ZKB;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    engine: src('js/sim-engine.js'), b3: src('js/board3d.js'),
    css: src('css/style.css'), html: src('index.html'),
    repo: src('tools/build-repo.js'), check: src('tools/browser-check-r103.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 高分辨率虚拟屏 ============ */
  section('A. 3.0 彩屏 3 倍物理画布');
  check('★ 新增 oledScale / isTft3，3.0 走 3 倍、2.0 走 2 倍',
    has(S.engine, 'function oledScale()') && has(S.engine, 'function isTft3()') &&
    has(S.engine, "ZKB.SimBoard.getMainBoard() === 'mpython3') return SCREEN3.scale") &&
    has(S.engine, 'return SCREEN2.scale;'));
  check('★ init 按倍数设置画布尺寸与变换',
    has(S.engine, 'this.cv.width = 128 * this.scale; this.cv.height = 64 * this.scale;') &&
    has(S.engine, 'this.ctx.setTransform(this.sx, 0, 0, this.sy, 0, 0)'));
  /* 第一百零四轮：物理画布仍 384×192，但逻辑坐标随主控切换 */
  check('★ 逻辑坐标随主控切换（2.0 128×64 / 3.0 320×172）',
    has(S.engine, "var SCREEN2 = { w: 128, h: 64, line5: 12, line4: 16, font: 10, scale: 2 };") &&
    has(S.engine, "var SCREEN3 = { w: 320, h: 172, line5: 34, line4: 43, font: 25, scale: 3 };") &&
    has(S.engine, 'this.W = spec.w; this.H = spec.h;') &&
    has(S.engine, 'this.sx = this.cv.width / this.W;'));
  check('★ 导出 scale() 便于排查显示问题',
    has(S.engine, 'scale: function () { oled.init(); return oled.scale; }') &&
    typeof Z.SimEngine.oled.scale === 'function');

  /* ============ B. 字体与笔画加粗 ============ */
  section('B. 中文字体回退栈与横笔画保底');
  ['Microsoft YaHei', 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans CJK SC',
    'Source Han Sans SC', 'WenQuanYi Micro Hei', 'SimHei', 'sans-serif'].forEach(f =>
    check('★ 字体栈含 ' + f, has(S.engine.FONTS || S.engine, f)));
  check('★ 字号按逻辑坐标换算（3.0 25px / 2.0 10px），3.0 仍用粗字重',
    has(S.engine, "(tft ? screenSpec().font : (chinese ? 10 : 9))") &&
    has(S.engine, "c.font = (tft ? 'bold ' : '')"));
  check('★ 3.0 用同色细描边补粗横笔画（描边按 sx 换回逻辑像素）',
    has(S.engine, 'if (tft) {') && has(S.engine, 'c.lineWidth = 0.34 / this.sx;') &&
    has(S.engine, "c.lineJoin = 'round';") && has(S.engine, 'c.strokeText(str, tx, ty);'));
  check('★ 注释写明「好」看成「女了」的根因',
    has(S.engine, '细横粗竖') || has(S.css, '「好」看成「女了」'));

  /* ============ C. 缩放与行带对齐 ============ */
  section('C. 平滑缩放与调色板行带');
  check('★ 3.0 3D 模型彩屏改为 auto 平滑缩放',
    /\.b3-scene\.model3 \.b3-oled\{[^}]*image-rendering:auto;/.test(S.css));
  check('★ 3.0 官方产品图彩屏同样改为 auto',
    /\.zk-board3 \.b3-oled\{[^}]*image-rendering:auto;/.test(S.css));
  check('★ 2.0 单色 OLED 仍保留 pixelated 像素画风格',
    /\.b3-oled\{[^}]*image-rendering:pixelated;/.test(S.css));
  check('★ 自动调色板行带按当前逻辑行高对齐（2.0 12px / 3.0 34px）',
    has(S.b3, 'var band = Math.min(4, Math.floor(y * spec.h / (h * spec.line5)));') &&
    has(S.b3, 'ZKB.SimEngine.oled.spec()'));
  check('★ 显式颜色模式与彩图直通优先级未被破坏',
    has(S.b3, 'var explicit = !!(ZKB.state && ZKB.state.tftColorMode);') &&
    has(S.b3, 'if (explicit) continue;') &&
    has(S.b3, 'if (ZKB.state && ZKB.state.colorImageMode) return;'));

  /* ============ D. 浏览器校验、版本与登记 ============ */
  section('D. 真浏览器校验、版本与构建登记');
  check('★ R103 校验检查 384×192 画布与平滑缩放',
    has(S.check, "setup.size[0] === 384") && has(S.check, "setup.rendering === 'auto'"));
  check('★ R103 校验用真实积木 + 缩小采样场景逐行验证横线',
    has(S.check, "ws.newBlock('zk_tft_text_line')") && has(S.check, "good.holes === 0") &&
    has(S.check, "style.width = '300px'"));
  check('★ R103 校验与旧渲染对照、并确认 2.0 不受影响',
    has(S.check, 'old.sum * 1.4') && has(S.check, "old2.rendering === 'pixelated'"));
  check('★ 缓存版本升到 20270101a',
    has(S.html, '?v=20270101a') && !has(S.html, '?v=20261224a') &&
    (S.html.match(/\?v=20270101a/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R103 浏览器校验', has(S.repo, 'browser-check-r103.js'));
  check('★ 仓库同步脚本登记 R103 截图',
    ['shot-r103-board3.png', 'shot-r103-tft-text.png'].every(f => has(S.repo, f)));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
