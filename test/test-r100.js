/* ============================================================
 * 第一百轮测试：舞台路灯元素 + 拓展库 LED 等模块联动开关灯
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
  console.log('第一百轮：舞台路灯 / LED 联动开关灯 / 节能路灯情景');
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

  const W = dom.window, Z = W.ZKB, doc = W.document;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    scene: src('js/stage-scene.js'), stage: src('js/stage.js'),
    engine: src('js/sim-engine.js'), html: src('index.html'),
    repo: src('tools/build-repo.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;
  const L = Z.SceneLib.LIB;
  const D = Z.state.devices;

  /* ============ A. 元素定义与素材库 ============ */
  section('A. 路灯元素已进入舞台素材库');
  check('★ 元素库新增 roadLamp', !!L.roadLamp);
  check('★ 元素名称就是「路灯」', L.roadLamp && L.roadLamp.name === '路灯', L.roadLamp && L.roadLamp.name);
  check('★ 归入「校园」分类，尺寸 150×240',
    L.roadLamp && L.roadLamp.cat === '校园' && L.roadLamp.w === 150 && L.roadLamp.h === 240);
  check('★ 路灯是动态 + 可点击元素',
    L.roadLamp && L.roadLamp.dynamic === true && L.roadLamp.clickable === true);
  check('★ 素材库 keys()/byCat() 都能找到路灯',
    Z.SceneLib.keys().includes('roadLamp') && Z.SceneLib.byCat('校园').includes('roadLamp'));
  check('★ 缩略图已自动生成', typeof L.roadLamp.thumb === 'function' && L.roadLamp.thumb().indexOf('<') >= 0);
  check('★ 老元素「校园灯」保留，老工程不炸', !!L.streetLamp && L.streetLamp.name === '校园灯');
  check('★ 新增「节能路灯」预置情景',
    !!Z.SceneLib.SCENES.nightRoad && Z.SceneLib.SCENES.nightRoad.name === '节能路灯');
  check('★ 情景里摆了两盏路灯并预置 LED / 光线设备',
    Z.SceneLib.SCENES.nightRoad.items.filter(i => i.k === 'roadLamp').length === 2 &&
    Z.SceneLib.SCENES.nightRoad.devices.includes('ledModule') &&
    Z.SceneLib.SCENES.nightRoad.devices.includes('lightExt'));

  /* ============ B. 与 LED 等灯源联动 ============ */
  section('B. LED 模块等灯源联动判定');
  check('★ 联动判定函数已导出', typeof Z.SceneLib.roadLampOn === 'function' &&
    typeof Z.SceneLib.roadLampSource === 'function');
  D.ledModule = { bright: 60, on: false };
  check('★ LED 模块默认亮度 60% → 路灯亮', Z.SceneLib.roadLampOn(Z.state) &&
    Z.SceneLib.roadLampSource(Z.state) === 'LED 60%', Z.SceneLib.roadLampSource(Z.state));
  D.ledModule = { bright: 80, on: true };
  check('★ LED 打开 → 路灯亮', Z.SceneLib.roadLampOn(Z.state));
  D.ledModule = { bright: 0, on: false };
  check('★ LED 关闭 → 路灯灭（程序说了算）', !Z.SceneLib.roadLampOn(Z.state));
  Z.state.sceneFlags = Z.state.sceneFlags || {};
  Z.state.sceneFlags.lamp = true;
  check('★ 场景开关也能点亮路灯', Z.SceneLib.roadLampOn(Z.state) &&
    Z.SceneLib.roadLampSource(Z.state) === '场景开关');
  Z.state.sceneFlags.lamp = false;
  D.relay = { on: true };
  check('★ 继电器通路 → 路灯亮', Z.SceneLib.roadLampOn(Z.state));
  D.relay = { on: false };
  D.rgbStrip = { r: 20, g: 180, b: 60, leds: null };
  check('★ RGB 灯带点亮 → 路灯亮', Z.SceneLib.roadLampOn(Z.state));
  check('★ 路灯取灯带颜色着色',
    Z.SceneLib.roadLampColor(Z.state).join(',') === '20,180,60',
    Z.SceneLib.roadLampColor(Z.state).join(','));
  D.rgbStrip = { r: 0, g: 0, b: 0, leds: [{ on: 1, r: 5, g: 6, b: 7 }] };
  check('★ 逐颗灯带亮也能联动', Z.SceneLib.roadLampOn(Z.state) &&
    Z.SceneLib.roadLampColor(Z.state).join(',') === '5,6,7');
  D.rgbStrip = { r: 0, g: 0, b: 0, leds: null };

  /* ============ C. 无灯源时走光控（湘科版节能路灯） ============ */
  section('C. 光线感应兜底');
  delete D.ledModule; delete D.relay; delete D.rgbStrip;
  Z.state.sceneFlags.lamp = false;
  /* 拓展光线传感器优先于板载，两个读数都调到「天黑」 */
  D.lightExt = { v: 100 };
  Z.state.light = 100;
  check('★ 天黑（light<400）→ 路灯自动亮', Z.SceneLib.roadLampOn(Z.state) &&
    Z.SceneLib.roadLampSource(Z.state) === '', Z.SceneLib.roadLampSource(Z.state));
  D.lightExt.v = 3000;
  Z.state.light = 3000;
  check('★ 光线充足 → 路灯灭', !Z.SceneLib.roadLampOn(Z.state));

  /* ============ D. SVG 渲染与点击开关 ============ */
  section('D. 路灯渲染与手动开关');
  var offSVG = L.roadLamp.build(Z.state);
  check('★ 灭灯状态不画光晕', offSVG.indexOf('lamp-glow') < 0);
  D.lightExt.v = 100;
  Z.state.light = 100;
  var onSVG = L.roadLamp.build(Z.state);
  check('★ 亮灯状态有呼吸光晕 / 光锥 / 地面光斑',
    onSVG.indexOf('class="lamp-glow"') >= 0 && onSVG.indexOf('opacity=".13"') >= 0 &&
    onSVG.indexOf('rx="42" ry="9"') >= 0);
  check('★ 亮灯标签说明来源', L.roadLamp.label(Z.state).indexOf('光控') >= 0,
    L.roadLamp.label(Z.state));
  D.ledModule = { bright: 55, on: true };
  check('★ 亮灯标签带 LED 亮度', L.roadLamp.label(Z.state).indexOf('LED 55%') >= 0,
    L.roadLamp.label(Z.state));
  check('★ 舞台点击接口已导出', typeof Z.Stage.clickItem === 'function');
  var it = Z.Stage.add('roadLamp', 300, 190, true);
  check('★ 路灯可添加到舞台', !!it && it.k === 'roadLamp');
  Z.Stage.clickItem(it);
  check('★ 点击路灯 → 关灯并写回 LED 模块',
    D.ledModule.bright === 0 && D.ledModule.on === false, JSON.stringify(D.ledModule));
  Z.Stage.clickItem(it);
  check('★ 再点一次 → 开灯并恢复亮度',
    D.ledModule.bright === 55 && D.ledModule.on === true, JSON.stringify(D.ledModule));
  check('★ 源码里点击行为确实处理 roadLamp', has(S.stage, "it.k === 'roadLamp'") &&
    has(S.stage, 'dev.ledModule'));

  /* ============ E. 版本与仓库同步登记 ============ */
  section('E. 版本与构建登记');
  check('★ 缓存版本升到 20261220b',
    has(S.html, '?v=20261220b') && !has(S.html, '?v=20261220a') &&
    (S.html.match(/\?v=20261220b/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R100 浏览器校验',
    has(S.repo, 'browser-check-r100.js'));
  check('★ 仓库同步脚本登记 R100 截图',
    has(S.repo, 'shot-r100-roadlamp-off.png') && has(S.repo, 'shot-r100-roadlamp-on.png'));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
