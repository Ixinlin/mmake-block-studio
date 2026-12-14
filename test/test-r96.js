/* ============================================================
 * 第九十六轮测试：拓展库心率血氧模块重绘大矢量图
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
  console.log('第九十六轮：拓展库心率血氧模块矢量图重绘');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(fp)] || 'text/plain'
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const Z = dom.window.ZKB, doc = dom.window.document;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    dev: src('js/devices.js'), app: src('js/app.js'), css: src('css/style.css'),
    board3d: src('js/board3d.js'), html: src('index.html'),
    exe: src('tools/build-exe.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 矢量图本体 ============ */
  section('A. 新绘制的大矢量图');
  const art = Z.deviceArt('heartRate', 112, 64);
  check('★ ZKB.deviceArt 已注册', typeof Z.deviceArt === 'function' && has(art, '<svg'));
  check('★ 只给心率血氧模块提供大图，其他设备不受影响',
    Z.deviceArt('dht', 112, 64) === '' && Z.deviceArt('heartRate__1', 112, 64) === art.replace('heartRate__1', 'heartRate'));
  check('★ 用 160×96 大画布，支持自定义尺寸',
    has(art, 'viewBox="0 0 160 96"') && has(art, 'width="112" height="64"'));
  check('★ 保留产品图的浅蓝底 + 细网格背景',
    has(art, 'fill="#eaf3ff"') && has(art, 'stroke="#d5e5f7"'));
  check('★ 画出黑色外壳与红色底边（渐变）',
    has(art, 'url(#zkhr-case)') && has(art, 'url(#zkhr-edge)') &&
    has(art, 'id="zkhr-case"') && has(art, 'id="zkhr-edge"'));
  check('★ 感应窗含红光 / 红外 LED 发光点',
    has(art, 'url(#zkhr-glow)') && has(art, 'fill="#ff5252"') && has(art, 'fill="#b64a52"') &&
    (art.match(/<circle/g) || []).length >= 6);
  check('★ 画出心率波形与 SpO₂ / BPM 标记',
    /M52 42h9l4-8 6 16 5-8h13l3-6 4 12 3-6h16/.test(art) &&
    has(art, 'SpO₂') && has(art, 'BPM') && has(art, 'MAX30102 · I²C'));
  check('★ 下方 I2C 4Pin 金手指与 VCC/GND/SDA/SCL 标注齐全',
    (art.match(/fill="#c9a23c"/g) || []).length === 1 &&
    (art.match(/<rect x="36" y="72"/g) || []).length === 1 &&
    ['VCC', 'GND', 'SDA', 'SCL'].every(t => has(art, '>' + t + '</text>')));
  check('★ SVG 有 aria-label，屏幕阅读器可识别',
    has(art, 'role="img"') && has(art, 'aria-label="心率血氧模块 MAX30102 矢量图"'));

  /* ============ B. 接入拓展库 ============ */
  section('B. 拓展库卡片优先显示矢量图');
  check('★ heartRate 设备元信息带 art 标记，产品图保留作兜底',
    !!(Z.deviceMeta('heartRate') || {}).art &&
    (Z.deviceMeta('heartRate') || {}).photo === 'assets/heart-rate-module.png' &&
    has(S.dev, "photo: 'assets/heart-rate-module.png', art: true"));
  check('★ 产品图文件仍在（art 不可用时的兜底）',
    fs.existsSync(path.join(ROOT, 'assets/heart-rate-module.png')));
  check('★ app.js 先判 art 再判 photo 再判 SVG 图标',
    has(S.app, 'd.art && ZKB.deviceArt ? ZKB.deviceArt(d.id, 112, 64)') &&
    S.app.indexOf('d.art && ZKB.deviceArt') < S.app.indexOf("d.photo ? '<img class=\"ext-photo\""));
  check('★ CSS 增加 .ext-art 且保持 64px 图标位',
    has(S.css, '.ext-art{display:block; max-width:100%; height:64px;'));

  /* 运行时：真的渲染到拓展库网格（先打开拓展库弹窗） */
  doc.getElementById('btn-ext-lib').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 200));
  const grid = doc.getElementById('ext-grid');
  const card = grid ? grid.querySelector('.ext-card[data-add="heartRate"]') : null;
  check('★ 拓展库生成心率血氧模块卡片', !!card);
  check('★ 卡片里是大矢量图而不是 <img> 产品图',
    !!card && !!card.querySelector('svg.ext-art') && !card.querySelector('img.ext-photo'));
  check('★ 卡片矢量图尺寸为 112×64',
    !!card && card.querySelector('svg.ext-art').getAttribute('width') === '112' &&
    card.querySelector('svg.ext-art').getAttribute('height') === '64');

  /* ============ C. 不影响其他位置 ============ */
  section('C. 其他位置保持不变');
  check('★ 硬件连线的心率矢量图仍独立存在',
    has(S.board3d, 'MODELS.heartRate = {') && !!Z.devMeta3D.heartRate &&
    has(Z.devMeta3D.heartRate.thumb(), '<svg'));
  check('★ 小图标 ICONS.heartRate 仍可生成', has(Z.deviceIcon('heartRate', 56), '<svg'));
  check('★ 设备元信息 / 接线口未变',
    has(S.dev, "id: 'heartRate', name: '心率血氧模块'") &&
    has(src('js/wirelib.js'), "heartRate: 'i2c'"));

  /* ============ D. 版本与打包 ============ */
  section('D. 版本与打包');
  check('★ 缓存版本升到 20261213y',
    !has(S.html, '?v=20261213x') && (S.html.match(/\?v=20261213y/g) || []).length >= 30);
  check('★ EXE 版本仍与 4.11.36 对齐', has(S.exe, "const APP_VERSION = '1.1.36.0';"));
  check('★ assets 仍随 publish 一起打包', has(src('tools/build-publish.js'), "copyDir('assets')"));

  console.log('\n第九十六轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  dom.window.close();
  await new Promise(r => server.close(r));
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
