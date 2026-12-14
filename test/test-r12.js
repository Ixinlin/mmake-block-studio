/* 第十二轮测试：清空连接 / 更多硬件元素+素材库同步 / 硬件数据同步舞台 /
   小助手 OLED 文字图片灯光同步 / 超声波舞台测距 */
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
  const cssText = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  const LIB = ZKB.SceneLib.LIB;

  /* ========== 1. 清空连接 ========== */
  console.log('\n=== 1. 清空连接 ===');
  ZKB.Store.setLocal('zkb_connections_v1', [{ devId: 'dht', port: 'P13' }]);
  if (!ZKB.SimBoard.hasDevice('dht')) ZKB.SimBoard.addDevice('dht');
  ZKB.SimBoard.setConnected({ dht: 'P13' });
  await new Promise(r => setTimeout(r, 300));
  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));
  check('打开后已加载设备连线（dht→P13）', ZKB.SimBoard.portOf('dht') === 'P13',
    ZKB.SimBoard.portOf('dht'));
  check('设备连线已绘制（.wl-link）', !!doc.querySelector('.wl-link[data-dev="dht"]'));
  const raw0 = ZKB.Store.getLocal('zkb_connections_v1') || [];
  check('金手指默认连线已补齐（共 6 条）', raw0.length === 6, raw0.length + '');

  doc.getElementById('wl-clear').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 400));
  check('清空后设备连接断开', !ZKB.SimBoard.isConnected('dht'));
  const raw1 = ZKB.Store.getLocal('zkb_connections_v1') || [];
  check('清空后仅保留 5 条金手指连线（已持久化）',
    raw1.length === 5 && raw1.every(c => c.board), JSON.stringify(raw1.length));
  check('清空后画布无设备连接线', !doc.querySelector('.wl-link[data-dev="dht"]'));
  check('金手指连线仍在画布上',
    doc.getElementById('wl-links').innerHTML.indexOf('<path') >= 0);
  ZKB.WireLib.close();

  /* ========== 2. 更多硬件元素 + 素材库同步 ========== */
  console.log('\n=== 2. 更多硬件元素 + 素材库同步 ===');
  const NEW_KEYS = ['servoArm', 'dcMotor', 'colorSensor', 'as7341Sensor', 'aiCamera',
    'micSensor', 'lightSensor', 'angleSensor', 'pm25Sensor', 'baroSensor',
    'irTxModule', 'irRemote'];
  NEW_KEYS.forEach(k => {
    check('元素存在：' + k + '（' + (LIB[k] && LIB[k].name) + '）',
      !!LIB[k] && LIB[k].cat === '智能硬件' && typeof LIB[k].build === 'function' &&
      typeof LIB[k].label === 'function');
  });
  check('素材库分类含「智能硬件」', ZKB.SceneLib.cats().indexOf('智能硬件') >= 0,
    ZKB.SceneLib.cats().join(','));
  /* 第二十九轮新增了 compass（指南针）、satellite（卫星）两个智能硬件元素，
     数量由 12 变为 14。
     第五十轮又补了 pirSensor（人体红外）与 mp3Box（MP3 模块），变为 16。 */
  check('「智能硬件」分类共 16 个元素',
    ZKB.SceneLib.byCat('智能硬件').length === 16,
    ZKB.SceneLib.byCat('智能硬件').length + '');
  /* 素材库弹窗同步展示 */
  ZKB.MatLib.show();
  await new Promise(r => setTimeout(r, 500));
  const mb = doc.getElementById('mat-ele-builtin');
  check('素材库出现「智能硬件」分组', mb && mb.innerHTML.indexOf('智能硬件') >= 0);
  check('素材库可点到舵机元素', mb && mb.innerHTML.indexOf('data-kind="servoArm"') >= 0);
  check('素材库可点到红外遥控器元素', mb && mb.innerHTML.indexOf('data-kind="irRemote"') >= 0);
  ZKB.MatLib.hide();

  /* 添加设备 → 舞台出现对应新元素 */
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 300));
  ['servo', 'motor', 'color', 'camera', 'mic', 'lightExt', 'angle', 'pm25',
    'baro', 'irTx', 'remote', 'fan'].forEach(d => ZKB.SimBoard.addDevice(d));
  await new Promise(r => setTimeout(r, 800));
  const its2 = ZKB.Stage.getItems();
  const DEV2ELE = {
    servo: 'servoArm', motor: 'dcMotor', color: 'colorSensor', camera: 'aiCamera',
    mic: 'micSensor', lightExt: 'lightSensor', angle: 'angleSensor', pm25: 'pm25Sensor',
    baro: 'baroSensor', irTx: 'irTxModule', remote: 'irRemote',
    /* 第五十轮：原来映射到 'fan'，但元素库里没有这个 key，
       风扇设备在舞台上永远不出现（映射是死的）。改用「节能风扇」元素。 */
    fan: 'energyFan'
  };
  Object.keys(DEV2ELE).forEach(d => {
    check('设备 ' + d + ' → 舞台元素 ' + DEV2ELE[d],
      its2.some(i => i.dev === d && i.k === DEV2ELE[d]),
      its2.filter(i => i.dev === d).map(i => i.k).join(',') || '未出现');
  });

  /* ========== 3. 硬件数据同步到舞台设备 ========== */
  console.log('\n=== 3. 硬件数据同步到舞台设备 ===');
  st.devices.servo.angle = 45;
  check('舵机标签同步角度', LIB.servoArm.label(st) === '舵机·45°', LIB.servoArm.label(st));
  check('舵机外观含角度读数', LIB.servoArm.build(st).indexOf('45°') >= 0);
  st.devices.motor.vel = 60;
  check('电机标签同步正转', LIB.dcMotor.label(st) === '电机·正转60', LIB.dcMotor.label(st));
  st.devices.motor.vel = -30;
  check('电机标签同步反转', LIB.dcMotor.label(st) === '电机·反转30', LIB.dcMotor.label(st));
  /* tick 旋转扇叶 */
  const mWrap = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
  mWrap.innerHTML = LIB.dcMotor.build(st);
  LIB.dcMotor.tick(mWrap, st, 1.5);
  const spinTr = mWrap.querySelector('.spin').getAttribute('transform') || '';
  check('电机 tick 驱动扇叶旋转', /rotate\(-?\d/.test(spinTr), spinTr || '无 transform');
  st.devices.color.name = 'red'; st.devices.color.r = 255; st.devices.color.g = 30; st.devices.color.b = 30;
  check('颜色传感器标签同步', LIB.colorSensor.label(st) === '颜色·红色', LIB.colorSensor.label(st));
  check('颜色传感器外观含颜色', LIB.colorSensor.build(st).indexOf('rgb(255,30,30)') >= 0);
  st.devices.lightExt.v = 3000;
  check('光线传感器标签同步', LIB.lightSensor.label(st) === '光照 3000');
  st.devices.remote.dir = 'up';
  check('遥控器标签同步方向', LIB.irRemote.label(st) === '遥控·上', LIB.irRemote.label(st));
  check('遥控器外观高亮方向键', LIB.irRemote.build(st).indexOf('#e8c24a') >= 0);
  st.devices.camera.label = '猫';
  check('AI 摄像头标签同步识别目标', LIB.aiCamera.label(st) === '识别：猫');

  /* ========== 4. 小助手同步显示文字/图片/灯光 ========== */
  console.log('\n=== 4. 小助手 OLED 同步 ===');
  const ver0 = st.oledVer || 0;
  ZKB.SimEngine.oled.text('你好掌控板', 0, 0, true);
  check('绘制文字后 oledLive=true', st.oledLive === true);
  check('绘制文字后版本号递增', (st.oledVer || 0) > ver0, ver0 + '→' + st.oledVer);
  check('记录最近文字', st.oledLastText === '你好掌控板', st.oledLastText);
  ZKB.Stage.refreshAssistant();
  await new Promise(r => setTimeout(r, 200));
  const asst = doc.getElementById('zk-assistant');
  check('小助手屏幕镜像 OLED（image 元素）',
    asst && asst.innerHTML.indexOf('<image') >= 0);
  check('小助手屏幕下方显示文字', asst && asst.innerHTML.indexOf('你好掌控板') >= 0);
  /* 灯光同步（RGB 三灯） */
  st.rgb.dots[0] = [255, 0, 0]; st.rgb.brightness = 1;
  ZKB.Stage.refreshAssistant();
  await new Promise(r => setTimeout(r, 200));
  check('小助手 RGB 灯同步红色',
    doc.getElementById('zk-assistant').innerHTML.indexOf('rgb(255,0,0)') >= 0);
  /* 清屏后回退（不再镜像） */
  ZKB.SimEngine.oled.clear();
  check('清屏后 oledLive=false', st.oledLive === false);

  /* ========== 5. 超声波舞台测距 ========== */
  console.log('\n=== 5. 超声波舞台测距 ===');
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 300));
  /* 隔离：只保留超声波设备，避免其它联动元素成为障碍物干扰测距 */
  ZKB.SimBoard.getDevices().forEach(d => {
    if (d !== 'ultrasonic') ZKB.SimBoard.removeDevice(d);
  });
  if (!ZKB.SimBoard.hasDevice('ultrasonic')) ZKB.SimBoard.addDevice('ultrasonic');
  await new Promise(r => setTimeout(r, 600));
  ZKB.Stage.syncDevices();
  await new Promise(r => setTimeout(r, 300));
  const uItem = ZKB.Stage.getItems().filter(i => i.k === 'ultraSensor')[0];
  check('超声波传感器元素已在舞台', !!uItem);
  /* 正前方 120px 处放一个行人（传感器 w=86 → 前沿 x+86） */
  ZKB.Stage.add('pedestrian', uItem.x + 86 + 120, uItem.y - 20);
  await new Promise(r => setTimeout(r, 200));
  ZKB.Stage.ultraScan();
  const u = st.devices.ultrasonic;
  check('命中前方行人', u._hit === true && u._target === '行人',
    'hit=' + u._hit + ' target=' + u._target);
  check('距离 ≈ 60cm（120px ÷ 2px/cm）', Math.abs(u.cm - 60) <= 2, u.cm + 'cm');
  check('标签显示「距行人 60cm」', LIB.ultraSensor.label(st) === '距行人 ' + u.cm + 'cm',
    LIB.ultraSensor.label(st));
  const beamSvg = LIB.ultraSensor.build(st);
  check('元素画出测距波束（实线+命中点）',
    beamSvg.indexOf('<line') >= 0 && beamSvg.indexOf('<circle') >= 0);
  /* 行人更近 → 距离变近、波束变红（<30cm） */
  const ped = ZKB.Stage.getItems().filter(i => i.k === 'pedestrian')[0];
  ZKB.Stage.remove(ped.uid);
  ZKB.Stage.add('streetTree', uItem.x + 86 + 40, uItem.y - 30);
  await new Promise(r => setTimeout(r, 200));
  ZKB.Stage.ultraScan();
  check('命中路树且距离 ≈ 20cm',
    u._hit === true && u._target === '路树' && Math.abs(u.cm - 20) <= 2,
    u._target + ' ' + u.cm + 'cm');
  check('距离过近波束变红', LIB.ultraSensor.build(st).indexOf('#ff5d5d') >= 0);
  /* 旋转 180°（朝左）→ 右侧障碍物不再命中 */
  const uItem2 = ZKB.Stage.getItems().filter(i => i.k === 'ultraSensor')[0];
  uItem2.rot = 180;
  ZKB.Stage.ultraScan();
  check('旋转 180° 后不再命中右侧障碍', u._hit === false && u.cm === 200,
    'hit=' + u._hit + ' cm=' + u.cm);
  check('未命中时标签「前方无障碍」', LIB.ultraSensor.label(st) === '前方无障碍',
    LIB.ultraSensor.label(st));
  check('未命中时画淡虚线波束', /stroke-dasharray/.test(LIB.ultraSensor.build(st)));
  uItem2.rot = 0;
  /* 背景类元素（马路/斑马线）不计入障碍 */
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 200));
  ZKB.Stage.syncDevices();   /* clear 后重新补回超声波联动元素 */
  await new Promise(r => setTimeout(r, 300));
  const uItem3 = ZKB.Stage.getItems().filter(i => i.k === 'ultraSensor')[0];
  check('重新同步后超声波元素仍在', !!uItem3);
  if (uItem3) {
    ZKB.Stage.add('road', 0, uItem3.y - 40);
    ZKB.Stage.add('crosswalk', uItem3.x + 40, uItem3.y - 10);
    ZKB.Stage.add('pedestrian', uItem3.x + 86 + 100, uItem3.y - 20);
    await new Promise(r => setTimeout(r, 200));
    ZKB.Stage.ultraScan();
    check('马路/斑马线不遮挡：命中 100px 外行人（≈50cm）',
      u._hit === true && u._target === '行人' && Math.abs(u.cm - 50) <= 2,
      u._target + ' ' + u.cm + 'cm');
  }

  console.log('\n' + '='.repeat(46));
  console.log('第十二轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(46));
  dom.window.close(); server.close();
  process.exit(fail > 0 ? 1 : 0);
});
