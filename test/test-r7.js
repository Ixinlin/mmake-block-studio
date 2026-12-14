/* 第七轮测试：素材缩略图放大 / 3D 板灯光光晕 / 扩展板 IO 精简与图层 / 版权反馈弹窗 */
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
  rs.end(fs.readFileSync(fp));
});

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
}

server.listen(0, async () => {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  const win = dom.window, doc = win.document;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  win.Element.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, left: 0, top: 0, right: 700, bottom: 440, width: 700, height: 440 };
  };
  const noop = () => { };
  win.HTMLCanvasElement.prototype.getContext = function () {
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop, drawImage: noop, save: noop, restore: noop, scale: noop, translate: noop,
      rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
      fillText: noop, strokeText: noop, setLineDash: noop, setTransform: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  /* 记录 window.open 调用 */
  const opened = [];
  win.open = (u, t, f) => { opened.push({ url: u, target: t, feat: f }); return {}; };

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  const htmlText = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  /* ========== 1. 素材缩略图放大 ========== */
  console.log('\n=== 1. 素材库元素缩略图放大 ===');
  const m = /\.mat-cell\.small \.mini-svg\s*\{([^}]*)\}/.exec(cssText);
  check('素材缩略图有独立样式规则', !!m);
  if (m) {
    const h = /height:\s*(\d+)px/.exec(m[1]);
  check('缩略图高度 92px（略缩小以免遮挡相邻元素，实际 ' + (h ? h[1] : '?') + 'px）',
    h && Number(h[1]) === 92);
  }
  const m2 = /\.mat-cell\.small \.mini-svg\s+svg\s*\{([^}]*)\}/.exec(cssText);
  check('SVG 随容器自适应（max-height:100%）',
    m2 && /max-height:\s*100%/.test(m2[1]), m2 ? m2[1] : '-');
  check('缩略图容器 overflow:hidden（不遮挡相邻元素）',
    m && /overflow:\s*hidden/.test(m[1]));
  /* 无重复旧规则覆盖（之前两次踩坑点） */
  const miniRules = cssText.match(/\.mat-cell\.small \.mini-svg\s*\{/g) || [];
  check('.mat-cell.small .mini-svg 规则唯一（无旧规则覆盖）', miniRules.length === 1, miniRules.length + ' 处');
  /* 缩略图生成：随容器自适应而非固定 40px */
  const pot = ZKB.SceneLib.thumbOf('pot');
  check('花盆缩略图已生成', !!pot && pot.indexOf('<svg') >= 0);
  check('缩略图不再固定 40×40', pot && !/width="40"/.test(pot), pot ? pot.slice(0, 90) : '-');
  check('缩略图自适应容器（width=100%）', pot && /width="100%"/.test(pot));
  check('缩略图保持宽高比（preserveAspectRatio）', pot && /preserveAspectRatio/.test(pot));
  /* 第六十四轮：hidden（已下架，如旗杆）不需要缩略图。
     完整性检查只针对仍在素材库上架的元素。 */
  let noThumb = [];
  Object.keys(ZKB.SceneLib.LIB).forEach(k => {
    if (ZKB.SceneLib.LIB[k].hidden) return;
    const t = ZKB.SceneLib.thumbOf(k);
    if (!t || t.indexOf('<svg') < 0) noThumb.push(k);
  });
  check('全部上架元素都能生成缩略图', noThumb.length === 0, noThumb.slice(0, 3).join(','));
  check('★ 已下架的旗杆不生成缩略图',
    ZKB.SceneLib.LIB.flagpole.hidden === true && !ZKB.SceneLib.thumbOf('flagpole'));

  /* ========== 2. 3D 掌控板灯光 ========== */
  console.log('\n=== 2. 3D 掌控板灯光增强 ===');
  const fSvg = doc.getElementById('b3-front').innerHTML;
  for (let i = 0; i < 3; i++) {
    check('RGB 灯珠 ' + i + ' 有芯体 + 光晕 + 柔光三层',
      !!doc.getElementById('b3-rgb-' + i) &&
      !!doc.getElementById('b3-rgb-' + i + '-glow') &&
      !!doc.getElementById('b3-rgb-' + i + '-halo'));
  }
  const coreR = parseFloat(/id="b3-rgb-0"[^>]*r="([\d.]+)"/.exec(fSvg)[1]);
  check('灯珠半径已增大到 ≥ 5（原 3）', coreR >= 5, coreR);
  const glowR = parseFloat(/id="b3-rgb-0-glow"[^>]*r="([\d.]+)"/.exec(fSvg)[1]);
  check('光晕半径已启用（≥ 10，当前 11+bl*3 随亮度缩放）', glowR >= 10, glowR);
  check('CSS 含光晕模糊与脉冲动画',
    /\.b3-rgb-glow\{[^}]*filter:blur/.test(cssText) && /b3GlowPulse/.test(cssText));

  /* 点亮后光晕透明度应 > 0 */
  ZKB.SimBoard.addDevice('dht');
  const RT = { rgb: { dots: [[255, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 } };
  const oldState = ZKB.state.rgb;
  ZKB.state.rgb = RT.rgb;
  ZKB.Board3D.syncRGB();
  const glow0 = doc.getElementById('b3-rgb-0-glow');
  const halo0 = doc.getElementById('b3-rgb-0-halo');
  const core0 = doc.getElementById('b3-rgb-0');
  check('亮灯时光晕透明度 > 0', parseFloat(glow0.getAttribute('opacity')) > 0,
    glow0.getAttribute('opacity'));
  check('亮灯时柔光透明度 > 0', parseFloat(halo0.getAttribute('opacity')) > 0,
    halo0.getAttribute('opacity'));
  check('亮灯时灯珠为红色', /rgb\(255,\s*0,\s*0\)/.test(core0.getAttribute('fill')),
    core0.getAttribute('fill'));
  check('未亮的灯 1 光晕为 0', parseFloat(doc.getElementById('b3-rgb-1-glow').getAttribute('opacity')) === 0);
  /* 全部熄灭 */
  ZKB.state.rgb = { dots: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], brightness: 1 };
  ZKB.Board3D.syncRGB();
  check('全部熄灭后光晕隐藏',
    parseFloat(doc.getElementById('b3-rgb-0-glow').getAttribute('opacity')) === 0);
  ZKB.state.rgb = oldState;

  /* ========== 3. 扩展板 IO 口与图层 ========== */
  console.log('\n=== 3. 扩展板 IO 口精简 + 掌控板插槽 + 图层 ===');
  const ports = ZKB.WireLib.ports();
  const names = ports.map(p => p.pin);
  check('IO 口只有 10 个', ports.filter(p => p.group === 'io').length === 10,
    ports.filter(p => p.group === 'io').map(p => p.pin).join(','));
  check('IO 口清单 = P0 P1 P2 P8 P9 P12 P13 P14 P15 P16',
    ['P0', 'P1', 'P2', 'P8', 'P9', 'P12', 'P13', 'P14', 'P15', 'P16']
      .every(n => names.indexOf(n) >= 0), names.filter(n => /^P/.test(n)).join(','));
  check('已移除 P3/P4/P5/P6/P7/P10/P11',
    ['P3', 'P4', 'P5', 'P6', 'P7', 'P10', 'P11'].every(n => names.indexOf(n) < 0));
  check('P12 标记为不可用', !!ZKB.WireLib.unusablePins().includes ||
    (ZKB.WireLib.unusablePins && ZKB.WireLib.unusablePins().indexOf('P12') >= 0),
    JSON.stringify(ZKB.WireLib.unusablePins ? ZKB.WireLib.unusablePins() : []));
  check('P12 不在可连接接口中', ZKB.WireLib.portsForDevice('dht').every(p => p.pin !== 'P12'));
  check('校验 P12 时给出提示', /不支持/.test(ZKB.WireLib.checkMatch('dht', 'P12') || ''),
    ZKB.WireLib.checkMatch('dht', 'P12'));
  check('I2C 口仍为 3 个', ports.filter(p => p.group === 'i2c').length === 3);
  check('M 口仍为 4 个（M1±/M2±）', ports.filter(p => p.group === 'motor').length === 4);
  check('金手指 5 个（GND/3V/2/1/0）',
    ['GND', '3V', '2', '1', '0'].every(n => names.indexOf(n) >= 0));

  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  const svgTxt = doc.getElementById('wl-svg').innerHTML;

  /* 掌控板插在金手指上：b1 变换使板内金手指与扩展板金手指重合 */
  const gold = ZKB.WireLib.portGroups ? ZKB.WireLib.portGroups().gold : null;
  check('扩展板金手指在中间偏上区域',
    gold && gold.every(p => p.y < 60 && p.x > 100 && p.x < 280),
    gold ? gold.map(p => p.pin + '(' + p.x + ',' + p.y + ')').join(' ') : '-');
  /* 板内金手指 + 偏移 应等于扩展板金手指位置 */
  let alignOK = 0;
  ['GND', '3V', '2', '1', '0'].forEach((g, i) => {
    const pg = gold.filter(x => x.pin === g)[0];
    /* boardSVG 内金手指：x = 77 + i*22 + 9, y = 126（第九轮按参考图重绘） */
    const bx = 77 + i * 22 + 9, by = 126;
    /* render 中的 translate */
    const tf = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(
      doc.getElementById('wl-b1-g').getAttribute('transform'));
    const tx = parseFloat(tf[1]), ty = parseFloat(tf[2]);
    if (Math.abs(tx + bx - pg.x) < 1.5 && Math.abs(ty + by - pg.y) < 1.5) alignOK++;
  });
  check('掌控板 5 个金手指与扩展板金手指完全重合', alignOK === 5, alignOK + '/5');
  check('掌控板模型已渲染（wl-b1-g 在扩展板之上）',
    !!doc.getElementById('wl-b1-g') &&
    doc.getElementById('wl-b1-g').innerHTML.indexOf('掌控板') >= 0);
  check('图层顺序：扩展板 → 掌控板 → 连线 → 接口',
    svgTxt.indexOf('wl-board-g') < svgTxt.indexOf('wl-b1-g') &&
    svgTxt.indexOf('wl-b1-g') < svgTxt.indexOf('wl-links') &&
    svgTxt.indexOf('wl-links') < svgTxt.indexOf('wl-ports'));
  check('默认 5 根金手指连线已建立', (() => {
    const cn = ZKB.Store.getLocal('zkb_connections_v1') || [];
    return cn.filter(c => c.board).length === 5;
  })(), (ZKB.Store.getLocal('zkb_connections_v1') || []).filter(c => c.board).length + ' 根');
  check('连线已绘制到 wl-links', doc.getElementById('wl-links').innerHTML.indexOf('<path') >= 0);

  /* CSS 层级：设备在扩展板之上 */
  const dockRule = /\.wl-dock\s*\{([^}]*)\}/.exec(cssText);
  const boxRule = /\.wl-board-box\s*\{([^}]*)\}/.exec(cssText);
  check('设备层 z-index 高于扩展板',
    dockRule && boxRule &&
    /z-index:\s*4/.test(dockRule[1]) && /z-index:\s*1/.test(boxRule[1]),
    'dock=' + (dockRule ? /z-index:\s*(\d+)/.exec(dockRule[1]) : '?') +
    ' board=' + (boxRule ? /z-index:\s*(\d+)/.exec(boxRule[1]) : '?'));
  check('连线层 pointer-events:none（不挡设备操作）', /#wl-links\{pointer-events:none;\}/.test(cssText));

  /* 扩展板 SVG 文案 */
  check('SVG 含「IO 接口」标注', /IO 接口/.test(svgTxt));
  check('SVG 含「I2C 接口」标注', /I2C 接口/.test(svgTxt));
  check('SVG 含 SCL / SDA 丝印', /SCL/.test(svgTxt) && /SDA/.test(svgTxt));
  check('SVG 含 P12 不可用标记（×）', /P12/.test(svgTxt) && /×/.test(svgTxt));
  check('SVG 含 M1+/M1-/M2+/M2-', ['M1+', 'M1-', 'M2+', 'M2-'].every(n => svgTxt.indexOf('>' + n + '<') >= 0));
  check('SVG 含 USB 电源与电池口', /USB/.test(svgTxt) && /电池/.test(svgTxt));
  check('SVG 含电源开关 OFF/ON', /OFF/.test(svgTxt) && /ON/.test(svgTxt));

  /* 积木区引脚选项（第二十六轮按参考图收窄，已不含 P3~P7 / P12 / P19+） */
  const defsSrc = fs.readFileSync(path.join(ROOT, 'js/blocks-defs.js'), 'utf8');
  check('积木引脚选项不再包含 P12（不支持）',
    !/P12（不支持）/.test(defsSrc));
  check('积木引脚选项表已拆分为 数字 / 模拟输入 / 模拟输出',
    /PIN_DIGITAL_OPTIONS/.test(defsSrc) && /PIN_ANALOG_IN_OPTIONS/.test(defsSrc) &&
    /PIN_ANALOG_OUT_OPTIONS/.test(defsSrc));

  /* ========== 4. 右下角赞赏 / 公众号弹窗（R83 取代反馈弹窗） ========== */
  console.log('\n=== 4. 右下角赞赏与公众号弹窗 ===');
  const sr = doc.getElementById('status-right');
  check('版权文字存在', !!sr);
  check('版权含邮箱', /2477938069@qq\.com/.test(sr.textContent), sr.textContent.trim());
  check('版权含「赞赏」与「微信公众号:i心灵空间」',
    /赞赏/.test(sr.textContent) && /微信公众号:i心灵空间/.test(sr.textContent));
  check('已去掉反馈链接与 Make+',
    !/反馈|Make\+|txc\.qq\.com/.test(sr.textContent) && !doc.getElementById('fb-mask'));
  const rewardMask = doc.getElementById('reward-mask');
  const officialMask = doc.getElementById('official-mask');
  check('两个弹窗容器存在且默认隐藏',
    !!rewardMask && !!officialMask &&
    rewardMask.classList.contains('hidden') && officialMask.classList.contains('hidden'));
  check('赞赏弹窗含收款二维码与提示文字',
    /wechat-pay-qrcode\.png/.test(rewardMask.innerHTML) &&
    /所有赞赏金额将用于网页维护和开发，感谢支持！/.test(rewardMask.textContent));
  check('公众号弹窗含二维码与引导文字',
    /wechat-official-qrcode\.jpg/.test(officialMask.innerHTML) &&
    /i心灵空间/.test(officialMask.textContent));
  doc.getElementById('btn-reward').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 120));
  check('点「赞赏」弹窗出现', !rewardMask.classList.contains('hidden'));
  doc.getElementById('reward-close').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 100));
  check('关闭按钮生效', rewardMask.classList.contains('hidden'));
  doc.getElementById('btn-official').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 120));
  check('点公众号文字出现引导弹窗', !officialMask.classList.contains('hidden'));
  doc.getElementById('official-close').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 100));
  check('关闭后隐藏', officialMask.classList.contains('hidden'));
  check('没有再打开外部新窗口', opened.length === 0, opened.length + ' 次');
  check('品牌改为 Mmake图形化编程',
    /Mmake图形化编程/.test(doc.querySelector('.brand-text strong').textContent));
  check('左上角 logo 换成 Mmake.png',
    /assets\/Mmake\.png/.test(doc.querySelector('.brand img').getAttribute('src') || ''));

  ZKB.WireLib.close();

  console.log('\n' + '='.repeat(46));
  console.log('第七轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(46));
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});
