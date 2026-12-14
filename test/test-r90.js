/* ============================================================
 * 第九十轮测试：直流电机默认静止 + 舞台快速调参
 *              示例④元素默认选择 + 模拟小车卡片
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
  console.log('第九十轮：直流电机 / 示例④ / 模拟小车卡片');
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

  const Z = dom.window.ZKB, doc = dom.window.document;
  const src = {
    app: fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8'),
    board: fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8'),
    stage: fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8'),
    scene: fs.readFileSync(path.join(ROOT, 'js', 'stage-scene.js'), 'utf8'),
    css: fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8'),
    ex: fs.readFileSync(path.join(ROOT, 'js', 'examples.js'), 'utf8')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 直流电机默认静止 ============ */
  section('A. 直流电机仿真卡片');
  check('★ 卡片初始不挂 spin 动画类',
    has(src.board, '<g class="motor-spin">') && !has(src.board, '<g class="spin motor-spin">'));
  check('★ 卡片显示状态与转速，停止按钮默认高亮',
    has(src.board, 'v-motor-state') && has(src.board, 'data-motor="0">停止') &&
    has(src.board, '<span class="chip-btn on" data-motor="0">'));
  check('★ painter 按 vel 正负切正/反转且停止时移除动画',
    has(src.board, "vv === 0 ? '停止' : (vv > 0 ? '正转' : '反转')") &&
    has(src.board, "if (vv === 0) blade.classList.remove('spin')") &&
    has(src.board, "blade.style.animationDirection = vv > 0 ? 'normal' : 'reverse'"));
  check('★ 点击按钮统一走 painter 并通知舞台',
    has(src.board, 'if (painters[id]) painters[id]();') &&
    has(src.board, "bus.emit('sensor-change', { dev: 'motor' })"));

  Z.SimBoard.setDevices(['motor']);
  await new Promise(r => setTimeout(r, 300));
  const mCard = doc.querySelector('#card-motor');
  const spin = mCard && mCard.querySelector('.motor-spin');
  check('★ jsdom 中电机默认静止、状态为停止',
    !!spin && !spin.classList.contains('spin') &&
    mCard.querySelector('#v-motor-state').textContent === '停止');

  /* ============ B. 舞台直流电机快速调参 ============ */
  section('B. 舞台电机参数卡');
  check('★ 舞台规格新增 dcMotor（正转 / 反转 / 停止 + 转速滑杆）',
    has(src.stage, "dcMotor: {") && has(src.stage, "dev: 'motor', title: '直流电机 · 快速调节'") &&
    has(src.stage, "label: '正转'") && has(src.stage, "label: '反转'") &&
    has(src.stage, "label: '停止'") && has(src.stage, "key: 'vel'"));
  check('★ 方向按钮与滑杆高度兼容（specHeight 计入 fields）',
    has(src.stage, 'var h = 22 + (spec.fields || []).length * 22 + 8;') &&
    has(src.stage, 'if (spec.choices) return h + 38;'));
  check('★ 按钮点击写 vel 而非颜色name',
    has(src.stage, 'dv.vel = ch.vel !== undefined ? ch.vel : Number(ch.value);') &&
    has(src.stage, 'rv.input.value = dv.vel;'));
  check('★ 按钮高亮跟随正负转速（不是 dv.name）',
    has(src.stage, "activeKey = vv === 0 ? '0' : (vv > 0 ? '60' : '-60');") &&
    has(src.stage, 'if (activeKey !== rec.lastChoice)'));
  check('★ 电机方向按钮有独立样式',
    has(src.css, '.stage-motor-choice{') && has(src.stage, "choiceClass: 'stage-motor-choice'"));

  /* ============ C. 示例④元素默认选择 ============ */
  section('C. 示例④行人 / 模拟小车元素');
  check('★ XML 里行人写 pedestrian、小车写 car',
    has(src.ex, 'EL">pedestrian<') && has(src.ex, 'EL">car<'));
  check('★ 示例仍声明 elKeys = [car, pedestrian]',
    has(src.ex, "elKeys: ['car', 'pedestrian']"));
  const loadExSrc = src.app.slice(src.app.indexOf('function loadExample(ex)'),
    src.app.indexOf('function loadTextbookExample('));
  check('★ loadExample 在 domToWorkspace 前把元素键换成 uid',
    loadExSrc.indexOf("dom.getElementsByTagName('field')") <
    loadExSrc.indexOf('Blockly.Xml.domToWorkspace(dom, ws)') &&
    has(loadExSrc, 'if (hit) f.textContent = hit.uid;'));
  check('★ 兜底映射只跳过明确元素 uid',
    has(src.app, 'if (uids.indexOf(cur) >= 0) return;') &&
    !has(src.app, "if (cur && cur.indexOf('it') === 0) return;"));
  check('★ 示例④场景仍在载入积木前切换',
    src.app.indexOf('ZKB.Stage.applyScene(ex.scene, true)') <
    src.app.indexOf("dom.getElementsByTagName('field')"));
  check('★ 舞台模拟小车名字与元素键一致',
    has(src.scene, "name: '模拟小车'") && has(src.scene, "LIB.car ="));

  /* ============ D. 模拟小车卡片 ============ */
  section('D. 模拟小车卡片');
  check('★ 卡片新增前进/后退/左转/右转/停止按钮',
    ["['f', '前进']", "['b', '后退']", "['l', '左转']", "['r', '右转']", "['s', '停止']"]
      .every(x => has(src.board, x)) && has(src.board, 'data-car-dir'));
  check('★ 卡片新增车速滑杆、状态、方向与障碍计数',
    has(src.board, "slider('car', '车速'") && has(src.board, 'v-car-state') &&
    has(src.board, 'v-car-deg') && has(src.board, 'v-car-obs'));
  check('★ 点击方向按左右轮差速驱动并回写渲染',
    has(src.board, 'f: [spd, spd], b: [-spd, -spd], l: [-spd, spd], r: [spd, -spd], s: [0, 0]') &&
    has(src.board, "ZKB.SimEngine.runtime().car('car', dir, spd)"));
  check('★ 复位小车同时停车并清运动学位置',
    has(src.board, "c._sx = 60; c._sy = 250;") && has(src.board, "applyDir('s')"));
  check('★ 舞台把让行状态同步给设备供卡片显示',
    has(src.stage, 'c._stopped = stopped;') && has(src.board, 'DV._stopped'));
  check('★ 舞台小车标签显示让行 / 避障',
    has(src.scene, "txt += '·让行停车'") && has(src.scene, "txt += '·避障'"));

  /* 全量回归时偶发「low == high」：高低温各自独立 ±3℃ 抖动会翻转。
     本轮顺手改为共用偏移并保证至少差 1℃。 */
  let weatherOk = true, bad = '';
  for (let i = 0; i < 400 && weatherOk; i++) {
    const w = Z.Weather.simulate('长沙', 12);
    weatherOk = w.low < w.high && w.low >= -20 && w.high <= 50;
    if (!weatherOk) bad = w.low + '~' + w.high;
  }
  check('★ 天气模拟 400 次低温始终低于高温', weatherOk, bad);

  Z.SimBoard.setDevices(['car']);
  await new Promise(r => setTimeout(r, 300));
  const cCard = doc.querySelector('#card-car');
  check('★ jsdom 中模拟小车卡片控件齐全',
    !!cCard && cCard.querySelectorAll('[data-car-dir]').length === 5 &&
    !!cCard.querySelector('#sl-car') && !!cCard.querySelector('#v-car-state'));

  await new Promise(r => server.close(r));
  dom.window.close();
  console.log('\n第九十轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
