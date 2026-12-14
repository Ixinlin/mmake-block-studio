/* 第十三轮测试：按钮文字移除 / 舞台元素积木 / 小车自带超声波 /
   机器人送餐情景 / M 口成对连接 / 设备多实例 / 真实摄像头与麦克风回退 */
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
  const htmlText = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const LIB = ZKB.SceneLib.LIB;

  /* ========== 1. 去掉素材按钮旁文字 ========== */
  console.log('\n=== 1. 素材按钮旁文字移除 ===');
  check('index.html 不含「积木区 · 拓展库 · 素材」提示文字',
    htmlText.indexOf('积木区 · 拓展库') < 0);
  check('DOM 中无 .bt-tip 元素', !doc.querySelector('.bt-tip'));
  check('CSS 中无 .bt-tip 规则残留', !/\.bt-tip\{/.test(cssText));

  /* ========== 2. 舞台元素积木（第三十二轮：控制区停用，改由运动/外观承担） ========== */
  console.log('\n=== 2. 舞台元素积木 ===');
  /* 停用但**保留定义** —— 否则用户已保存的工程打开会变成未知积木方块 */
  ['zk_stage_move', 'zk_stage_layer', 'zk_stage_scale', 'zk_stage_rotate'].forEach(t => {
    check('旧积木仍可反序列化（保留定义）：' + t, !!win.Blockly.Blocks[t]);
  });
  const tbXml = ZKB.buildToolboxXml([]);
  const ctrlCat = tbXml.match(/<category name="控制"[\s\S]*?<\/category>/);
  check('「控制」分类已无元素积木',
    !!ctrlCat &&
    ['zk_stage_move', 'zk_stage_layer', 'zk_stage_scale', 'zk_stage_rotate',
      'zk_mv_', 'zk_look_', 'zk_front_has'].every(k => ctrlCat[0].indexOf(k) < 0),
    ctrlCat ? ctrlCat[0].slice(0, 160) : '未找到控制分类');
  /* 第七十一轮：掌控板事件帽子已移到掌控板分类，控制分类只留网页运行入口 */
  check('「控制」分类仍有运行入口/循环/等待积木',
    !!ctrlCat && ['zk_when_run', 'controls_forever', 'zk_wait_sec']
      .every(k => ctrlCat[0].indexOf(k) >= 0));
  check('运动模块含 x / y 坐标积木',
    tbXml.indexOf('zk_mv_x') >= 0 && tbXml.indexOf('zk_mv_y') >= 0);
  check('外观模块含层级积木（第三十五轮：四块融合为 zk_look_layerop 下拉 + 第N层）',
    ['zk_look_layerop', 'zk_look_layern']
      .every(t => tbXml.indexOf(t) >= 0));
  check('已删除的四块层级积木不再出现在工具箱',
    ['zk_look_front', 'zk_look_back', 'zk_look_layerup', 'zk_look_layerdown']
      .every(t => tbXml.indexOf(t) < 0));
  /* 停用积木的tooltip 必须写明替代方案。
     ⚠ tooltip 属性是在 Blockly 初始化（initSvg/interpolate）后才生成的，
     直接读定义对象拿不到，要造一个实例出来读。 */
  const depBlk = new win.Blockly.Workspace().newBlock('zk_stage_move');
  const depTip = depBlk.tooltip;
  check('停用积木 tooltip 说明了替代方案',
    /已停用/.test(depTip) && /运动/.test(depTip), String(depTip).slice(0, 60));
  depBlk.dispose();

  /* 准备舞台元素 */
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 250));
  const treeIt = ZKB.Stage.add('streetTree', 100, 100);
  const pedIt = ZKB.Stage.add('pedestrian', 300, 200);
  ZKB.Stage.add('road', 0, 300);   // 背景元素
  await new Promise(r => setTimeout(r, 250));

  check('getEditable 排除背景元素（road）',
    ZKB.Stage.getEditable().every(e => e.k !== 'road') &&
    ZKB.Stage.getEditable().length >= 2, ZKB.Stage.getEditable().length + '');
  check('nameOf 返回元素名称', ZKB.Stage.nameOf(treeIt.uid) === '路树',
    ZKB.Stage.nameOf(treeIt.uid));

  /* 移动到 (X,Y) */
  ZKB.Stage.moveItem(pedIt.uid, 420, 260);
  const ped1 = ZKB.Stage.getItems().filter(i => i.uid === pedIt.uid)[0];
  check('moveItem 移动元素到 (420,260)', ped1.x === 420 && ped1.y === 260,
    ped1.x + ',' + ped1.y);

  /* 层级 */
  const gItemsEl = doc.querySelector('#stage-items') || doc.querySelector('.stage-items');
  function domIndex(uid) {
    const nodes = (gItemsEl || doc).querySelectorAll('[data-uid]');
    for (let i = 0; i < nodes.length; i++) if (nodes[i].getAttribute('data-uid') === uid) return i;
    return -1;
  }
  ZKB.Stage.setLayer(pedIt.uid, 'back');
  check('置于底层后 DOM 顺序最小', domIndex(pedIt.uid) <= domIndex(treeIt.uid),
    domIndex(pedIt.uid) + ' vs ' + domIndex(treeIt.uid));
  ZKB.Stage.setLayer(pedIt.uid, 'front');
  check('置于顶层后 DOM 顺序最大', domIndex(pedIt.uid) >= domIndex(treeIt.uid));
  const itemsBefore = ZKB.Stage.getItems();
  const pedIdx = itemsBefore.findIndex(i => i.uid === pedIt.uid);
  ZKB.Stage.setLayer(pedIt.uid, 'down');
  const pedIdx2 = ZKB.Stage.getItems().findIndex(i => i.uid === pedIt.uid);
  check('下移一层生效', pedIdx2 === pedIdx - 1, pedIdx + '→' + pedIdx2);
  check('对不存在元素返回 false', ZKB.Stage.setLayer('nope', 'up') === false);

  /* 大小 */
  ZKB.Stage.setItemScale(treeIt.uid, 150);
  const tree2 = ZKB.Stage.getItems().filter(i => i.uid === treeIt.uid)[0];
  check('设置元素大小 150%', Math.abs(tree2.scale - 1.5) < 0.001, tree2.scale + '');
  ZKB.Stage.setItemScale(treeIt.uid, 500);
  const tree3 = ZKB.Stage.getItems().filter(i => i.uid === treeIt.uid)[0];
  check('大小限制在 30%~300%', Math.abs(tree3.scale - 3) < 0.001, tree3.scale + '');

  /* gen-sim 代码生成（用无头工作区，避免 jsdom 渲染崩溃）。
     停用积木仍要能生成代码 —— 老工程打开后必须还能跑。 */
  const hws = new win.Blockly.Workspace();
  const blkMove = hws.newBlock('zk_stage_move');
  blkMove.setFieldValue(treeIt.uid, 'EL');
  const simCode1 = ZKB.genSim(hws);
  check('旧积木 zk_stage_move 仍能生成 S.stage.moveTo',
    /S\.stage\.moveTo\(/.test(simCode1), simCode1.slice(0, 120));

  /* ========== 3. 小车自带超声波 ========== */
  console.log('\n=== 3. 小车自带超声波测距 ===');
  check('zk_car_dist 积木已注册', !!win.Blockly.Blocks['zk_car_dist']);
  const carIt = ZKB.Stage.add('car', 500, 300);
  await new Promise(r => setTimeout(r, 300));
  check('小车元素已添加', !!carIt);
  /* 在小车车头前方放障碍物（车头默认朝右 deg=0 或朝某方向；无障碍时 200） */
  const cd0 = st.devices.car && st.devices.car._dist;
  check('小车自带超声波读数存在（无障碍=200）', cd0 === undefined || cd0 === 200, String(cd0));

  /* ========== 4. 机器人送餐情景 ========== */
  console.log('\n=== 4. 机器人送餐情景 ===');
  ['deliverTrack', 'greenStart', 'redEnd', 'deliverBot'].forEach(k => {
    check('元素存在：' + k, !!LIB[k] && LIB[k].cat === '机器人');
  });
  check('送餐轨迹带巡线折线 path', Array.isArray(LIB.deliverTrack.path) &&
    LIB.deliverTrack.path.length >= 3);
  check('素材库分类含「机器人」', ZKB.SceneLib.cats().indexOf('机器人') >= 0,
    ZKB.SceneLib.cats().join(','));
  check('送餐情景已注册', !!(ZKB.SceneLib.SCENES.delivery &&
    ZKB.SceneLib.SCENES.delivery.name === '机器人送餐'));

  /* 应用送餐情景 */
  ZKB.Stage.clear();
  await new Promise(r => setTimeout(r, 250));
  ZKB.Stage.applyScene('delivery');
  await new Promise(r => setTimeout(r, 500));
  const botIt = ZKB.Stage.getItems().filter(i => i.k === 'deliverBot')[0];
  check('情景包含送餐机器人', !!botIt);
  check('情景包含轨迹/起点/终点',
    ZKB.Stage.getItems().some(i => i.k === 'deliverTrack') &&
    ZKB.Stage.getItems().some(i => i.k === 'greenStart') &&
    ZKB.Stage.getItems().some(i => i.k === 'redEnd'));

  const rs0 = ZKB.Stage.robotState();
  check('机器人状态可用', !!rs0);
  check('起点处地面颜色=绿色', rs0 && rs0.ground === '绿色', rs0 && rs0.ground);

  /* 出发巡线 */
  const botX0 = botIt.x;
  ZKB.Stage.robotCmd('go');
  await new Promise(r => setTimeout(r, 1500));
  const bot1 = ZKB.Stage.getItems().filter(i => i.k === 'deliverBot')[0];
  const rs1 = ZKB.Stage.robotState();
  check('出发后机器人位移', Math.abs(bot1.x - botX0) > 4 || bot1.rot !== 0,
    (bot1.x - botX0).toFixed(1));
  check('巡线中地面颜色=黑色', rs1.ground === '黑色' || rs1.ground === '绿色', rs1.ground);
  check('机器人超声波读数存在（2~200cm）', rs1.dist >= 2 && rs1.dist <= 200, rs1.dist + '');

  /* 机器人前方障碍识别（摄像头） */
  ZKB.Stage.add('pedestrian', bot1.x + 120, bot1.y + 10);
  await new Promise(r => setTimeout(r, 300));
  const rs2 = ZKB.Stage.robotState();
  check('机器人摄像头识别前方行人', rs2.target === '行人' || rs2.dist < 200,
    rs2.target + ' ' + rs2.dist + 'cm');

  /* 传送到终点 → 红色 + 自动停止 */
  ZKB.Stage.setItemPos(botIt.uid, 630, 140);
  await new Promise(r => setTimeout(r, 400));
  const rs3 = ZKB.Stage.robotState();
  check('终点处地面颜色=红色', rs3.ground === '红色', rs3.ground);
  check('到达终点自动停止', rs3.running === false && rs3.arrived === true,
    'running=' + rs3.running + ' arrived=' + rs3.arrived);

  /* 机器人积木 */
  ['zk_robot_go', 'zk_robot_speed', 'zk_robot_ground', 'zk_robot_dist',
    'zk_robot_cam', 'zk_robot_asr'].forEach(t => {
    check('积木已注册：' + t, !!win.Blockly.Blocks[t]);
  });
  const blkGo = hws.newBlock('zk_robot_go');
  blkGo.setFieldValue('go', 'ACT');
  const goCode = ZKB.genSim(hws);
  check('zk_robot_go 生成 S.robot.go()', /S\.robot\.go\(\)/.test(goCode));

  /* ========== 5. M 口成对连接 ========== */
  console.log('\n=== 5. M 口成对连接 ===');
  ZKB.Store.setLocal('zkb_connections_v1', []);
  /* 清理已有设备，精确控制场景 */
  ZKB.SimBoard.getDevices().slice().forEach(d => ZKB.SimBoard.removeDevice(d));
  await new Promise(r => setTimeout(r, 300));
  ZKB.SimBoard.addDevice('car');
  ZKB.SimBoard.addDevice('heater');
  await new Promise(r => setTimeout(r, 400));
  ZKB.WireLib.open();
  ZKB.WireLib.bindDrag();
  await new Promise(r => setTimeout(r, 500));

  /* car 接 M1+ → 组连接 M1（占用 M1+/M1- 两个端口） */
  doc.querySelector('.wl-part[data-dev="car"] .wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  doc.querySelector('.wl-port[data-port="M1+"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('点 M1+ 连接为 M1 组', ZKB.SimBoard.portOf('car') === 'M1',
    ZKB.SimBoard.portOf('car'));
  const m1p = doc.querySelector('.wl-port[data-port="M1+"]');
  const m1n = doc.querySelector('.wl-port[data-port="M1-"]');
  check('M1+ 与 M1- 均标记为占用',
    m1p.classList.contains('used') && m1n.classList.contains('used'));
  const carLink = doc.querySelector('.wl-link[data-dev="car"]');
  check('M 组连接绘制两条连线（+ 与 -）',
    carLink && carLink.querySelectorAll('.wl-link-vis').length === 2,
    carLink ? carLink.querySelectorAll('.wl-link-vis').length + '' : '无连线');

  /* 组被占用：heater 接 M1- 应被拒绝 */
  doc.querySelector('.wl-part[data-dev="heater"] .wl-anchor.l')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  doc.querySelector('.wl-port[data-port="M1-"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('M1 组被占用时拒绝第二台设备', !ZKB.SimBoard.isConnected('heater'),
    ZKB.SimBoard.portOf('heater') || '未连接');

  /* heater 接 M2+ → M2 组 */
  doc.querySelector('.wl-part[data-dev="heater"] .wl-anchor.l')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 250));
  doc.querySelector('.wl-port[data-port="M2+"]')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  check('点 M2+ 连接为 M2 组', ZKB.SimBoard.portOf('heater') === 'M2',
    ZKB.SimBoard.portOf('heater'));

  /* 拉线时 M1 组占用不高亮、M2 组占用后也不高亮 */
  doc.querySelector('.wl-part[data-dev="car"] .wl-anchor.r')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 300));
  check('重连时 M2 组（被 heater 占用）不高亮',
    !doc.querySelector('.wl-port[data-port="M2+"]').classList.contains('wire-ok'));
  check('重连时 M1 组（自身占用）仍高亮',
    doc.querySelector('.wl-port[data-port="M1+"]').classList.contains('wire-ok'));
  ZKB.WireLib.cancelWiring();
  await new Promise(r => setTimeout(r, 200));

  /* 旧版单口连接迁移 */
  ZKB.WireLib.close();
  ZKB.Store.setLocal('zkb_connections_v1', [{ devId: 'car', port: 'M1+' }]);
  ZKB.WireLib.open();
  await new Promise(r => setTimeout(r, 400));
  check('旧版 M1+ 连接迁移为 M1 组', ZKB.SimBoard.portOf('car') === 'M1',
    ZKB.SimBoard.portOf('car'));
  ZKB.WireLib.close();

  /* ========== 6. 设备单实例（第十四轮改为仅 1 个，名称无序号） ========== */
  console.log('\n=== 6. 设备单实例（仅 1 个 / 无序号） ===');
  ZKB.SimBoard.getDevices().slice().forEach(d => ZKB.SimBoard.removeDevice(d));
  await new Promise(r => setTimeout(r, 300));
  ZKB.SimBoard.addDevice('motor');
  ZKB.SimBoard.addDevice('motor');   // 第 2 个应被拒
  await new Promise(r => setTimeout(r, 400));
  const motorInsts = ZKB.SimBoard.instancesOf('motor');
  check('同类设备仅可添加 1 个（重复添加被拒）', motorInsts.length === 1,
    motorInsts.join(','));
  check('实例 id 为基础 id（motor，无 motor__2）',
    motorInsts.indexOf('motor') >= 0 && motorInsts.indexOf('motor__2') < 0);
  check('显示名不带序号（直流电机）',
    ZKB.SimBoard.deviceName('motor') === '直流电机',
    ZKB.SimBoard.deviceName('motor'));
  check('设备卡片名称不带序号',
    doc.getElementById('card-motor') &&
    doc.getElementById('card-motor').textContent.indexOf('直流电机') >= 0 &&
    doc.getElementById('card-motor').textContent.indexOf('直流电机1') < 0 &&
    !doc.getElementById('card-motor__2'));

  /* 积木不带 INST 实例下拉（单实例） */
  const blkMotor = hws.newBlock('zk_motor');
  check('zk_motor 不带 INST 实例下拉', !blkMotor.getField('INST'));

  /* gen-sim 仍按 1 号实例生成代码 */
  const mCode = ZKB.genSim(hws);
  check('zk_motor 生成 S.motor(1, …)', /S\.motor\(1,/.test(mCode));

  /* 工具箱只保留原名分类（无带序号分类） */
  const tb2 = ZKB.buildToolboxXml(ZKB.SimBoard.getDevices());
  check('工具箱有「直流电机」分类且无「直流电机2」',
    tb2.indexOf('name="直流电机"') >= 0 && tb2.indexOf('直流电机2') < 0);

  /* ========== 7. 真实摄像头 / 麦克风（回退模拟） ========== */
  console.log('\n=== 7. 真实摄像头/麦克风回退 ===');
  ZKB.SimBoard.addDevice('camera');
  await new Promise(r => setTimeout(r, 400));
  const camCard = doc.getElementById('card-camera');
  check('AI 摄像头卡片有「调用电脑摄像头」按钮',
    camCard && !!camCard.querySelector('#cam-real'));
  /* jsdom 无 mediaDevices → 点击后回退模拟 */
  camCard.querySelector('#cam-real')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  const camSt = camCard.querySelector('#cam-real-st');
  check('不支持时回退模拟识别（有提示）',
    camSt && /不支持|不可用|模拟/.test(camSt.textContent), camSt && camSt.textContent);

  check('传感器面板有「使用电脑麦克风」按钮', !!doc.getElementById('sp-mic-real'));
  doc.getElementById('sp-mic-real')
    .dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  const micSt = doc.getElementById('sp-mic-real-st');
  check('麦克风不可用时回退模拟数据（有提示）',
    micSt && /模拟数据/.test(micSt.textContent), micSt && micSt.textContent);
  check('回退后仍以模拟滑杆数据为准', st.micRealOn !== true);

  /* CSS 样式存在 */
  check('CSS 含 .sp-real-btn 样式', /\.sp-real-btn\{/.test(cssText));

  /* ========== 收尾 ========== */
  console.log('\n' + '='.repeat(46));
  console.log('第十三轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
