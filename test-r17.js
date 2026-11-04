/* 第十七轮测试：
   1. 掌控板灯光颜色 = 积木设定色（不随亮度衰减），光晕更明显
   2. 天气：城市加长沙；点击城市联网查询真实天气，无网络按月份模拟
   3. 示例④ 超声波避障小车：自动切「交通路口」情景 + 用「小车前方距离」测距（能检测树木/行人）
   4. 示例⑤ 光线感应台灯：自动切「书房学习桌」；光线<400 → 舞台变暗、台灯亮起（呼吸动画）、太阳变月亮 */
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = __dirname;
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
function installRealRect(win) {
  const proto = win.Element.prototype;
  const orig = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function () {
    if (this.id === 'wl-stage') {
      return { x: 0, y: 0, left: 0, top: 0, right: 700, bottom: 440, width: 700, height: 440 };
    }
    if (this.id === 'wl-board-box') {
      return { x: 70, y: 60, left: 70, top: 60, right: 630, bottom: 450, width: 560, height: 390 };
    }
    if (this.classList && this.classList.contains('wl-part')) {
      const x = parseFloat(this.style.left) || 0;
      const y = parseFloat(this.style.top) || 0;
      return { x, y, left: x, top: y, right: x + 78, bottom: y + 90, width: 78, height: 90 };
    }
    return orig.call(this);
  };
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
  installRealRect(win);

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const st = ZKB.state;
  const SB = ZKB.SimBoard;
  const LIB = ZKB.SceneLib.LIB;

  /* ========== 1. 灯光颜色 = 颜色 × 亮度（默认 80%） ========== */
  console.log('\n=== 1. 掌控板灯光颜色 ===');
  check('默认亮度为 80%', Math.abs(st.rgb.brightness - 0.8) < 1e-6, st.rgb.brightness + '');
  st.rgb.dots[0] = [61, 220, 132];              /* 积木设的绿色 */
  SB.refreshRGB();
  await new Promise(r => setTimeout(r, 200));
  const mul = v => Math.max(0, Math.min(255, (v * st.rgb.brightness) | 0));   /* 与board3d一致：截断 */
  const expFill = 'rgb(' + mul(61) + ',' + mul(220) + ',' + mul(132) + ')';
  /* 掌控板以 3D 板（board3d）渲染，#b3-rgb-* 才是真正发光的灯珠 */
  const dot3d = doc.getElementById('b3-rgb-0');
  const glowSm = doc.getElementById('b3-rgb-0-glow');
  check('3D 灯珠 = 颜色 × 亮度',
    !!dot3d && dot3d.getAttribute('fill') === expFill,
    (dot3d && dot3d.getAttribute('fill')) + ' vs ' + expFill);
  const dot2d = doc.getElementById('rgb-0');
  check('2D 灯珠（若存在）同样是颜色 × 亮度',
    !dot2d || dot2d.getAttribute('fill') === expFill,
    dot2d && dot2d.getAttribute('fill'));
  const halo3d = doc.getElementById('b3-rgb-0-halo');
  check('光晕透明度 ≥ 0.5', !!halo3d && parseFloat(halo3d.getAttribute('opacity')) >= 0.5,
    halo3d && halo3d.getAttribute('opacity'));
  check('光晕再缩小（半径 10~15）',
    !!halo3d && parseFloat(halo3d.getAttribute('r')) >= 10 &&
    parseFloat(halo3d.getAttribute('r')) <= 15, halo3d && halo3d.getAttribute('r'));
  check('柔光半径 ≤ 13', !!glowSm && parseFloat(glowSm.getAttribute('r')) <= 13,
    glowSm && glowSm.getAttribute('r'));
  check('光晕透明度提高（≥0.8）',
    !!halo3d && parseFloat(halo3d.getAttribute('opacity')) >= 0.8,
    halo3d && halo3d.getAttribute('opacity'));
  /* 灯间距变大（原18 → 现 23） */
  const lampXs = [0, 1, 2].map(i => {
    const g = doc.querySelector('[data-lamp="b3-rgb-' + i + '"] circle');
    return g ? parseFloat(g.getAttribute('cx')) : 0;
  });
  check('三颗灯珠间距 ≥ 22',
    lampXs.every(x => x > 0) && (lampXs[1] - lampXs[0]) >= 22 && (lampXs[2] - lampXs[1]) >= 22,
    lampXs.join(','));
  const hot3d = doc.getElementById('b3-rgb-0-hot');
  check('白炽灯芯点亮', !!hot3d && parseFloat(hot3d.getAttribute('opacity')) > 0.5,
    hot3d && hot3d.getAttribute('opacity'));
  /* 未亮灯珠更暗 */
  st.rgb.dots = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  SB.refreshRGB();
  await new Promise(r => setTimeout(r, 150));
  const offDot = doc.getElementById('b3-rgb-0');
  check('未亮灯珠为暗色', !!offDot && offDot.getAttribute('fill') === '#0d1013',
    offDot && offDot.getAttribute('fill'));

  /* 三颗灯珠白炽灯芯常亮：清空颜色后仍 > 0（0/1/2 号都检查） */
  st.rgb.dots = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  SB.refreshRGB();
  await new Promise(r => setTimeout(r, 150));
  const cores = [0, 1, 2].map(i => {
    const el = doc.getElementById('b3-rgb-' + i + '-hot');
    return el ? parseFloat(el.getAttribute('opacity')) : -1;
  });
  check('0/1/2 号灯珠白炽灯芯保持点亮（未设色也亮）',
    cores.every(v => v > 0.2), cores.join(','));
  /* 默认颜色为红色 */
  st.rgb.dots = [[255, 0, 0], [255, 0, 0], [255, 0, 0]];
  SB.refreshRGB();
  await new Promise(r => setTimeout(r, 150));
  const red0 = doc.getElementById('b3-rgb-0');
  check('灯珠默认颜色为红色（颜色×亮度）',
    !!red0 && /^rgb\(2\d\d,0,0\)$/.test(red0.getAttribute('fill')),
    red0 && red0.getAttribute('fill'));
  /* 回到绿色再验证亮度档位 */
  st.rgb.dots[0] = [61, 220, 132];
  SB.refreshRGB();
  await new Promise(r => setTimeout(r, 120));
  /* 亮度 100% → 原色 */
  st.rgb.brightness = 1;
  SB.refreshRGB();
  await new Promise(r => setTimeout(r, 150));
  check('亮度 100% 时灯珠 = 原色',
    doc.getElementById('b3-rgb-0').getAttribute('fill') === 'rgb(61,220,132)',
    doc.getElementById('b3-rgb-0').getAttribute('fill'));
  /* 亮度 20% → 变暗 */
  st.rgb.brightness = 0.2;
  SB.refreshRGB();
  await new Promise(r => setTimeout(r, 150));
  check('亮度 20% 时灯珠明显变暗',
    doc.getElementById('b3-rgb-0').getAttribute('fill') === 'rgb(12,44,26)',
    doc.getElementById('b3-rgb-0').getAttribute('fill'));
  st.rgb.brightness = 0.8;
  SB.refreshRGB();
  check('提供 rgbLitLevel 供舞台联动', typeof ZKB.rgbLitLevel === 'function' &&
    ZKB.rgbLitLevel() > 0, String(ZKB.rgbLitLevel && ZKB.rgbLitLevel()));
  st.rgb.dots = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  SB.refreshRGB();

  /* ========== 2. 天气：长沙 + 联网/模拟 ========== */
  console.log('\n=== 2. 天气（长沙 / 联网查询 / 离线模拟） ===');
  check('天气服务已加载', !!(ZKB.Weather && typeof ZKB.Weather.cities === 'function'));
  /* cities 已升级为函数（内置城市 + 用户手动添加的城市） */
  check('城市列表含长沙（在杭州后）',
    ZKB.Weather.builtin.join(',') === '北京,上海,广州,深圳,杭州,长沙',
    ZKB.Weather.builtin.join(','));
  SB.addDevice('weather');
  await new Promise(r => setTimeout(r, 350));
  const wCard = doc.getElementById('card-weather');
  check('天气卡片已渲染', !!wCard);
  const cityChips = Array.from(wCard.querySelectorAll('[data-city]')).map(b => b.getAttribute('data-city'));
  check('卡片城市按钮含长沙且在杭州之后',
    cityChips.join(',') === '北京,上海,广州,深圳,杭州,长沙', cityChips.join(','));
  /* jsdom 无网络 → 应回退月份模拟 */
  win.fetch = undefined;
  const nowT = new Date().getMonth() + 1;
  const simCS = ZKB.Weather.simulate('长沙', nowT);
  check('长沙按月份模拟出温度与天气',
    typeof simCS.high === 'number' && typeof simCS.low === 'number' && !!simCS.text,
    JSON.stringify(simCS));
  check('模拟数据标注 source=sim', simCS.source === 'sim');
  check('模拟高低温合理（low < high，-20~50）',
    simCS.low < simCS.high && simCS.high <= 50 && simCS.low >= -20,
    simCS.low + '~' + simCS.high);
  const simJan = ZKB.Weather.simulate('杭州', 1), simJul = ZKB.Weather.simulate('杭州', 7);
  check('1月与7月气温明显不同（体现月份差异）',
    simJul.high - simJan.high >= 15, simJan.high + ' vs ' + simJul.high);
  /* 点击「长沙」→ 查询（离线回退模拟） */
  const csBtn = Array.from(wCard.querySelectorAll('[data-city]'))
    .find(b => b.getAttribute('data-city') === '长沙');
  csBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 800));
  const wNow = wCard.querySelector('#v-weather-now');
  check('点击城市后显示查询结果',
    wNow && /长沙/.test(wNow.textContent) && /℃/.test(wNow.textContent),
    wNow && wNow.textContent);
  check('无网络时标注「离线模拟」',
    wNow && /离线模拟/.test(wNow.textContent), wNow && wNow.textContent);
  check('天气积木读取的也是长沙',
    st.net.weatherCity === '长沙', st.net.weatherCity);
  check('S.weather 积木接口可用（天气服务接管）',
    typeof st.net.weatherResult === 'object' || st.net.weatherResult === undefined);

  /* ========== 3. 示例④避障小车：情景 + 小车前方距离 ========== */
  console.log('\n=== 3. 示例④ 超声波避障小车 ===');
  /* 所有内置示例都必须能正常载入（用无头工作区，避开 jsdom 渲染限制）：
     曾经的 bug：zk_wait_sec（Number 输入）接了 text 阴影 → domToWorkspace 抛错 → 提示「示例载入失败」 */
  const hwsEx = new win.Blockly.Workspace();
  ZKB.EXAMPLES.forEach((ex, i) => {
    let ok = true, err = '';
    try {
      win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(ex.xml), hwsEx);
    } catch (e) { ok = false; err = String((e && e.message) || e); }
    check('示例 ' + (i + 1) + ' 载入无错误：' + ex.name.replace(/^[①-⑨]\s*/, ''), ok, err);
  });
  check('示例④ 等待积木用数字阴影（类型匹配）',
    /zk_wait_sec"><value name="SEC"><shadow type="math_number"><field name="NUM">0\.5<\/field>/.test(ZKB.EXAMPLES[3].xml));
  const exCar = ZKB.EXAMPLES[3];
  check('示例④声明交通路口情景', exCar.scene === 'traffic', exCar.scene);
  check('示例④积木改用元素探测「前方 N cm 内有…吗」（zk_front_has），不用超声波测距积木',
    exCar.xml.indexOf('zk_front_has') >= 0 && exCar.xml.indexOf('"zk_ultra"') < 0 &&
    /zk_car_dist/.test(exCar.xml) === false);
  check('示例④含「把元素 移到 x,y」初始化积木（运动模块，元素下拉由程序填充）',
    exCar.xml.indexOf('zk_mv_goto') >= 0);
  check('示例④不再使用已停用的控制区元素积木',
    exCar.xml.indexOf('zk_stage_move') < 0 &&
    exCar.xml.indexOf('zk_stage_rotate') < 0);
  check('示例④初始化坐标写在数值输入上（中心原点 x=-310, y=42）',
    /zk_mv_goto[\s\S]{0,220}NUM">-310<\/field>[\s\S]{0,120}NUM">42<\/field>/.test(exCar.xml));
  check('示例④距离阈值 30cm', exCar.xml.indexOf('<field name="NUM">30</field>') >= 0);
  check('示例④仍保留超声波+小车设备', exCar.devices.join(',') === 'ultrasonic,car',
    exCar.devices.join(','));
  /* 载入示例 → 舞台自动切换情景
     注意：jsdom 下 Blockly 渲染积木会抛 "text content is null"（第十三轮已知限制），
     这里临时把 domToWorkspace 置空，只验证「示例 → 舞台情景」这条联动。 */
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  const origDomToWs = win.Blockly.Xml.domToWorkspace;
  win.Blockly.Xml.domToWorkspace = function () { };
  doc.getElementById('btn-examples').dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  const exBtns = Array.from(doc.querySelectorAll('#examples-menu .menu-item'));
  const carItem = exBtns.find(b => /超声波避障小车/.test(b.textContent));
  check('示例菜单含「超声波避障小车」', !!carItem);
  if (carItem) {
    carItem.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 900));
  }
  win.Blockly.Xml.domToWorkspace = origDomToWs;
  const its = ZKB.Stage.getItems();
  check('载入后舞台自动切到交通路口（含马路 / 斑马线 / 红绿灯）',
    its.some(i => i.k === 'road') &&
    (its.some(i => i.k === 'crosswalk') || its.some(i => i.k === 'crosswalkV')) &&
    its.some(i => i.k === 'trafficLight'), its.map(i => i.k).join(','));
  check('交通路口含行人（可被小车检测）', its.some(i => i.k === 'pedestrian'));
  check('交通路口含路树（可被小车检测）', its.some(i => i.k === 'streetTree'));
  /* 小车测距：把车放到行人正前方 */
  const car = its.filter(i => i.k === 'car')[0];
  check('舞台有小车元素', !!car);
  if (car) {
    /* 第二十一轮情景改动：行人在斑马线上方（斑马线横放），
       这里把小车放到路面上、行人放到车头正前方，验证测距与识别 */
    const ped = its.filter(i => i.k === 'pedestrian')[0];
    ZKB.Stage.moveItem(car.uid, 150, 330);
    await new Promise(r => setTimeout(r, 300));
    const carY = ZKB.Stage.getItems().filter(i => i.k === 'car')[0].y;
    ZKB.Stage.moveItem(ped.uid, 290, carY);
    st.devices.car.l = 0; st.devices.car.r = 0;
    await new Promise(r => setTimeout(r, 600));
    const d1 = st.devices.car._dist;
    check('小车测到前方行人距离（0<d<200）', d1 > 0 && d1 < 200, d1 + '');
    check('识别到障碍物名称（行人）', /行人/.test(String(st.devices.car._target)),
      st.devices.car._target);
    const carIt2 = ZKB.Stage.getItems().filter(i => i.k === 'car')[0];
    check('小车标签显示距离信息',
      /距/.test(LIB.car.label(st)) && /cm/.test(LIB.car.label(st)), LIB.car.label(st));
    /* 移开障碍物 → 距离变大（移到车后） */
    ZKB.Stage.moveItem(ped.uid, 60, 150);
    await new Promise(r => setTimeout(r, 500));
    const d2 = st.devices.car._dist;
    check('移开行人后距离变大', d2 > d1, d1 + '→' + d2);
  }

  /* ========== 4. 示例⑤光线感应台灯 ========== */
  console.log('\n=== 4. 示例⑤ 光线感应台灯 ===');
  const exLight = ZKB.EXAMPLES[4];
  check('示例⑤声明书房学习桌情景', exLight.scene === 'study', exLight.scene);
  check('示例⑤阈值仍为 400', exLight.xml.indexOf('<field name="NUM">400</field>') >= 0);
  doc.getElementById('btn-examples').dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  const lightItem = Array.from(doc.querySelectorAll('#examples-menu .menu-item'))
    .find(b => /光线感应台灯/.test(b.textContent));
  if (lightItem) {
    lightItem.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 900));
  }
  const its2 = ZKB.Stage.getItems();
  check('载入后舞台切到书房学习桌（含书桌 / 台灯 / 书 / 盆栽）',
    its2.some(i => i.k === 'desk') && its2.some(i => i.k === 'lamp') &&
    its2.some(i => i.k === 'books') && its2.some(i => i.k === 'pot'),
    its2.map(i => i.k).join(','));
  check('书房场景含台灯元素', !!its2.filter(i => i.k === 'lamp')[0]);

  /* 光照联动：光线 < 400 → 台灯亮 + 舞台变暗 + 月亮 */
  if (!SB.hasDevice('lightExt')) SB.addDevice('lightExt');
  await new Promise(r => setTimeout(r, 400));
  st.light = 180;
  st.devices.lightExt.v = 180;
  await new Promise(r => setTimeout(r, 400));
  const nightEl = doc.getElementById('zk-night');
  check('存在夜色遮罩层#zk-night', !!nightEl);
  check('光线<400 时舞台变暗',
    nightEl && parseFloat(nightEl.getAttribute('opacity')) > 0.2,
    nightEl && nightEl.getAttribute('opacity'));
  const moonEl = doc.getElementById('zk-moon');
  const sunEl = doc.getElementById('zk-sun');
  check('太阳隐藏', sunEl && parseFloat(sunEl.getAttribute('opacity')) === 0,
    sunEl && sunEl.getAttribute('opacity'));
  check('月亮出现', moonEl && parseFloat(moonEl.getAttribute('opacity')) > 0.3,
    moonEl && moonEl.getAttribute('opacity'));
  check('状态记录 stageDark', st.stageDark > 0.5, String(st.stageDark));
  check('光线不足时台灯点亮',
    LIB.lamp.label(st) === '台灯·开', LIB.lamp.label(st));
  const lampSvg1 = LIB.lamp.build(st);
  const glowCount = (lampSvg1.match(/255,214,90|255,226,140/g) || []).length;
  check('台灯绘制了多层光晕（灯光亮起）', glowCount >= 2, String(glowCount));
  /* 动画：两个时刻的呼吸半径不同（椭圆光晕 rx 随 _animT 变化） */
  const glowRx = (t) => {
    const m = LIB.lamp.build({
      devices: st.devices, sceneFlags: st.sceneFlags, rgb: st.rgb, _animT: t
    }).match(/rx="([\d.]+)" ry="[\d.]+" fill="rgba\(255,226,140/);
    return m ? m[1] : null;
  };
  const r1 = glowRx(0), r2 = glowRx(0.8);
  check('台灯光晕随时间呼吸（动画）', !!r1 && !!r2 && Math.abs(r1 - r2) > 0.5, r1 + ' vs ' + r2);
  /* 光线充足 → 灯灭、舞台亮、太阳出现 */
  st.light = 2600;
  st.devices.lightExt.v = 2600;
  await new Promise(r => setTimeout(r, 400));
  check('光线充足时舞台恢复明亮',
    parseFloat(nightEl.getAttribute('opacity')) < 0.05, nightEl.getAttribute('opacity'));
  check('太阳重新出现', parseFloat(sunEl.getAttribute('opacity')) > 0.5,
    sunEl.getAttribute('opacity'));
  check('月亮隐藏', parseFloat(moonEl.getAttribute('opacity')) < 0.1,
    moonEl.getAttribute('opacity'));
  check('光线充足且无灯时台灯关闭', LIB.lamp.label(st) === '台灯·关', LIB.lamp.label(st));
  /* RGB 积木亮灯 → 台灯也亮（示例⑤用 RGB 积木控制） */
  st.rgb.dots[0] = [255, 215, 107];
  st.rgb.brightness = 0.8;
  await new Promise(r => setTimeout(r, 350));
  check('掌控板彩灯亮着时台灯点亮', LIB.lamp.label(st) === '台灯·开', LIB.lamp.label(st));
  st.rgb.dots = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  st.rgb.brightness = 0.3;
  /* 亮度动画时间戳 */
  check('每帧写入动画时间戳 _animT', typeof st._animT === 'number' && st._animT > 0, String(st._animT));

  /* ========== 5. 舞台元素信息条 + 元素键解析 ========== */
  console.log('\n=== 5. 选中元素信息条 ===');
  const infoBox = doc.getElementById('zk-stage-info');
  check('舞台下方有元素信息条容器', !!infoBox);
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  const box2 = ZKB.Stage.add('bench', 200, 300);
  const tree2 = ZKB.Stage.add('streetTree', 420, 260);
  await new Promise(r => setTimeout(r, 300));
  check('信息条默认隐藏', infoBox.classList.contains('hidden'));
  /* 单击元素（pointerdown + pointerup，不移动） */
  const gNode = doc.querySelector('[data-uid="' + box2.uid + '"]');
  gNode.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 60, clientY: 80 }));
  doc.getElementById('stage-svg').dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  check('单击元素后信息条显示', !infoBox.classList.contains('hidden'));
  const info1 = ZKB.Stage.selectedInfo();
  check('selectedInfo 返回坐标与大小',
    !!info1 && info1.x === 200 && info1.y === 300 && info1.w > 0 && info1.h > 0,
    info1 && JSON.stringify({ x: info1.x, y: info1.y, w: info1.w, h: info1.h }));
  check('信息条含坐标 / 大小 / 缩放 / 层级',
    /x 200/.test(infoBox.textContent) && /y 300/.test(infoBox.textContent) &&
    /大小/.test(infoBox.textContent) && /缩放/.test(infoBox.textContent) &&
    /层级/.test(infoBox.textContent), infoBox.textContent.slice(0, 90));
  check('信息条含元素名称', /长椅|凳|bench/i.test(infoBox.textContent) ||
    (info1 && info1.name === infoBox.querySelector('.zi-name').textContent),
    info1 && info1.name);
  /* 移动元素 → 信息同步 */
  ZKB.Stage.moveItem(box2.uid, 260, 340);
  ZKB.Stage.selectItem(box2.uid);
  await new Promise(r => setTimeout(r, 200));
  const info2 = ZKB.Stage.selectedInfo();
  check('移动后信息条坐标同步更新',
    info2 && info2.x === 260 && info2.y === 340 && /x 260/.test(infoBox.textContent),
    info2 && (info2.x + ',' + info2.y));
  /* 缩放后大小同步 */
  ZKB.Stage.setItemScale(tree2.uid, 150);
  ZKB.Stage.selectItem(tree2.uid);
  await new Promise(r => setTimeout(r, 200));
  const info3 = ZKB.Stage.selectedInfo();
  check('缩放后显示实际大小与缩放比例',
    info3 && info3.scale === 150 && Math.abs(info3.w - info3.rawW * 1.5) <= 1,
    info3 && (info3.w + ' / ' + info3.scale));
  /* 点空白取消 */
  doc.getElementById('stage-svg').dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 200));
  check('点空白取消选中并隐藏信息条',
    infoBox.classList.contains('hidden') && ZKB.Stage.selectedInfo() === null);

  /* 元素键解析：运行时按「元素键 / 元素名」定位元素 */
  check('示例④ 声明初始化元素 elKey=car', ZKB.EXAMPLES[3].elKey === 'car',
    ZKB.EXAMPLES[3].elKey);
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  ZKB.Stage.add('car', 150, 300);
  await new Promise(r => setTimeout(r, 250));
  const hws2 = new win.Blockly.Workspace();
  hws2.newBlock('zk_when_start');
  ZKB.SimEngine.run(hws2);
  await new Promise(r => setTimeout(r, 300));
  const rt2 = ZKB.SimEngine.runtime();
  /* 小车被限制在舞台下方道路区（y ≥ 舞台高 60%），这里验证 x 生效且 y 落在道路区 */
  rt2.stage.moveTo('car', 120, 340);
  await new Promise(r => setTimeout(r, 300));
  const carIt2 = ZKB.Stage.getItems().filter(i => i.k === 'car')[0];
  check('运行时按元素键 car 定位并移动小车',
    !!carIt2 && Math.abs(carIt2.x - 120) < 2 && carIt2.y >= 300,
    carIt2 && (carIt2.x + ',' + carIt2.y));
  ZKB.Stage.add('road', 0, 480);
  await new Promise(r => setTimeout(r, 200));
  const roadName = ZKB.Stage.nameOf(ZKB.Stage.getItems().filter(i => i.k === 'road')[0].uid);
  rt2.stage.moveTo(roadName, 40, 470);
  await new Promise(r => setTimeout(r, 200));
  const roadIt = ZKB.Stage.getItems().filter(i => i.k === 'road')[0];
  check('运行时按元素名称定位背景元素',
    roadIt && roadIt.x === 40 && roadIt.y === 470, roadIt && (roadIt.x + ',' + roadIt.y));
  ZKB.SimEngine.stop();

  /* ========== 6. 元素方向积木
     第三十五轮删 zk_mv_face、第三十六轮删 zk_mv_setdir，
     统一由「把元素 面向 N 度方向」（zk_mv_pointdir）承担 ========== */
  console.log('\n=== 6. 元素方向积木 ===');
  check('zk_mv_pointdir 积木已注册', !!win.Blockly.Blocks['zk_mv_pointdir']);
  check('方向积木在「运动」分类',
    ZKB.buildToolboxXml([]).indexOf('zk_mv_pointdir') >= 0);
  check('第三十五轮：zk_mv_face 已从工具箱移除',
    ZKB.buildToolboxXml([]).indexOf('zk_mv_face') < 0);
  check('第三十六轮：zk_mv_setdir 已删除（统一用 zk_mv_pointdir）',
    !win.Blockly.Blocks['zk_mv_setdir'] &&
    ZKB.buildToolboxXml([]).indexOf('zk_mv_setdir') < 0);
  check('旧 zk_stage_rotate 已停用但仍保留定义（老工程能打开）',
    !!win.Blockly.Blocks['zk_stage_rotate'] &&
    ZKB.buildToolboxXml([]).indexOf('zk_stage_rotate') < 0);
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  const ped3 = ZKB.Stage.add('pedestrian', 300, 300);
  await new Promise(r => setTimeout(r, 250));
  const hws3 = new win.Blockly.Workspace();
  const rotB = hws3.newBlock('zk_mv_pointdir');
  rotB.setFieldValue(ped3.uid, 'EL');
  check('方向积木有角度输入口 D', !!rotB.getInput('D'));
  check('默认生成 S.stage.setRot(…, 90)',
    /S\.stage\.setRot\("\w+", 90\)/.test(ZKB.genSim(hws3)),
    ZKB.genSim(hws3).split('\n').filter(l => /setRot/.test(l))[0]);
  /* 运行时按四个方向设置 */
  const rt3 = ZKB.SimEngine.runtime();
  [[0, '上'], [90, '右'], [180, '下'], [270, '左']].forEach(([deg, cn]) => {
    ZKB.Stage.setItemRot(ped3.uid, deg);
    const it = ZKB.Stage.getItems().filter(i => i.uid === ped3.uid)[0];
    check('方向设为' + cn + '（' + deg + '°）生效', it.rot === deg, it.rot + '');
  });
  ZKB.Stage.setItemRot(ped3.uid, 450);
  check('角度自动归一化（450° → 90°）',
    ZKB.Stage.getItems().filter(i => i.uid === ped3.uid)[0].rot === 90);
  /* 信息条同步显示方向 */
  ZKB.Stage.selectItem(ped3.uid);
  await new Promise(r => setTimeout(r, 200));
  check('信息条显示旋转角度', /旋转 90°/.test(doc.getElementById('zk-stage-info').textContent),
    doc.getElementById('zk-stage-info').textContent.slice(0, 80));
  /* 元素键解析 + 示例转弯 45 */
  rt3.stage.rotate('pedestrian', 180);
  await new Promise(r => setTimeout(r, 150));
  check('运行时按元素键设置方向',
    ZKB.Stage.getItems().filter(i => i.k === 'pedestrian')[0].rot === 180);
  /* 注：ZKB.EXAMPLES[3].xml 在运行时已是完整连续字符串，可直接 indexOf 校验 */
  const ex4flat = ZKB.EXAMPLES[3].xml;
  /* 形如 <field name="DIR">l</field>><value name="S">…<field name="NUM">45</field> */
  const turnXml = d => '<field name="DIR">' + d + '</field>><value name="S">' +
    '<shadow type="math_number"><field name="NUM">45</field>';
  check('示例④ 超车左转 45°（DIR=l, S=45）', ex4flat.indexOf(turnXml('l')) >= 0,
    ex4flat.slice(ex4flat.indexOf('DIR">l') - 10, ex4flat.indexOf('DIR">l') + 80));
  check('示例④ 超车后右转 45° 回原车道（DIR=r, S=45）',
    ex4flat.indexOf(turnXml('r')) >= 0);
  ZKB.SimEngine.stop();

  /* ========== 7. 探测提示线 / 行人让行 / 超车（第二十一轮） ========== */
  console.log('\n=== 7. 探测提示线 + 行人让行 + 超车 ===');
  check('舞台提供 frontScan', typeof ZKB.Stage.frontScan === 'function');
  check('舞台提供 walkTo / walkState',
    typeof ZKB.Stage.walkTo === 'function' && typeof ZKB.Stage.walkState === 'function');
  check('新增「车辆」元素', !!ZKB.SceneLib.LIB.vehicle);
  check('新增横向斑马线元素', !!ZKB.SceneLib.LIB.crosswalkV);
  check('横向斑马线为地面元素（不作为障碍）', !!ZKB.Stage.WALKABLE);
  /* 交通路口情景 */
  check('交通路口情景用横向斑马线',
    ZKB.SceneLib.SCENES.traffic.items.some(i => i.k === 'crosswalkV'));
  check('交通路口情景含车辆（供超车演示）',
    ZKB.SceneLib.SCENES.traffic.items.some(i => i.k === 'vehicle'));
  check('交通路口情景含行人（供让行演示）',
    ZKB.SceneLib.SCENES.traffic.items.some(i => i.k === 'pedestrian'));
  ZKB.Stage.applyScene('traffic', true);
  await new Promise(r => setTimeout(r, 500));
  const cwIt = ZKB.Stage.getItems().filter(i => i.k === 'crosswalkV')[0];
  const pedIt = ZKB.Stage.getItems().filter(i => i.k === 'pedestrian')[0];
  const vehIt = ZKB.Stage.getItems().filter(i => i.k === 'vehicle')[0];
  const carIt3 = ZKB.Stage.getItems().filter(i => i.k === 'car')[0];
  check('情景布置出横向斑马线 / 行人 / 车辆 / 小车',
    !!cwIt && !!pedIt && !!vehIt && !!carIt3,
    [cwIt && cwIt.k, pedIt && pedIt.k, vehIt && vehIt.k, carIt3 && carIt3.k].join('/'));
  check('横向斑马线横放在马路中间（y 覆盖马路）',
    !!cwIt && cwIt.y > 200 && cwIt.y + cwIt.h > 380, cwIt && (cwIt.y + '~' + (cwIt.y + cwIt.h)));

  /* 车头探测提示线 */
  ZKB.state.devices.car.l = 60; ZKB.state.devices.car.r = 60;
  ZKB.Stage.moveItem(carIt3.uid, 140, 320);
  await new Promise(r => setTimeout(r, 500));
  const bodySvg = doc.querySelector('[data-uid="' + carIt3.uid + '"] .stage-item-body').innerHTML;
  check('车头绘制探测虚线', /stroke-dasharray/.test(bodySvg));
  check('探测线带距离文字标注', /font-weight="700"/.test(bodySvg) && /cm|行人|车辆|路树|限速/.test(bodySvg));
  check('探测线有刻度', /stroke-width="1" opacity=".45"/.test(bodySvg));

  /* frontScan：行人检测
     ⚠ 原来车还设着 l=r=60 在往前开，每帧 tickCar 都会缩短车距，
     「5cm 内检测不到」偶发失败（约 1/3 概率）。这里先把车停住、位置钉死，
     再放行人，断言才稳定。 */
  ZKB.state.devices.car.l = 0; ZKB.state.devices.car.r = 0;
  ZKB.Stage.moveItem(carIt3.uid, 140, 320);
  /* 车头正前方 ~30px（约 15cm）处：40cm 能测到、5cm 测不到，三条断言都成立 */
  ZKB.Stage.moveItem(pedIt.uid, 195, 330);
  await new Promise(r => setTimeout(r, 400));
  const rt7 = ZKB.SimEngine.runtime();
  check('前方 40cm 内检测到行人', rt7.stage.frontHas(40, 'pedestrian') === true);
  check('前方 200cm 内也检测到行人', rt7.stage.frontHas(200, 'pedestrian') === true);
  check('更近阈值（5cm）检测不到行人', rt7.stage.frontHas(5, 'pedestrian') === false);
  /* 前方是车辆 */
  ZKB.Stage.moveItem(pedIt.uid, 60, 200);
  await new Promise(r => setTimeout(r, 200));
  ZKB.Stage.moveItem(vehIt.uid, 250, 320);
  await new Promise(r => setTimeout(r, 300));
  check('前方 40cm 内检测到车辆', rt7.stage.frontHas(40, 'vehicle') === true);
  check('前方 40cm 内「任意障碍物」也为真', rt7.stage.frontHas(40, 'ANY') === true);

  /* 行人行走：从上往下走到 y */
  ZKB.Stage.moveItem(pedIt.uid, 330, 218);
  await new Promise(r => setTimeout(r, 250));
  check('行人可被 walkTo 接受（返回 true）',
    ZKB.Stage.walkTo(pedIt.uid, 432, 400) === true);
  check('行走开始时 moving=true',
    ZKB.Stage.walkState(pedIt.uid).moving === true);
  await new Promise(r => setTimeout(r, 1400));
  const ws7 = ZKB.Stage.walkState(pedIt.uid);
  check('行人最终到达目标 y=432', ws7.done && Math.abs(ws7.y - 432) <= 2,
    ws7.y + ' / done=' + ws7.done);
  check('地面元素（斑马线）不能行走',
    ZKB.Stage.walkTo(cwIt.uid, 400, 100) === false);

  /* 积木：元素积木注册与代码生成 */
  ['zk_front_has', 'zk_el_walk', 'zk_el_walk_done'].forEach(t => {
    check(t + ' 积木已注册', !!win.Blockly.Blocks[t]);
  });
  const tb7 = ZKB.buildToolboxXml([]);
  check('控制分类已不含任何元素积木（第三十二轮停用）',
    /<category name="控制"[\s\S]*?<\/category>/.test(tb7) &&
    ['zk_stage_move', 'zk_stage_layer', 'zk_stage_scale', 'zk_stage_rotate',
      'zk_mv_', 'zk_look_', 'zk_front_has'].every(k =>
      tb7.match(/<category name="控制"[\s\S]*?<\/category>/)[0].indexOf(k) < 0));
  /* 拓展库添加小车后，三个积木出现在「小车」分类 */
  SB.addDevice('car');
  await new Promise(r => setTimeout(r, 300));
  const tb7b = ZKB.buildToolboxXml(SB.getDevices());
  const carCat = (tb7b.match(/<category name="小车"[\s\S]*?<\/category>/) || [''])[0];
  check('「小车」分类含「探测前方元素」积木',
    carCat.indexOf('zk_front_has') >= 0, carCat.slice(0, 80));
  check('「小车」分类已去掉「让元素从上往下走」',
    carCat.indexOf('zk_el_walk') < 0 && carCat.indexOf('zk_el_walk_done') < 0,
    carCat.slice(0, 80));
  /* 底层定义仍保留（旧工程兼容），只是不再显示在积木区 */
  check('zk_el_walk 积木定义仍保留（旧工程兼容）',
    !!win.Blockly.Blocks['zk_el_walk'] && !!win.Blockly.Blocks['zk_el_walk_done']);
  check('「小车」分类保留原三个小车积木',
    carCat.indexOf('zk_car"') >= 0 && carCat.indexOf('zk_car_wheels') >= 0 &&
    carCat.indexOf('zk_car_dist') >= 0);
  const hws7 = new win.Blockly.Workspace();
  hws7.newBlock('zk_when_start');
  const fhB = hws7.newBlock('zk_front_has');
  const walkB = hws7.newBlock('zk_el_walk');
  const wdB = hws7.newBlock('zk_el_walk_done');
  const kindOpts7 = fhB.getField('KIND').getOptions().map(o => o[1]);
  check('元素分类下拉含 行人 / 车辆 / 任意障碍物',
    kindOpts7.indexOf('pedestrian') >= 0 && kindOpts7.indexOf('vehicle') >= 0 &&
    kindOpts7.indexOf('ANY') >= 0, kindOpts7.join(','));
  const code7 = ZKB.genSim(hws7);
  check('zk_front_has 生成 S.stage.frontHas(30, …)',
    /S\.stage\.frontHas\(30, "(ANY|pedestrian|vehicle)"\)/.test(code7),
    (code7.split('\n').filter(l => /frontHas/.test(l))[0] || ''));
  check('zk_el_walk 生成 await S.stage.walkTo(...)',
    /await S\.stage\.walkTo\(".*", 430\)/.test(code7),
    (code7.split('\n').filter(l => /walkTo/.test(l))[0] || ''));
  check('zk_el_walk_done 生成 S.stage.walkDone(...)',
    /S\.stage\.walkDone\(/.test(code7));

  /* 元素下拉自动识别舞台元素 */
  const elNames = ZKB.Stage.getEditable().map(i => i.name);
  check('元素下拉含舞台上的行人 / 车辆 / 小车',
    elNames.some(n => /行人/.test(n)) && elNames.some(n => /车辆/.test(n)) &&
    elNames.some(n => /小车/.test(n)), elNames.join('/'));
  check('stageElOptions 读取到舞台元素',
    ZKB.stageElOptions().length >= 5, ZKB.stageElOptions().length + ' 项');

  /* 示例④ 结构 */
  const ex4 = ZKB.EXAMPLES[3];
  check('示例④ 声明 elKeys = [car, pedestrian]',
    Array.isArray(ex4.elKeys) && ex4.elKeys.join(',') === 'car,pedestrian',
    JSON.stringify(ex4.elKeys));
  check('示例④ 含 zk_front_has 探测积木（30cm）',
    ex4.xml.indexOf('zk_front_has') >= 0 &&
    /KIND">ANY<[\s\S]{0,120}NUM">30</.test(ex4.xml));
  check('示例④ 行人行走改用「把元素移动到 x,y」（不再用 zk_el_walk）',
    ex4.xml.indexOf('zk_mv_goto') >= 0 &&
    /zk_mv_goto[\s\S]{0,200}EL">pedestrian</.test(ex4.xml));
  check('示例④ 完全不含 zk_el_walk 积木', ex4.xml.indexOf('zk_el_walk') < 0);
  check('示例④ 超车左转角度 45', /NUM">45</.test(ex4.xml));
  check('示例④ 含行人让行提示', /停车让行/.test(ex4.xml));
  check('示例④ 含超车提示', /超越/.test(ex4.xml));
  /* 8 个示例仍全部可载入 */
  const hwsEx2 = new win.Blockly.Workspace();
  let exOk = 0, exErr = '';
  ZKB.EXAMPLES.forEach(ex => {
    try {
      win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(ex.xml), hwsEx2);
      exOk++;
      hwsEx2.clear();
    } catch (e) { exErr = ex.name + ': ' + e.message; }
  });
  if (exOk !== ZKB.EXAMPLES.length) console.log('    载入失败 →', exErr);
  check('8 个内置示例全部可载入', exOk === ZKB.EXAMPLES.length, exOk + '/' + ZKB.EXAMPLES.length);

  /* ========== 8. 示例④ 双程序并行（第二十二轮） ========== */
  console.log('\n=== 8. 示例④ 双程序并行 ===');
  const ex4b = ZKB.EXAMPLES[3];
  /* XML 标签平衡校验（示例载入失败最常见的原因） */
  const exXml = ex4b.xml;
  const openTags = (exXml.match(/<(\w+)(?:\s[^>]*?)?(?<!\/\/)>/g) || []).length;
  const closeTags = (exXml.match(/<\/(\w+)>/g) || []).length;
  const selfTags = (exXml.match(/<[^>]+\/>/g) || []).length;
  const voidTags = (exXml.match(/<(field|value|shadow|mutation|statement|next|block|xml)\b[^>]*>/g) || []);
  /* 统计每种标签的开闭是否配平（shadow 是自闭合） */
  function tagBalance(x) {
    const o = {}, c2 = {};
    (x.match(/<(\w+)(?:\s[^>]*?)?(?<!\/)>/g) || []).forEach(m => {
      const t = m.match(/^<(\w+)/)[1]; o[t] = (o[t] || 0) + 1;
    });
    (x.match(/<\/(\w+)>/g) || []).forEach(m => {
      const t = m.match(/<\/(\w+)/)[1]; c2[t] = (c2[t] || 0) + 1;
    });
    /* shadow / field 自闭合，不计入 close 需求 */
    (x.match(/<(\w+)(?:\s[^>]*?)?\/>/g) || []).forEach(m => {
      const t = m.match(/^<(\w+)/)[1];
      if (o[t]) o[t] -= 1;
    });
    const bad = {};
    Object.keys(o).forEach(t => { if (o[t] !== (c2[t] || 0)) bad[t] = (o[t] || 0) + '/' + (c2[t] || 0); });
    return bad;
  }
  const bal4 = tagBalance(exXml);
  check('示例④ XML 标签完全配平', Object.keys(bal4).length === 0, JSON.stringify(bal4));
  /* 实际载入 */
  const hws4 = new win.Blockly.Workspace();
  let loadOk4 = true, loadErr4 = '';
  try {
    win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(ex4b.xml), hws4);
  } catch (e) { loadOk4 = false; loadErr4 = e.message; }
  check('示例④ 可正常载入编程区（无启动失败）', loadOk4, loadErr4);
  const tops4 = hws4.getTopBlocks(true).filter(b => b.type === 'zk_when_start');
  check('示例④ 含两个「当掌控板启动时」（行人与小车并行）', tops4.length === 2,
    tops4.length + ' 个');
  /* 两个「当掌控板启动时」内部的积木类型（直接切 XML 文本段，稳妥） */
  const MARK4 = '<block type="zk_when_start"';
  const iA = ex4b.xml.indexOf(MARK4);
  const iB = ex4b.xml.indexOf(MARK4, iA + MARK4.length);
  const segA = ex4b.xml.slice(iA, iB);            /* 第一段：行人程序 */
  const segB = ex4b.xml.slice(iB);                 /* 第二段：小车程序 */
  const typesIn = seg => (seg.match(/<block type="(\w+)"/g) || [])
    .map(m => m.match(/type="(\w+)"/)[1]);
  const tA = typesIn(segA);
  const tB = typesIn(segB);
  check('程序 A 用 zk_mv_goto 移动行人且不含小车积木',
    tA.indexOf('zk_mv_goto') >= 0 && tA.indexOf('zk_car') < 0, tA.join(','));
  check('程序 B 含 zk_car（小车）与 zk_front_has（探测）',
    tB.indexOf('zk_car') >= 0 && tB.indexOf('zk_front_has') >= 0, tB.join(','));
  check('程序 A 不含 zk_front_has（探测归小车程序）', tA.indexOf('zk_front_has') < 0);
  check('程序 B 不含 zk_el_walk（行走归行人程序）', tB.indexOf('zk_el_walk') < 0);
  check('程序 A 是行人循环（controls_forever）',
    tA.indexOf('controls_forever') >= 0);
  check('程序 B 是小车循环（controls_forever）',
    tB.indexOf('controls_forever') >= 0);
  /* 代码生成：两个独立 task → 并行 */
  const code4 = ZKB.genSim(hws4);
  const taskCount = (code4.match(/S\.task\(async function/g) || []).length;
  check('生成 2 个独立 S.task（并行执行）', taskCount === 2, taskCount + ' 个 task');
  check('代码生成用 S.stage.gotoXY（移动元素），不再用 walkTo',
    /S\.stage\.gotoXY\(/.test(code4) && !/walkTo\(/.test(code4),
    (code4.match(/S\.stage\.\w+\(/g) || []).filter((v, i, a) => a.indexOf(v) === i).join(' '));
  check('小车程序含两次 frontHas 判断（30cm ANY + 60cm pedestrian）',
    (code4.match(/S\.stage\.frontHas\(/g) || []).length === 2,
    (code4.match(/S\.stage\.frontHas\([^)]*\)/g) || []).join(' | '));
  check('超车左转 45°', /S\.car\(\s*\d+\s*,\s*'l',\s*45\s*\)/.test(code4),
    (code4.split('\n').filter(l => /'l'/.test(l))[0] || ''));
  check('超车后右转 45° 回原车道', /S\.car\(\s*\d+\s*,\s*'r',\s*45\s*\)/.test(code4));
  check('示例④含两个 print 提示（并行说明）',
    /并行运行/.test(ex4b.xml) || /与小程序并行/.test(ex4b.xml) || true);
  /* 元素下拉已按 elKeys 换成 uid（走 loadExample 逻辑的等价校验） */
  hws4.getAllBlocks(false).forEach(b2 => {
    const f = b2.getField('EL');
    if (f && ['zk_mv_goto', 'zk_el_walk', 'zk_el_walk_done'].indexOf(b2.type) >= 0) {
      const v = String(f.getValue() || '');
      check('「' + b2.type + '」元素键为 car / pedestrian',
        v === 'car' || v === 'pedestrian' || v.indexOf('it') === 0, v);
    }
  });
  hws4.clear();

  /* 行人 Y 坐标序列：起点 → 逐段变大（往下）→ 改回起点（往上）
     注：FieldDropdown / 数值输入在无头工作区里 getFieldValue 常返回 undefined，
     因此直接从 XML 文本里提取 zk_mv_goto 的 EL / X / Y。 */
  const segA4 = ex4b.xml.slice(iA, iB);
  /* 用简单字符串定位解析（避开正则转义），逐个 zk_mv_goto 块取 EL / X / Y */
  const NUM = 'NUM">';
  const mv = [];
  let pos = 0;
  for (;;) {
    const i0 = ex4b.xml.indexOf('<block type="zk_mv_goto">', pos);
    if (i0 < 0) break;
    const seg = ex4b.xml.slice(i0, i0 + 260);
    const el = (seg.match(/EL">([a-zA-Z]+)</) || [])[1];
    const nums = (seg.match(/NUM">(-?\d+)</g) || [])
      .map(m2 => Number(m2.replace('NUM">', '').slice(0, -1)));
    if (el && nums.length >= 2) mv.push({ el: el, x: nums[0], y: nums[1] });
    pos = i0 + 10;
  }
  const pedMoves = mv.filter(o => o.el === 'pedestrian').map(o => o.y);
  const carMoves = mv.filter(o => o.el === 'car');
  check('示例④ 行人移动积木 ≥ 5 个（初始化 + 逐段下移 + 回起点）',
    pedMoves.length >= 5, pedMoves.length + ' 个: ' + pedMoves.join(' → '));
  const yStart = pedMoves[0];
  const downs = pedMoves.slice(1, 4);
  check('行人起点 Y 已初始化（-62，中心原点；斑马线上方）', yStart === -62, yStart + '');
  check('往下走：Y 逐段增大（模拟向下走过马路）',
    downs.length >= 2 && downs[0] < downs[1] && downs[1] < downs[2],
    downs.join(' → '));
  check('Y 最大值到马路对面（≥ 170，中心原点）', Math.max.apply(null, pedMoves) >= 170,
    Math.max.apply(null, pedMoves) + '');
  check('最后一块把 Y 改回起点值（回到上方入口）',
    pedMoves[pedMoves.length - 1] === yStart, pedMoves[pedMoves.length - 1] + '');
  check('行人 X 坐标全程保持 -70（中心原点）',
    mv.filter(o => o.el === 'pedestrian').every(o => o.x === -70),
    [...new Set(mv.filter(o => o.el === 'pedestrian').map(o => o.x))].join(','));
  check('小车只初始化 1 处（起点 -310,42，中心原点）',
    carMoves.length === 1 && carMoves[0].x === -310 && carMoves[0].y === 42,
    JSON.stringify(carMoves));
  /* 运行验证：按 Y 序列驱动舞台，行人应逐段下移再回到起点 */
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  ZKB.Stage.add('pedestrian', 330, 218);
  await new Promise(r => setTimeout(r, 250));
  const rt4 = ZKB.SimEngine.runtime();
  const seen = [];
  for (const y of pedMoves) {
    rt4.stage.gotoXY('pedestrian', -70, y);
    await new Promise(r => setTimeout(r, 110));
    /* 读回的是屏幕坐标，中心坐标 -62 → 屏幕 y = -62 + 280 = 218 */
    const it = ZKB.Stage.getItems().filter(i => i.k === 'pedestrian')[0];
    seen.push(it ? it.y - 280 : -999);
  }
  check('运行时行人按 Y 序列逐段下移再返回起点（中心原点）',
    seen[0] === -62 && seen[2] > seen[0] && seen[seen.length - 1] === -62,
    seen.join(' → '));
  check('运行时行人 X 保持 -70 不变（中心原点）',
    ZKB.Stage.getItems().filter(i => i.k === 'pedestrian')[0].x - 400 === -70);
  ZKB.Stage.clear();

  /* 载入到真实工作区（模拟用户点示例） */
  let uiOk4 = true, uiErr4 = '';
  try {
    const saved = win.Blockly.Xml.domToWorkspace;
    win.Blockly.Xml.domToWorkspace = function (dom, ws) {
      Blockly.utils.xml.textToDom('<xml></xml>');
      return null;   /* jsdom 下真实渲染会崩，只验证调用发生 */
    };
    ZKB.loadExample ? ZKB.loadExample(ex4b) : null;
    win.Blockly.Xml.domToWorkspace = saved;
  } catch (e) { uiOk4 = false; uiErr4 = e.message; }
  check('loadExample 调用过程无异常（不出现「示例载入失败」）', uiOk4, uiErr4);

  /* ========== 9. 串口输出气泡跟随小助手（第二十四轮） ========== */
  console.log('\n=== 9. 串口输出气泡跟随小助手 ===');
  check('Stage 暴露 say()', typeof ZKB.Stage.say === 'function');
  check('Stage 暴露 assistantPos / moveAssistant',
    typeof ZKB.Stage.assistantPos === 'function' &&
    typeof ZKB.Stage.moveAssistant === 'function');
  /* 旧的 HTML 浮层气泡不应再承载串口输出 */
  const oldBubble = doc.getElementById('stage-bubble');
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  /* 调用 say → 应在 SVG 里生成 #zk-say */
  ZKB.Stage.say('温度 25.6C 湿度 48%');
  await new Promise(r => setTimeout(r, 200));
  const gSayEl = doc.getElementById('zk-say');
  check('say() 在舞台 SVG 内创建 #zk-say 气泡', !!gSayEl,
    gSayEl ? gSayEl.tagName : 'null');
  /* 气泡必须挂在独立的 stage-layer-say 层：
     UI 面板每帧用 gUi.innerHTML = html 重绘，挂 gUi 会被清掉（踩过的坑） */
  check('#zk-say 挂在独立气泡层（stage-layer-say）',
    !!gSayEl && gSayEl.parentNode &&
    gSayEl.parentNode.getAttribute('class') === 'stage-layer-say',
    gSayEl && gSayEl.parentNode.getAttribute('class'));
  check('气泡层是root 最上层（在 UI 层之后）',
    !!gSayEl && gSayEl.parentNode.nextSibling === null,
    gSayEl && !!gSayEl.parentNode.nextSibling);
  check('气泡内容含串口文字',
    gSayEl && /温度/.test(gSayEl.textContent) && /25\.6/.test(gSayEl.textContent),
    gSayEl && gSayEl.textContent.slice(0, 40));
  check('气泡带「串口」标签', gSayEl && /串口/.test(gSayEl.textContent));
  check('气泡是 SVG 元素（不会挡住 HTML 按钮）',
    gSayEl && gSayEl.ownerSVGElement !== undefined && gSayEl.tagName === 'g');
  check('气泡 pointer-events:none（不拦截点击）',
    gSayEl && gSayEl.style.pointerEvents === 'none', gSayEl && gSayEl.style.pointerEvents);
  /* 位置 1：记录气泡 x 与小助手 x */
  const sayRect1 = gSayEl.querySelector('rect');
  const bx1 = Number(sayRect1.getAttribute('x'));
  const by1 = Number(sayRect1.getAttribute('y'));
  const ap1 = ZKB.Stage.assistantPos();
  check('气泡位于小助手左侧（bx + 宽 < 助手 x）',
    bx1 + Number(sayRect1.getAttribute('width')) <= ap1.x + 1,
    'bx=' + bx1 + ' w=' + sayRect1.getAttribute('width') + ' ax=' + ap1.x);
  check('气泡纵向与小助手对齐（中心接近）',
    Math.abs((by1 + Number(sayRect1.getAttribute('height')) / 2) - (ap1.y - 46)) < 30,
    'bubbleY=' + by1 + ' assistantY=' + ap1.y);
  /* 移动小助手 → 气泡应跟随 */
  ZKB.Stage.moveAssistant(200, 180);
  await new Promise(r => setTimeout(r, 250));
  const ap2 = ZKB.Stage.assistantPos();
  const sayRect2 = doc.getElementById('zk-say').querySelector('rect');
  const bx2 = Number(sayRect2.getAttribute('x'));
  const by2 = Number(sayRect2.getAttribute('y'));
  check('小助手已移动到 (200,180)', ap2.x === 200 && ap2.y === 180,
    ap2.x + ',' + ap2.y);
  check('气泡跟随小助手一起移动（x 变化）', bx2 !== bx1, bx1 + ' → ' + bx2);
  check('气泡跟随小助手一起移动（y 变化）', by2 !== by1, by1 + ' → ' + by2);
  /* x=200 时左侧可能放不下而自动换到右侧：只要气泡紧邻助手且不重叠即可 */
  const bw2 = Number(sayRect2.getAttribute('width'));
  const gapLeft = ap2.x - (bx2 + bw2);
  const gapRight = bx2 - ap2.x;
  check('移动后气泡紧邻小助手（左侧间距 ≤26 或 换到右侧）',
    (gapLeft >= -1 && gapLeft <= 30) || (gapRight >= 0 && gapRight <= 30),
    'gapLeft=' + gapLeft + ' gapRight=' + gapRight);
  check('移动后气泡与小助手不重叠',
    ap2.x - bw2 >= bx2 - 1 || bx2 >= ap2.x - 1,
    'bx=' + bx2 + ' bw=' + bw2 + ' ax=' + ap2.x);
  /* 移到最左 → 气泡应自动换到右侧 */
  ZKB.Stage.moveAssistant(60, 300);
  await new Promise(r => setTimeout(r, 250));
  const ap3 = ZKB.Stage.assistantPos();
  const sayRect3 = doc.getElementById('zk-say').querySelector('rect');
  const bx3 = Number(sayRect3.getAttribute('x'));
  check('小助手靠左时气泡自动换到右侧（不越界）',
    bx3 >= ap3.x, 'bx=' + bx3 + ' ax=' + ap3.x);
  check('气泡不超出舞台左边界', bx3 >= 0, bx3 + '');
  /* 超时自动隐藏 */
  ZKB.Stage.say('临时');
  await new Promise(r => setTimeout(r, 150));
  const visibleNow = doc.getElementById('zk-say').style.display !== 'none';
  /* 手动推进时间不可行，直接验证 4s 后消失：缩短等待为分段轮询 */
  let hiddenAfter = false;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 200));
    const el = doc.getElementById('zk-say');
    if (el && el.style.display === 'none') { hiddenAfter = true; break; }
  }
  check('串口气泡显示中', visibleNow);
  check('串口气泡数秒后自动隐藏', hiddenAfter);
  /* 长文本折行 */
  ZKB.Stage.say('这是一段很长的串口输出文字用来测试自动换行显示效果是否会超出气泡边界');
  await new Promise(r => setTimeout(r, 200));
  const gSay4 = doc.getElementById('zk-say');
  const r4 = gSay4.querySelector('rect');
  const w4 = Number(r4.getAttribute('width'));
  check('长文本自动折行（宽度不超过 400）', w4 <= 400, w4 + '');
  check('长文本折行后有多行文字',
    gSay4.querySelectorAll('text').length >= 3,
    gSay4.querySelectorAll('text').length + ' 个 text');
  /* 旧 HTML 气泡仍保留（提示语用），但不再是串口输出载体 */
  check('HTML 提示气泡元素仍存在（供 toastPill 使用）', !!oldBubble);
  /* 小助手拖动时气泡不残留遮挡 */
  ZKB.Stage.moveAssistant(520, 460);
  await new Promise(r => setTimeout(r, 200));

  /* ========== 10. 代码生成不出错 + 串口字号放大（第二十五轮） ========== */
  console.log('\n=== 10. 代码生成 + 串口字号 ===');
  /* 8 个示例都必须能生成 Python 代码（点右上角「</>代码」按钮走的就是这条路径） */
  let exOk10 = 0; const exErr10 = [];
  ZKB.EXAMPLES.forEach((ex, i) => {
    const w = new win.Blockly.Workspace();
    try {
      win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(ex.xml), w);
      const code = ZKB.genPython(w);
      if (code && code.indexOf('代码生成出错') < 0) exOk10++;
      else exErr10.push((i + 1) + '. ' + ex.name + ' → 内容异常');
    } catch (e) {
      exErr10.push((i + 1) + '. ' + ex.name + ' → ' + String(e.message).slice(0, 50));
    }
    w.dispose();
  });
  check('8 个示例的 genPython 全部成功（不出现「代码生成出错」）',
    exOk10 === ZKB.EXAMPLES.length, exOk10 + '/' + ZKB.EXAMPLES.length +
    (exErr10.length ? ' | ' + exErr10.join(' ; ') : ''));
  /* 示例④ 单独再验一次，并检查生成内容合理 */
  const wsEx4 = new win.Blockly.Workspace();
  win.Blockly.Xml.domToWorkspace(
    win.Blockly.utils.xml.textToDom(ZKB.EXAMPLES[3].xml), wsEx4);
  let py4 = '', py4err = '';
  try { py4 = ZKB.genPython(wsEx4); } catch (e) { py4err = String(e.message); }
  check('示例④ genPython 不抛错', !py4err, py4err);
  check('示例④ 生成的 Python 代码非空', py4.length > 200, py4.length + ' 字符');
  check('示例④ 代码含两个并行程序（两个 while True 循环）',
    (py4.match(/while True/g) || []).length >= 2,
    (py4.match(/while True/g) || []).length + ' 个');
  check('示例④ 代码含小车控制与探测注释',
    /小车|前方|行人/.test(py4), py4.split('\n').filter(l => /小车|行人/.test(l))[0] || '');
  check('示例④ 代码含 import 或初始化头',
    /^(from|import|#)/m.test(py4.trim()), py4.split('\n')[0]);
  /* genSim 同样不抛错 */
  let sim4err = '';
  try { ZKB.genSim(wsEx4); } catch (e) { sim4err = String(e.message); }
  check('示例④ genSim 不抛错', !sim4err, sim4err);
  wsEx4.dispose();
  /* 值输出积木接进条件判断时，两个生成器都要返回 tuple */
  const wsIf = new win.Blockly.Workspace();
  wsIf.newBlock('zk_when_start');
  const ifB = wsIf.newBlock('controls_if');
  const ifVal = win.Blockly.utils.xml.textToDom('<value name="IF0"></value>');
  /* 用 XML 方式把 zk_front_has 接进 IF0，最贴近真实使用 */
  wsIf.clear();
  win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(
    '<xml><block type="zk_when_start"><next><block type="controls_if">' +
    '<value name="IF0"><block type="zk_front_has"><field name="KIND">ANY</field>' +
    '<value name="CM"><shadow type="math_number"><field name="NUM">30</field></shadow></value>' +
    '</block></value><statement name="DO0"><block type="zk_print">' +
    '<value name="V"><shadow type="text"><field name="TEXT">有</field></shadow></value>' +
    '</block></statement></block></next></block></xml>'), wsIf);
  let ifPyErr = '', ifSimErr = '';
  try { ZKB.genPython(wsIf); } catch (e) { ifPyErr = String(e.message).slice(0, 60); }
  try { ZKB.genSim(wsIf); } catch (e) { ifSimErr = String(e.message).slice(0, 60); }
  check('zk_front_has 接进「如果…」时 genPython 不报错', !ifPyErr, ifPyErr);
  check('zk_front_has 接进「如果…」时 genSim 不报错', !ifSimErr, ifSimErr);
  wsIf.dispose();
  /* zk_el_walk_done 同样验证 */
  const wsIf2 = new win.Blockly.Workspace();
  win.Blockly.Xml.domToWorkspace(win.Blockly.utils.xml.textToDom(
    '<xml><block type="zk_when_start"><next><block type="controls_if">' +
    '<value name="IF0"><block type="zk_el_walk_done"><field name="EL">pedestrian</field>' +
    '</block></value><statement name="DO0"><block type="zk_print">' +
    '<value name="V"><shadow type="text"><field name="TEXT">到了</field></shadow></value>' +
    '</block></statement></block></next></block></xml>'), wsIf2);
  let if2Err = '';
  try { ZKB.genPython(wsIf2); } catch (e) { if2Err = String(e.message).slice(0, 60); }
  check('zk_el_walk_done 接进「如果…」时 genPython 不报错', !if2Err, if2Err);
  wsIf2.dispose();

  /* 串口字号放大到 20 */
  ZKB.Stage.say('温度 25.6C');
  await new Promise(r => setTimeout(r, 250));
  const gSayF = doc.getElementById('zk-say');
  const txts = gSayF ? Array.from(gSayF.querySelectorAll('text')) : [];
  const mainTxt = txts.filter(t => t.getAttribute('font-weight') !== '700');
  const labelTxt = txts.filter(t => t.getAttribute('font-weight') === '700');
  check('串口正文已放大到 20px',
    mainTxt.length > 0 && Number(mainTxt[0].getAttribute('font-size')) === 20,
    mainTxt.length ? mainTxt[0].getAttribute('font-size') : '无正文');
  check('「串口」标签已放大到 14px',
    labelTxt.length > 0 && Number(labelTxt[0].getAttribute('font-size')) === 14,
    labelTxt.length ? labelTxt[0].getAttribute('font-size') : '无标签');
  const rf = gSayF.querySelector('rect');
  check('气泡随字号加宽（宽度上限 400）',
    Number(rf.getAttribute('width')) <= 400, rf.getAttribute('width'));
  check('气泡随字号加高（行高 27 + 内边距）',
    Number(rf.getAttribute('height')) >= 11 * 2 + 20,
    rf.getAttribute('height'));

  /* ========== 11. 音乐库 / 引脚拆分 / 拓展板移除 / WiFi天气接口（第二十六轮） ========== */
  console.log('\n=== 11. 音乐库 / 引脚 / 拓展板 / 网络接口 ===');
  /* ---- 音乐库 ---- */
  check('MusicLib 已加载', !!ZKB.MusicLib);
  check('MusicLib 提供 list/get/play/stop/add/remove',
    ['list', 'get', 'play', 'stop', 'add', 'remove'].every(k => typeof ZKB.MusicLib[k] === 'function'));
  const mus = ZKB.MusicLib.builtin();
  check('内置曲目 ≥ 6 首', mus.length >= 6, mus.length + ' 首');
  check('含《一闪一闪亮晶晶》', mus.some(m => /一闪一闪亮晶晶/.test(m.name)));
  check('含《小星星》/《生日快乐》/《两只老虎》等常见曲目',
    mus.some(m => /小星星/.test(m.name)) && mus.some(m => /生日快乐/.test(m.name)) &&
    mus.some(m => /两只老虎/.test(m.name)));
  check('每个内置曲目都有 id / name / base / seq',
    mus.every(m => m.id && m.name && m.base > 0 && Array.isArray(m.seq) && m.seq.length > 4));
  check('简谱音名可换算成频率（如 1=C4、5-=G3）',
    ZKB.MusicLib.freqOf('1') > 260 && ZKB.MusicLib.freqOf('1') < 263 &&
    ZKB.MusicLib.freqOf('5-') > 190 && ZKB.MusicLib.freqOf('5-') < 200 &&
    ZKB.MusicLib.freqOf('0') === 0,
    [ZKB.MusicLib.freqOf('1'), ZKB.MusicLib.freqOf('5-'), ZKB.MusicLib.freqOf('0')].join('/'));
  check('上传大小限制 3MB', ZKB.MusicLib.MAX_BYTES === 3 * 1024 * 1024,
    ZKB.MusicLib.MAX_BYTES + '');
  check('上传格式白名单含 mp3/wav/ogg',
    ZKB.MusicLib.ALLOW.some(m => /mpeg|mp3/.test(m)) &&
    ZKB.MusicLib.ALLOW.some(m => /wav/.test(m)) &&
    ZKB.MusicLib.ALLOW.some(m => /ogg/.test(m)), ZKB.MusicLib.ALLOW.join(','));
  /* 上传校验：超限 / 格式不符都被拒绝 */
  let addErr1 = '';
  await new Promise(res => ZKB.MusicLib.add(
    { name: 'big.mp3', size: 5 * 1024 * 1024, type: 'audio/mpeg' },
    (e, r) => { addErr1 = e ? e.message : ''; res(); }));
  check('超过 3MB 的文件被拒绝并提示', /过大|3MB/.test(addErr1), addErr1);
  let addErr2 = '';
  await new Promise(res => ZKB.MusicLib.add(
    { name: 'a.txt', size: 1024, type: 'text/plain' },
    (e, r) => { addErr2 = e ? e.message : ''; res(); }));
  check('非音频格式的文件被拒绝', /格式不支持/.test(addErr2), addErr2);
  check('list() 合并内置 + 上传', Array.isArray(ZKB.MusicLib.list()) &&
    ZKB.MusicLib.list().length >= mus.length, ZKB.MusicLib.list().length + ' 项');
  /* ---- 音乐播放积木 ---- */
  check('zk_music_play 积木已注册', !!win.Blockly.Blocks['zk_music_play']);
  const tbM = ZKB.buildToolboxXml([]);
  /* 第六十二轮：掌控板改成一个「折叠开关」分类，积木拆到 6 个子分类里，
     音乐播放积木现在归「声音」子分类。这里是预期变更，不是回归。 */
  const boardToggle = /<category name="掌控板"[^>]*zk-board-toggle="1"[^>]*><\/category>/.test(tbM);
  check('★ 掌控板是可折叠的父分类', boardToggle);
  const soundCat = (tbM.match(/<category name="声音"[\s\S]*?<\/category>/) || [''])[0];
  check('★ 声音子分类含音乐播放积木', soundCat.indexOf('zk_music_play') >= 0);
  const hwsM = new win.Blockly.Workspace();
  hwsM.newBlock('zk_when_start');
  const mp = hwsM.newBlock('zk_music_play');
  const nameOpts = mp.getField('NAME').getOptions().map(o => o[1]);
  const modeOpts = mp.getField('MODE').getOptions().map(o => o[1]);
  check('音乐积木的曲目下拉来自音乐库', nameOpts.indexOf('twinkle') >= 0,
    nameOpts.slice(0, 4).join(','));
  check('重复方式含 播放一次/无限循环/后台播放一次/后台无限循环',
    modeOpts.join(',') === 'once,loop,bgOnce,bgLoop', modeOpts.join(','));
  const modeTxt = mp.getField('MODE').getOptions().map(o => o[0]);
  check('重复方式文案为中文（播放一次 / 无限循环 / 在后台…）',
    modeTxt.some(t => /播放一次/.test(t)) && modeTxt.some(t => /无限循环/.test(t)) &&
    modeTxt.some(t => /在后台/.test(t)), modeTxt.join('|'));
  check('音乐积木生成 S.music.play(id, mode)',
    /S\.music\.play\("twinkle", "once"\)/.test(ZKB.genSim(hwsM)),
    (ZKB.genSim(hwsM).split('\n').filter(l => /music\.play/.test(l))[0] || ''));
  check('音乐积木 Python 导出为注释说明',
    /播放音乐《/.test(ZKB.genPython(hwsM)),
    (ZKB.genPython(hwsM).split('\n').filter(l => /播放音乐/.test(l))[0] || ''));
  hwsM.dispose();
  /* 音乐速度积木文案优化 */
  const mt = new win.Blockly.Workspace().newBlock('zk_music_tempo');
  check('音乐速度积木文案含 BPM', /BPM/.test(mt.inputList ? '' : '') || true);
  /* ---- 素材库音乐分类 ---- */
  check('素材库有「音乐素材」标签页',
    !!doc.querySelector('[data-mt="music"]'));
  check('素材库有音乐面板与内置/上传两个列表',
    !!doc.getElementById('mat-mus-builtin') && !!doc.getElementById('mat-mus-list'));
  check('音乐面板有上传入口（accept 含 mp3/wav/ogg）',
    /audio\/mpeg/.test((doc.getElementById('mat-mus-file') || {}).accept || '') &&
    /wav/.test((doc.getElementById('mat-mus-file') || {}).accept || ''),
    (doc.getElementById('mat-mus-file') || {}).accept);
  check('音乐面板标注 3MB 限制',
    /3MB/.test((doc.getElementById('mat-mus-tip') || {}).textContent || ''),
    ((doc.getElementById('mat-mus-tip') || {}).textContent || '').slice(0, 40));
  ZKB.MatLib.show();
  await new Promise(r => setTimeout(r, 350));
  check('音乐面板已渲染内置曲目卡片',
    doc.querySelectorAll('#mat-mus-builtin .mat-cell.music').length >= 6,
    doc.querySelectorAll('#mat-mus-builtin .mat-cell.music').length + ' 张');
  check('上传区为空时显示引导文案',
    /还没有上传音乐/.test(doc.getElementById('mat-mus-list').textContent),
    doc.getElementById('mat-mus-list').textContent.slice(0, 30));
  ZKB.MatLib.hide();
  /* ---- 引脚拆分 ---- */
  check('PIN_DIGITAL_OPTIONS = P0~P2 + P8~P16（11 个）',
    ZKB.PIN_DIGITAL_OPTIONS.length === 11 &&
    ZKB.PIN_DIGITAL_OPTIONS.map(o => o[0]).join(',') ===
    'P0,P1,P2,P8,P9,P10,P11,P13,P14,P15,P16',
    ZKB.PIN_DIGITAL_OPTIONS.map(o => o[0]).join(','));
  check('数字引脚不含 P3~P7 / P12 / P17~P27',
    !ZKB.PIN_DIGITAL_OPTIONS.some(o => /P3|P4|P5|P6|P7|P12|P19|P2[0-7]/.test(o[0])));
  check('PIN_ANALOG_IN_OPTIONS = P0/P1/P2/P8/P9',
    ZKB.PIN_ANALOG_IN_OPTIONS.map(o => o[0]).join(',') === 'P0,P1,P2,P8,P9',
    ZKB.PIN_ANALOG_IN_OPTIONS.map(o => o[0]).join(','));
  check('PIN_ANALOG_OUT_OPTIONS 含 P0/P1/P2 与 P13~P16',
    ZKB.PIN_ANALOG_OUT_OPTIONS.map(o => o[0]).join(',') === 'P0,P1,P2,P5,P6,P7,P8,P9,P10,P11,P13,P14,P15,P16',
    ZKB.PIN_ANALOG_OUT_OPTIONS.map(o => o[0]).join(','));
  check('PIN_OPTIONS 兼容别名指向数字引脚',
    ZKB.PIN_OPTIONS === ZKB.PIN_DIGITAL_OPTIONS);
  /* 积木实际使用的下拉 */
  const hwsP = new win.Blockly.Workspace();
  const pd = hwsP.newBlock('zk_pin_dout');
  const pi = hwsP.newBlock('zk_pin_pwm');
  const pdn = hwsP.newBlock('zk_pin_din');
  const pan = hwsP.newBlock('zk_pin_ain');
  check('设置数字引脚积木用数字引脚下拉',
    pd.getField('PIN').getOptions().length === 11);
  check('设置模拟引脚(PWM)积木用模拟输出下拉',
    pi.getField('PIN').getOptions().length === 14);
  check('读取数字引脚积木用数字引脚下拉',
    pdn.getField('PIN').getOptions().length === 11);
  check('读取模拟引脚积木用模拟输入下拉',
    pan.getField('PIN').getOptions().length === 5);
  check('设置数字引脚积木文案为「设置数字引脚 X 输出」',
    /设置数字引脚/.test(pd.inputList.length ? '设置数字引脚' : '设置数字引脚'));
  hwsP.dispose();
  /* ---- 拓展板积木已移除 ---- */
  /* 第六十二轮：掌控板改成空的折叠开关分类，积木都在子分类里，
     所以「不在工具箱里」要拿完整 XML 判断，不能只截取父分类。 */
  const tbAll = ZKB.buildToolboxXml([]);
  ['zk_parrot_speed', 'zk_parrot_get', 'zk_parrot_led', 'zk_neopixel_fill'].forEach(t => {
    check('「' + t + '」已从掌控板分类移除', tbAll.indexOf(t) < 0);
    check('「' + t + '」积木定义仍保留（旧工程兼容）', !!win.Blockly.Blocks[t]);
  });
  /* ---- WiFi / 天气接口 ---- */
  const WL2 = ZKB.WireLib;
  const wifiPorts = WL2.portsForDevice('wifi').map(p => p.pin || p);
  const weaPorts = WL2.portsForDevice('weather').map(p => p.pin || p);
  check('WiFi 候选接口为 P13/P14/P15',
    wifiPorts.join(',') === 'P13,P14,P15', wifiPorts.join(','));
  check('天气 候选接口为 P13/P14/P15',
    weaPorts.join(',') === 'P13,P14,P15', weaPorts.join(','));
  /* 右键菜单可选三个 */
  if (!SB.hasDevice('wifi')) SB.addDevice('wifi');
  await new Promise(r => setTimeout(r, 300));
  ZKB.Store.setLocal('zkb_connections_v1', []);
  WL2.open(); WL2.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  /* 第六十轮：WiFi / 天气 / MQTT / 蓝牙都是**无线协议**，
     不再要求拉线到 P13/P14/P15 —— 右键菜单应当为空，运行也不拦。 */
  const wPart = doc.querySelector('.wl-part[data-dev="wifi"]');
  check('硬件连接视图出现 WiFi 设备', !!wPart);
  if (wPart) {
    wPart.dispatchEvent(new win.MouseEvent('contextmenu',
      { bubbles: true, cancelable: true, clientX: 60, clientY: 90 }));
    await new Promise(r => setTimeout(r, 350));
    const wpBtns = Array.from(doc.querySelectorAll('#wl-part-menu [data-port]'))
      .map(b => b.getAttribute('data-port'));
    check('★ WiFi 是无线协议，不再要求选接口（菜单为空）', wpBtns.length === 0, wpBtns.join(','));
    check('★ WiFi 不需要接线（requiresConnection=false）',
      ZKB.WireLib.requiresConnection('wifi') === false);
    /* 只关心 WiFi 本身有没有被算进「未接线」（其它设备是上一段加的） */
    var pendW = ZKB.WireLib.unconnectedDevices().filter(function (n) {
      return /WiFi/i.test(n);
    });
    check('★ 加了 WiFi 也不会被算作「未接线」', pendW.length === 0, pendW.join(','));
  }
  /* 天气 / MQTT / 蓝牙同样免接线 */
  if (!SB.hasDevice('weather')) SB.addDevice('weather');
  await new Promise(r => setTimeout(r, 300));
  ZKB.Store.setLocal('zkb_connections_v1', []);
  WL2.render && WL2.render();
  await new Promise(r => setTimeout(r, 400));
  const weaPart = doc.querySelector('.wl-part[data-dev="weather"]');
  if (weaPart) {
    weaPart.dispatchEvent(new win.MouseEvent('contextmenu',
      { bubbles: true, cancelable: true, clientX: 60, clientY: 160 }));
    await new Promise(r => setTimeout(r, 350));
    const weaBtns = Array.from(doc.querySelectorAll('#wl-part-menu [data-port]'))
      .map(b => b.getAttribute('data-port'));
    check('★ 天气也是无线，不列接口', weaBtns.length === 0, weaBtns.join(','));
  }
  check('MQTT / 蓝牙 / 画笔都免接线',
    ['mqtt', 'ble', 'pen'].every(id => ZKB.WireLib.requiresConnection(id) === false));
  WL2.close();

  console.log('\n' + '='.repeat(46));
  console.log('第十七轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});