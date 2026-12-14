/* 第十八轮测试：虚拟仿真设备卡片比例 / 尺寸变形修复
 *
 * 背景：舞台切换情景时会自动把该情景声明的联动设备加入虚拟仿真
 *      （stage.js → applyScene → SimBoard.setDevices → renderDeviceGrid）。
 *      卡片布局曾出现三类变形：
 *        1. #sim-devices 用 grid-template-columns:1fr 1fr（= minmax(auto,1fr)），
 *           卡片内固定宽内容（150px 小车地图 canvas、16 颗灯带、130px 输入框）
 *           把列撑到 353px，容器仅 451px → 横向溢出，右侧内容被裁切。
 *        2. Grid 默认 align-items:stretch，卡片被同行最高者拉高，
 *           内容少的卡片出现大片空白，64px 图标孤立居中 → 比例失调。
 *        3. .card-icon 未固定尺寸，flex 压缩时 64px SVG 溢出；
 *           .card-head 缺 min-width:0，长 pin-tag 顶穿删除按钮、标题被挤没。
 *
 * 本轮断言以「CSS 约束 + DOM 结构」为主（jsdom 不做布局计算），
 * 并对每个情景实际渲染出的卡片逐一核对结构完整性。
 */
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

/* 极简 CSS 规则提取：先剥离注释，再返回 选择器 → 声明块文本 */
function cssRules(text) {
  const out = {};
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(clean))) {
    /* 逗号分组的选择器拆成独立项，便于逐个断言 */
    m[1].split(',').forEach(selRaw => {
      const sel = selRaw.trim().replace(/\s+/g, ' ');
      if (!sel) return;
      (out[sel] = out[sel] || []).push(m[2]);
    });
  }
  return out;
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

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const SB = ZKB.SimBoard;
  const Stage = ZKB.Stage;
  const SCENES = ZKB.SceneLib.SCENES;

  /* ========== 1. CSS 布局约束（防止回归） ========== */
  console.log('\n=== 1. 设备卡片 CSS 约束 ===');
  const cssText = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const R = cssRules(cssText);
  const rule = sel => (R[sel] || []).join('|');
  const has = (sel, decl) => rule(sel).indexOf(decl) >= 0;

  check('#sim-devices 两列用 minmax(0,1fr)（不再被内容撑破）',
    has('#sim-devices', 'minmax(0,1fr)'), rule('#sim-devices'));
  /* 第五十二轮：由 start 改为 stretch —— 同排卡片内容多少不同时，
     start 会让一边高一边矮、下面拖一片空白；stretch 让它们等高，
     卡片内部再用 .card-body 的 flex:1 居中吸收多余空间。 */
  check('#sim-devices 用 align-items:stretch（同排卡片等高）',
    has('#sim-devices', 'align-items:stretch'), rule('#sim-devices'));
  check('#sim-devices 已移除裸 1fr 1fr',
    !/grid-template-columns:\s*1fr\s+1fr\s*;/.test(rule('#sim-devices')), rule('#sim-devices'));

  check('.dev-card 有 min-width:0', has('.dev-card', 'min-width:0'));
  check('.dev-card 有 align-self:start', has('.dev-card', 'align-self:start'));
  check('.dev-card 有 box-sizing:border-box', has('.dev-card', 'box-sizing:border-box'));

  check('.card-head 有 min-width:0（长文本不再顶穿删除按钮）',
    has('.dev-card .card-head', 'min-width:0'));
  check('.card-head 有 padding-right:18px（给删除按钮留位）',
    has('.dev-card .card-head', 'padding-right:18px'));
  check('.card-head 允许换行（引脚标签可独占第二行）',
    has('.dev-card .card-head', 'flex-wrap:wrap'));
  check('.pin-tag 为 flex:0 0 auto（不参与压缩挤压标题）',
    has('.dev-card .card-head .pin-tag', 'flex:0 0 auto'));

  check('.card-body 用 align-items:flex-start（图标顶部对齐）',
    has('.dev-card .card-body', 'align-items:flex-start'));
  check('.card-icon 固定 64px（flex:0 0 64px）',
    has('.dev-card .card-icon', 'flex:0 0 64px'));
  check('.card-icon svg 固定 64×64（不会被拉变形）',
    has('.dev-card .card-icon svg', 'width:64px') &&
    has('.dev-card .card-icon svg', 'height:64px'));
  check('.ctrl 用 flex:1 1 auto + min-width:0',
    has('.dev-card .ctrl', 'flex:1 1 auto') && has('.dev-card .ctrl', 'min-width:0'));

  check('.ctrl 内 canvas 限宽 max-width:100%',
    has('.dev-card .ctrl > canvas', 'max-width:100%'));
  check('.ctrl 内文本框限宽 max-width:100%',
    has('.dev-card .ctrl input[type=text]', 'max-width:100%'));
  check('.strip 灯带改为换行（flex-wrap，不再横向溢出）',
    has('.strip', 'flex-wrap:wrap'));
  check('.strip-wrap 限宽 max-width:100%', has('.strip-wrap', 'max-width:100%'));
  check('.pad-info 可收缩 flex:1 1 90px', has('.pad-info', 'flex:1 1 90px'));

  /* ---- 宽卡片（跨两列的大卡片）约束 ---- */
  check('.dev-card.wide 跨两列 grid-column:span 2', has('.dev-card.wide', 'grid-column:span 2'));
  check('宽卡片图标放大到 88px',
    has('.dev-card.wide .card-icon', 'flex:0 0 88px') &&
    has('.dev-card.wide .card-icon svg', 'width:88px') &&
    has('.dev-card.wide .card-icon svg', 'height:88px'));
  check('宽卡片图标仍保持正方形（flex 基准与宽高一致）',
    /flex:0 0 88px/.test(rule('.dev-card.wide .card-icon')) &&
    /width:88px/.test(rule('.dev-card.wide .card-icon')) &&
    /height:88px/.test(rule('.dev-card.wide .card-icon')));
  check('宽卡片灯带均分排开 .strip justify-content:space-between',
    has('.dev-card.wide .strip', 'space-between'));

  /* ---- 常规单列卡片高度对齐（需求三）---- */
  check('常规卡片统一最小高度 .dev-card:not(.wide)',
    has('.dev-card:not(.wide)', 'min-height:'), rule('.dev-card:not(.wide)'));
  check('最小高度足以覆盖绝大多数常规卡（≥130px）',
    parseInt(/min-height:\s*(\d+)px/.exec(rule('.dev-card:not(.wide)'))[1], 10) >= 130,
    rule('.dev-card:not(.wide)'));
  check('常规卡片内容区吸收剩余空间并垂直居中（不留底部空白）',
    has('.dev-card:not(.wide) .card-body', 'flex:1 1 auto') &&
    has('.dev-card:not(.wide) .card-body', 'align-items:center'),
    rule('.dev-card:not(.wide) .card-body'));
  check('#sim-devices 底部留白，避免最后一行被浮动按钮压住',
    has('#sim-devices', 'padding-bottom:'), rule('#sim-devices'));

  /* ---- 天气大卡样式（需求三）---- */
  check('.wx-grid 三列 minmax(0,1fr)（六项数据等宽不溢出）',
    has('.wx-grid', 'grid-template-columns:repeat(3, minmax(0,1fr))'), rule('.wx-grid'));
  check('.wx-cell 用 min-width:0（长天气现象不撑破网格）',
    has('.wx-cell', 'min-width:0'));
  check('.wx-v 单行省略 overflow:hidden + text-overflow:ellipsis',
    has('.wx-v', 'overflow:hidden') && has('.wx-v', 'text-overflow:ellipsis'));
  check('.wx-cities 城市芯片换行排列（flex-wrap:wrap）',
    has('.wx-cities', 'flex-wrap:wrap'));
  check('.wx-city 有选中态 .wx-city.on',
    has('.wx-city.on', 'background:'));
  check('.wx-src 区分联网/离线状态色',
    has('.wx-src.net', 'color:') && has('.wx-src.sim', 'color:'));
  check('.wx-hint 有错误态 .wx-hint.bad',
    has('.wx-hint.bad', 'color:'));
  check('天气输入框可收缩 flex:1 1 120px + min-width:0',
    has('.wx-add input[type=text]', 'flex:1 1 120px') &&
    has('.wx-add input[type=text]', 'min-width:0'));
  /* 窄容器兜底：@media (max-width:400px) 内 .dev-card.wide 退回单列 */
  const cleanCss = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const mq400 = /@media\s*\(max-width:\s*400px\)\s*\{([\s\S]*?)\n\}/.exec(cleanCss);
  check('窄容器兜底：宽卡片在≤400px 退回单列',
    !!mq400 && /grid-column:\s*span\s*1/.test(mq400[1]),
    mq400 ? mq400[1].trim().slice(0, 60) : '未找到 @media (max-width:400px)');
  check('窄容器兜底：天气数据网格降为两列',
    !!mq400 && /\.wx-grid\{grid-template-columns:repeat\(2,\s*minmax\(0,1fr\)\)/.test(mq400[1]));

  /* ========== 2. 卡片内固定宽元素已改为响应式 ========== */
  console.log('\n=== 2. 卡片内固定宽元素响应式 ===');
  SB.setDevices(['car', 'camera', 'rgbStrip', 'remote']);
  await new Promise(r => setTimeout(r, 200));
  const carMap = doc.getElementById('car-map');
  check('小车地图 canvas 使用 max-width + aspect-ratio',
    !!carMap && /max-width:\s*150px/.test(carMap.getAttribute('style') || '') &&
    /aspect-ratio:\s*150\s*\/\s*92/.test(carMap.getAttribute('style') || ''),
    carMap && carMap.getAttribute('style'));
  const camScreen = doc.querySelector('#cam-view .cam-screen');
  /* 第二十四轮起 AI 摄像头改为「左上图标 + 右侧画面」三段式，
     画面比例由 .cam-viewbox 的 aspect-ratio 承担（兜底占位隐藏后不塌陷） */
  check('摄像头画面使用 aspect-ratio 且宽度自适应',
    !!camScreen && /width:\s*100%/.test(R['.cam-screen'].join('')) &&
    /aspect-ratio:\s*16\s*\/\s*9/.test(R['.cam-viewbox'].join('')),
    R['.cam-viewbox'] && R['.cam-viewbox'].join(''));
  const camView = doc.getElementById('cam-view');
  check('摄像头容器随卡片宽度自适应（flex + min-width:0）',
    !!camView && /flex:\s*1 1 auto/.test(R['.cam-viewbox'].join('')) &&
    /min-width:\s*0/.test(R['.cam-viewbox'].join('')),
    R['.cam-viewbox'] && R['.cam-viewbox'].join(''));

  /* ========== 2b. 宽卡片设备清单与图标尺寸 ========== */
  console.log('\n=== 2b. 宽卡片（大卡）设备 ===');
  /* 第二十三轮新增：AI 摄像头也改为两格大卡 */
  /* 第五十二轮：把「控件多、单列会被顶到 200px+ 高」的执行器也升为宽卡片 */
  /* 第六十一轮：MQTT（三个输入框 + 两个通道按钮）与画笔（色块 + 三项读数）
     也改成两格宽卡片 */
  /* 第七十二轮：ml5（取景框 + 五个能力按钮）也是两格宽卡片 */
  /* 第八十轮：掌控IOT（局域网设备列表 + 收发记录）也是大卡 */
  const WIDE_EXPECTED = ['car', 'camera', 'rgbStrip', 'traceCar', 'remote', 'weather',
    'ledModule', 'relay', 'pir', 'fan', 'angle', 'tracker', 'powerMeter', 'gravity',
    'mqtt', 'pen', 'ml5', 'iot'];
  SB.setDevices(ZKB.DEVICE_LIST.map(d => d.id));
  await new Promise(r => setTimeout(r, 300));
  const allCards = [...doc.querySelectorAll('#sim-devices .dev-card')];
  const wideCards = allCards.filter(c => c.classList.contains('wide'));
  check('宽卡片设备为 ' + WIDE_EXPECTED.join('/'),
    wideCards.length === WIDE_EXPECTED.length &&
    WIDE_EXPECTED.every(id => wideCards.some(c => c.dataset.dev === id)),
    wideCards.map(c => c.dataset.dev).join(','));
  check('其余设备均为常规卡片',
    allCards.length - wideCards.length === ZKB.DEVICE_LIST.length - WIDE_EXPECTED.length,
    (allCards.length - wideCards.length) + ' 张常规');
  /* 宽卡片图标 88px、常规卡片 64px */
  const wrongIco = allCards.filter(c => {
    /* 第五十二轮：带仿真画面的卡片不并排静态图标，跳过 */
    if (!c.querySelector('.card-icon')) return false;
    const sv = c.querySelector('.card-icon svg');
    if (!sv) return true;
    const want = c.classList.contains('wide') ? '88' : '64';
    return sv.getAttribute('width') !== want || sv.getAttribute('height') !== want;
  }).map(c => c.dataset.dev + '=' + (c.querySelector('.card-icon svg') || {}).getAttribute?.('width'));
  check('常规图标 64px、宽卡片图标 88px', wrongIco.length === 0, wrongIco.join(','));
  /* 宽卡片不改变渲染顺序（仍按添加顺序） */
  const order = allCards.map(c => c.dataset.dev);
  check('卡片顺序与添加顺序一致', order.join(',') === ZKB.DEVICE_LIST.map(d => d.id).join(','));

  /* ========== 3. 卡片 DOM 结构完整性 ========== */
  console.log('\n=== 3. 卡片结构完整性 ===');
  const ALL = ZKB.DEVICE_LIST.map(d => d.id);
  SB.setDevices(ALL);
  await new Promise(r => setTimeout(r, 300));
  const cards = [...doc.querySelectorAll('#sim-devices .dev-card')];
  check('全部设备均渲染出卡片', cards.length === ALL.length, cards.length + '/' + ALL.length);
  const badIcon = cards.filter(c => {
    /* 第五十二轮：带仿真画面的卡片不并排静态图标，跳过 */
    const ic = c.querySelector('.card-icon');
    if (!ic) return false;
    const sv = ic.querySelector('svg');
    if (!sv) return true;
    const w = parseInt(sv.getAttribute('width'), 10), h = parseInt(sv.getAttribute('height'), 10);
    const want = c.classList.contains('wide') ? 88 : 64;
    /* SVG 自身必须正方形，且与卡片类型对应 */
    return w !== want || h !== want;
  }).map(c => c.dataset.dev);
  check('每张卡片图标为正方形 SVG（常规 64 / 宽卡片 88）', badIcon.length === 0, badIcon.join(','));
  const noHead = cards.filter(c => !c.querySelector('.card-head')).map(c => c.dataset.dev);
  check('每张卡片都有 card-head', noHead.length === 0, noHead.join(','));
  const noDel = cards.filter(c => !c.querySelector('.card-del')).map(c => c.dataset.dev);
  check('每张卡片都有删除按钮', noDel.length === 0, noDel.join(','));
  const dupId = cards.map(c => c.id).filter((v, i, a) => a.indexOf(v) !== i);
  check('卡片 id 无重复', dupId.length === 0, dupId.join(','));

  /* ========== 4. 切换各情景 → 联动设备卡片结构完好 ========== */
  console.log('\n=== 4. 情景切换联动设备卡片 ===');
  const sceneKeys = Object.keys(SCENES);
  const sceneProblems = [];
  for (const k of sceneKeys) {
    const sc = SCENES[k];
    if (!sc.devices || !sc.devices.length) continue;
    Stage.applyScene(k, true);
    await new Promise(r => setTimeout(r, 60));
    const host = doc.getElementById('sim-devices');
    const cs = [...host.querySelectorAll('.dev-card')];
    sc.devices.forEach(d => {
      if (!cs.some(c => c.dataset.dev === d)) sceneProblems.push(k + ' 缺 ' + d);
    });
    cs.forEach(c => {
      /* 第五十二轮：带仿真画面的卡片（LED / 继电器 / 风扇 / 角度…）
         不再并排静态图标，改为控件区里的动态画面（.led-sim / .fan-wrap …），
         所以这里分两种：有 .card-icon 的照旧校验尺寸，没有的必须能找到仿真画面。 */
      const ic = c.querySelector('.card-icon'), sv = ic && ic.querySelector('svg');
      if (!ic) {
        /* 第八十轮：掌控IOT 大卡自带标题栏 + 局域网设备列表 */
        if (!c.querySelector('.ctrl-row, .led-sim, .relay-box, .pir-radar, .fan-wrap, .rotor-wrap, .servo-wrap, .ang-dial, .trk-row, .ml5-card-view, .iot-sim-head, .mqtt-grid, .mqtt-top')) {
          sceneProblems.push(k + ' 缺画面 ' + c.dataset.dev);
        }
        return;
      }
      const want = c.classList.contains('wide') ? '88' : '64';
      if (!sv || sv.getAttribute('width') !== want) sceneProblems.push(k + ' 图标异常 ' + c.dataset.dev);
      if (!c.querySelector('.card-head')) sceneProblems.push(k + ' 缺 head ' + c.dataset.dev);
      if (!c.querySelector('.card-del')) sceneProblems.push(k + ' 缺 del ' + c.dataset.dev);
    });
    /* 卡片不得出现 scrollWidth 明显超过 clientWidth（横向溢出）—— jsdom 下恒为 0，
       这里改为校验卡片盒模型声明式约束已由 CSS 覆盖（见第 1 节）*/
  }
  check('所有情景联动设备均正常渲染卡片', sceneProblems.length === 0, sceneProblems.slice(0, 5).join(' | '));

  /* ========== 5. 图标定义本身保持正方形 viewBox ========== */
  console.log('\n=== 5. 设备图标 viewBox ===');
  const badVb = [];
  Object.keys(ZKB.DEVICE_LIST.reduce((m, d) => { m[d.id] = 1; return m; }, {})).forEach(id => {
    const html = ZKB.deviceIcon(id, 64);
    const m = /viewBox="([\d.\s-]+)"/.exec(html || '');
    if (!m) { badVb.push(id + '(无 viewBox)'); return; }
    const p = m[1].trim().split(/\s+/).map(Number);
    const w = p[2] - p[0], h = p[3] - p[1];
    if (w !== h) badVb.push(id + ' ' + w + '×' + h);
  });
  check('全部设备图标 viewBox 为正方形', badVb.length === 0, badVb.join(','));

  /* ========== 5b. 天气大卡：六项数据 + 手动添加城市 + 积木同步 ========== */
  console.log('\n=== 5b. 天气大卡（两格卡 / 六项数据 / 手动添加城市） ===');
  SB.setDevices(['weather']);
  await new Promise(r => setTimeout(r, 400));
  const wx = doc.getElementById('card-weather');
  check('天气卡片已渲染', !!wx);
  check('天气卡片为两格大卡', !!wx && wx.classList.contains('wide'),
    wx && wx.className);
  /* 六项气象数据 */
  const WX_KEYS = ['text', 'high', 'low', 'humidity', 'wind', 'windLevel'];
  const missingCell = WX_KEYS.filter(k => !wx.querySelector('[data-wx="' + k + '"]'));
  check('六项气象数据单元格齐全（现象/最高/最低/湿度/风向/风力）',
    missingCell.length === 0, missingCell.join(','));
  const missingVal = WX_KEYS.filter(k => !wx.querySelector('#wx-' + k));
  check('六项数值输出节点齐全', missingVal.length === 0, missingVal.join(','));
  /* 城市库 */
  const wxCities = [...wx.querySelectorAll('#wx-cities .wx-city')].map(e => e.getAttribute('data-city'));
  check('城市库渲染出内置城市', wxCities.length >= 6, wxCities.join(','));
  check('内置城市顺序不变',
    wxCities.slice(0, 6).join(',') === '北京,上海,广州,深圳,杭州,长沙', wxCities.slice(0, 6).join(','));
  /* 手动添加城市 */
  const wxInput = wx.querySelector('#wx-new');
  const wxAddBtn = wx.querySelector('#wx-add-btn');
  check('手动添加城市输入框存在', !!wxInput);
  check('手动添加城市按钮存在', !!wxAddBtn);
  check('移除按钮提示文案存在',
    (wx.querySelector('.wx-hint') || {}).textContent === '点击 × 可移除手动添加的城市',
    (wx.querySelector('.wx-hint') || {}).textContent);
  /* 添加内置城市名 → 应提示重复 */
  wxInput.value = '上海';
  wxAddBtn.dispatchEvent(new win.Event('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 200));
  check('重复添加已收录城市被拦截',
    /已在列表中/.test(wx.querySelector('#wx-msg').textContent),
    wx.querySelector('#wx-msg').textContent);
  /* 空输入 → 提示 */
  wxInput.value = '   ';
  wxAddBtn.dispatchEvent(new win.Event('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 100));
  check('空城市名被拦截并提示',
    /请先输入城市名/.test(wx.querySelector('#wx-msg').textContent),
    wx.querySelector('#wx-msg').textContent);
  /* 点击城市芯片 → 查询并回填六项 */
  const chip = wx.querySelector('#wx-cities .wx-city[data-city="杭州"]');
  chip.dispatchEvent(new win.Event('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 600));
  const filled = WX_KEYS.filter(k => {
    const el = wx.querySelector('#wx-' + k);
    return !el || el.textContent === '—' || !el.textContent;
  });
  check('点击城市后六项数据全部回填', filled.length === 0,
    filled.map(k => k + '=' + ((wx.querySelector('#wx-' + k) || {}).textContent)).join(','));
  check('查询后选中态城市为杭州',
    (wx.querySelector('#wx-cities .wx-city.on') || {}).getAttribute?.('data-city') === '杭州',
    (wx.querySelector('#wx-cities .wx-city.on') || {}).getAttribute?.('data-city'));
  check('最高/最低温带℃单位',
    /℃$/.test(wx.querySelector('#wx-high').textContent) &&
    /℃$/.test(wx.querySelector('#wx-low').textContent),
    wx.querySelector('#wx-high').textContent + ' / ' + wx.querySelector('#wx-low').textContent);
  check('湿度带%单位', /%$/.test(wx.querySelector('#wx-humidity').textContent),
    wx.querySelector('#wx-humidity').textContent);
  check('风力带「级」单位', /级$/.test(wx.querySelector('#wx-windLevel').textContent),
    wx.querySelector('#wx-windLevel').textContent);
  check('数据来源标签已标注（联网/离线模拟）',
    /联网数据|离线模拟/.test(wx.querySelector('#v-weather-src').textContent),
    wx.querySelector('#v-weather-src').textContent);
  /* 数据同步到积木区：真实搭一个 zk_weather 积木跑程序，逐一验证六项都能取到值 */
  const hwsWx = new win.Blockly.Workspace();
  const startWx = hwsWx.newBlock('zk_when_start');
  const wxBlk = hwsWx.newBlock('zk_weather');
  startWx.nextConnection.connect(wxBlk.previousConnection);
  /* 城市输入接一个文本块「杭州」，六项下拉依次运行 */
  const cityBlk = hwsWx.newBlock('text');
  cityBlk.setFieldValue('杭州', 'TEXT');
  wxBlk.getInput('CITY').connection.connect(cityBlk.outputConnection);
  let geoSettled;
  const wxVals = {};
  let wxErr = '';
  for (const k of ['text', 'high', 'low', 'humidity', 'wind', 'windLevel']) {
    wxBlk.setFieldValue(k, 'K');
    try {
      ZKB.SimEngine.stop();
      ZKB.SimEngine.run(hwsWx);
      await new Promise(r => setTimeout(r, 260));
      const wr = ZKB.state.net.weatherResult;
      wxVals[k] = wr ? wr[k] : undefined;
    } catch (e) { wxErr = k + ': ' + ((e && e.message) || e); break; }
  }
  ZKB.SimEngine.stop();
  check('六项数据均同步到积木运行时（weatherResult）',
    !wxErr && Object.keys(wxVals).length === 6 && Object.keys(wxVals).every(k => {
      const v = wxVals[k];
      return v !== undefined && v !== null && String(v).length > 0;
    }), wxErr || JSON.stringify(wxVals));
  check('积木运行时同步的城市为杭州',
    ZKB.state.net.weatherCity === '杭州', ZKB.state.net.weatherCity);
  /* 蒲福风级 / 16 方位风向换算
     蒲福风级（WMO）：0级 <1；1级 1~5；2级 6~11；3级 12~19；4级 20~28；5级 29~38；
     6级 39~49；7级 50~61；8级 62~74；9级 75~88；10级 89~102；11级 103~117；12级 ≥118 */
  check('蒲福风级换算正确（0→0级，1→1级，…，118→12级）',
    [[0, 0], [0.9, 0], [1, 1], [5, 1], [6, 2], [11, 2], [12, 3], [19, 3],
    [20, 4], [28, 4], [29, 5], [38, 5], [39, 6], [49, 6], [50, 7], [61, 7],
    [62, 8], [74, 8], [75, 9], [88, 9], [89, 10], [102, 10], [103, 11],
    [117, 11], [118, 12], [200, 12]].every(p => ZKB.Weather.beaufort(p[0]) === p[1]),
    [[0, 1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118]]
      .map(v => v + '→' + ZKB.Weather.beaufort(v)).join(' '));
  check('16 方位风向换算正确',
    ZKB.Weather.windDir(0) === '北风' && ZKB.Weather.windDir(45) === '东北风' &&
    ZKB.Weather.windDir(180) === '南风' && ZKB.Weather.windDir(270) === '西风',
    [0, 45, 180, 270].map(v => v + '→' + ZKB.Weather.windDir(v)).join(' '));
  /* 移除内置城市应被拒绝 */
  const rmRes = ZKB.Weather.removeCity('杭州');
  check('内置城市不可移除', rmRes.ok === false && /不可移除/.test(rmRes.msg), rmRes.msg);
  /* 地理编码 Promise 必须能settle（曾因 setTimeout 回调拿不到 resolve 而永不返回）*/
  const realFetch = win.fetch;
  win.fetch = undefined;                       /* 断网→ 走快速 null 分支 */
  geoSettled = 'pending';
  await ZKB.Weather.geocode('成都').then(() => { geoSettled = 'resolved'; });
  check('断网时地理编码仍能返回（Promise 不悬挂）', geoSettled === 'resolved', geoSettled);
  win.fetch = function () { return Promise.reject(new Error('offline')); };
  geoSettled = 'pending';
  await ZKB.Weather.geocode('昆明').then(() => { geoSettled = 'resolved'; });
  check('fetch 失败时地理编码也能返回（Promise 不悬挂）', geoSettled === 'resolved', geoSettled);
  check('地理编码失败返回 null（调用方据此走离线分支）',
    (await ZKB.Weather.geocode('昆明')) === null);
  win.fetch = realFetch;
  /* 添加不存在的城市应给出可读提示 */
  win.fetch = function () {
    return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ results: [] }); } });
  };
  const badAdd = await ZKB.Weather.addCity('不存在的城市名xyz');
  check('添加查不到的城市时给出可读提示',
    badAdd.ok === false && /未找到城市/.test(badAdd.msg), badAdd.msg);
  win.fetch = realFetch;

  /* ========== 6. 清理与还原 ========== */
  console.log('\n=== 6. 状态还原 ===');
  SB.setDevices([]);
  await new Promise(r => setTimeout(r, 100));
  check('设备可全部清空',
    doc.querySelectorAll('#sim-devices .dev-card').length === 0);
  check('清空后显示空提示',
    !!doc.querySelector('#sim-devices .empty-hint'));

  console.log('\n' + '='.repeat(60));
  console.log('第十八轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(60));
  server.close();
  process.exit(fail ? 1 : 0);
});