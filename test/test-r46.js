/* 第四十六轮测试：
   1. 逻辑模块「从（）到（）随机整数」「将（）限制在最低（）到最高（）之间」可直接输入数字
   2. 拓展板电机（）速度积木可直接输入速度
   3. 拓展板灯（）打开亮度（）积木可直接输入亮度
   4. 拓展板灯积木移到拓展设备 LED 模块分类
   5. 拓展板灯积木的设备自动添加改到 LED 模块 */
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
  const noop = () => { };
  win.HTMLCanvasElement.prototype.getContext = function () {
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => { return { addColorStop: noop }; },
      createRadialGradient: () => { return { addColorStop: noop }; },
      setTransform: noop, save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, clearRect: noop, fillText: noop,
      strokeText: noop, setLineDash: noop, drawImage: noop,
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const B = win.Blockly;
  const ws = B.getMainWorkspace();
  const tbSrc = fs.readFileSync(path.join(ROOT, 'js/toolbox.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');

  /* 取某个口上影子块的数值（找不到口返回说明文字） */
  const numOf = (blk, port) => {
    const inp = blk.getInput(port);
    if (!inp) return '无口';
    const t = inp.connection.targetBlock();
    if (!t) return '空';
    const v = t.getFieldValue('NUM');
    return v === null || v === undefined ? '无值' : String(v);
  };

  /* ========== 1. 逻辑模块的两个积木可直接输入数字 ========== */
  console.log('\n=== 1. 逻辑模块：随机整数 / 限制范围 可直接输入数字 ===');

  const tbAll = ZKB.buildToolboxXml([]);
  check('工具箱里有 math_random_int', tbAll.indexOf('type="math_random_int"') >= 0);
  check('math_random_int 带 FROM 影子块（默认 1）',
    /<block type="math_random_int"><value name="FROM"><shadow type="math_number"><field name="NUM">1<\/field><\/shadow><\/value>/.test(tbAll));
  check('math_random_int 带 TO 影子块（默认 10）',
    /<value name="TO"><shadow type="math_number"><field name="NUM">10<\/field><\/shadow><\/value>/.test(tbAll));

  /* 内置 math_constrain 已不在工具箱里（第四十六轮换成 zk_constrain），
     但它的定义仍保留 —— 老工程与官方 mxml（hunan_map）还要用。 */
  check('内置 math_constrain 定义仍保留（兼容老工程 / 官方 mxml）',
    !!B.Blocks['math_constrain']);
  check('tools 里 math_constrain 不再出现在工具箱',
    tbAll.indexOf('type="math_constrain"') < 0);

  /* ========== 1b. zk_constrain：第一个口是变量，后两个口可输入数字 ========== */
  console.log('\n=== 1b. 「把变量限制在最低（）到最高（）之间」积木 ===');

  check('工具箱里有 zk_constrain', tbAll.indexOf('type="zk_constrain"') >= 0);
  check('工具箱里不再显示内置 math_constrain（已换成 zk_constrain）',
    tbAll.indexOf('type="math_constrain"') < 0);
  check('内置 math_constrain 定义仍保留（兼容老工程 / 官方 mxml）',
    !!B.Blocks['math_constrain']);
  check('zk_constrain 带 LOW 影子块（默认 0）',
    /<block type="zk_constrain"><value name="LOW"><shadow type="math_number"><field name="NUM">0<\/field><\/shadow><\/value>/.test(tbAll));
  check('zk_constrain 带 HIGH 影子块（默认 100）',
    /<value name="HIGH"><shadow type="math_number"><field name="NUM">100<\/field><\/shadow><\/value><\/block>/.test(tbAll));

  ws.clear();
  const domC = B.utils.xml.textToDom(tbAll);
  const cBlkNode = Array.from(domC.getElementsByTagName('block'))
    .find(x => x.getAttribute('type') === 'zk_constrain');
  const cBlk = cBlkNode ? B.Xml.domToBlock(cBlkNode, ws) : null;

  check('zk_constrain 积木存在', !!cBlk);
  if (cBlk) {
    check('第一个口是变量字段（field_variable）',
      cBlk.getField('VAR') instanceof B.FieldVariable,
      cBlk.getField('VAR') ? (cBlk.getField('VAR').constructor.name || '?') : '无');
    check('第一个口不是数字输入口', !cBlk.getInput('VALUE'));
    check('有 LOW 数字口', !!cBlk.getInput('LOW'));
    check('有 HIGH 数字口', !!cBlk.getInput('HIGH'));

    /* 第一个口显示的是变量名而不是数字 */
    const varField = cBlk.getField('VAR');
    const shown = varField ? varField.getText() : '';
    check('第一个口默认显示变量名（没有数字）',
      !!shown && !/^-?\d+(\.\d+)?$/.test(shown), shown);

    check('LOW 默认 0', numOf(cBlk, 'LOW') === '0', numOf(cBlk, 'LOW'));
    check('HIGH 默认 100', numOf(cBlk, 'HIGH') === '100', numOf(cBlk, 'HIGH'));

    /* 后两个口能改成任意数字 */
    cBlk.getInput('LOW').connection.targetBlock().setFieldValue('-5', 'NUM');
    cBlk.getInput('HIGH').connection.targetBlock().setFieldValue('88', 'NUM');
    check('LOW 可改成 -5', numOf(cBlk, 'LOW') === '-5', numOf(cBlk, 'LOW'));
    check('HIGH 可改成 88', numOf(cBlk, 'HIGH') === '88', numOf(cBlk, 'HIGH'));

    /* 第一个口能切换变量 */
    const vlist = ws.getVariablesOfType('');
    check('工作区里有普通变量', vlist.length > 0, vlist.map(x => x.name).join(','));
    if (vlist.length) {
      varField.setValue(vlist[0].getId());
      check('第一个口可切换到变量「' + vlist[0].name + '」',
        varField.getText() === vlist[0].name, varField.getText());
    }
  }

  /* 代码生成：语义与内置 math_constrain 一致 */
  ws.clear();
  const domC2 = B.utils.xml.textToDom(tbAll);
  const cNode2 = Array.from(domC2.getElementsByTagName('block'))
    .find(x => x.getAttribute('type') === 'zk_constrain');
  if (cNode2) {
    const cb2 = B.Xml.domToBlock(cNode2, ws);
    const vl = ws.getVariablesOfType('');
    if (vl.length) cb2.getField('VAR').setValue(vl[0].getId());
  }
  let pyC = '';
  try { pyC = ZKB.genPython(ws); } catch (e) { pyC = 'ERR ' + e.message; }
  let simC = '';
  try { simC = ZKB.genSim(ws); } catch (e) { simC = 'ERR ' + e.message; }
  check('zk_constrain 的 py 生成无异常', pyC.indexOf('ERR') !== 0, pyC.replace(/\n/g, ' ').slice(0, 200));
  check('zk_constrain 的仿真生成无异常', simC.indexOf('ERR') !== 0, simC.replace(/\n/g, ' ').slice(0, 200));
  check('py 里是 min(max(变量, 最低), 最高)', /min\(max\([^,]+,\s*0\),\s*100\)/.test(pyC),
    pyC.replace(/\n/g, ' ').slice(0, 240));
  check('仿真里是 Math.min(Math.max(S.varGet(...), 0), 100)',
    /Math\.min\(Math\.max\(S\.varGet\(/.test(simC), simC.replace(/\n/g, ' ').slice(0, 240));

  /* 实测：从工具箱 XML 反序列化后，各口能取到数值 */
  ws.clear();
  const domTb = B.utils.xml.textToDom(tbAll);
  const findBlk = (type) => Array.from(domTb.getElementsByTagName('block'))
    .find(x => x.getAttribute('type') === type);

  const riBlk = findBlk('math_random_int') ? B.Xml.domToBlock(findBlk('math_random_int'), ws) : null;
  check('随机整数积木 FROM 默认 1', riBlk && numOf(riBlk, 'FROM') === '1', riBlk ? numOf(riBlk, 'FROM') : 'null');
  check('随机整数积木 TO 默认 10', riBlk && numOf(riBlk, 'TO') === '10', riBlk ? numOf(riBlk, 'TO') : 'null');

  /* 内置 math_constrain 已不在工具箱里（换成 zk_constrain），
     但定义还在，这里直接用 XML 构造验证它的口仍然可用（兼容老工程）。 */
  const cnBlk = B.Xml.domToBlock(B.utils.xml.textToDom(
    '<block type="math_constrain">' +
    '<value name="VALUE"><shadow type="math_number"><field name="NUM">50</field></shadow></value>' +
    '<value name="LOW"><shadow type="math_number"><field name="NUM">0</field></shadow></value>' +
    '<value name="HIGH"><shadow type="math_number"><field name="NUM">100</field></shadow></value>' +
    '</block>'), ws);
  check('内置限制范围积木 VALUE 默认 50', cnBlk && numOf(cnBlk, 'VALUE') === '50', cnBlk ? numOf(cnBlk, 'VALUE') : 'null');
  check('内置限制范围积木 LOW 默认 0', cnBlk && numOf(cnBlk, 'LOW') === '0', cnBlk ? numOf(cnBlk, 'LOW') : 'null');
  check('内置限制范围积木 HIGH 默认 100', cnBlk && numOf(cnBlk, 'HIGH') === '100', cnBlk ? numOf(cnBlk, 'HIGH') : 'null');

  /* 生成代码里用的是这些值 */
  ws.clear();
  [findBlk('math_random_int'), findBlk('zk_constrain')].forEach(b => {
    if (b) B.Xml.domToBlock(b, ws);
  });
  let pyLogic = '';
  try { pyLogic = ZKB.genPython(ws); } catch (e) { pyLogic = 'ERR ' + e.message; }
  check('py 代码里随机整数用到了 1 和 10',
    /randint\(1,\s*10\)|randint\(1, 10\)/.test(pyLogic), pyLogic.replace(/\n/g, ' ').slice(0, 240));
  check('py 代码里限制范围用到了 0 和 100',
    /min\(max\([^)]*,\s*0\),\s*100\)/.test(pyLogic), pyLogic.replace(/\n/g, ' ').slice(0, 240));

  /* ========== 2 & 3. 拓展板电机速度 / 拓展板灯亮度 可直接输入 ========== */
  console.log('\n=== 2. 拓展板电机速度 / 拓展板灯亮度 可直接输入 ===');

  const tbMotor = ZKB.buildToolboxXml(['motor']);
  const tbLed = ZKB.buildToolboxXml(['ledModule']);

  check('直流电机分类里有 zk_parrot_speed', tbMotor.indexOf('type="zk_parrot_speed"') >= 0);
  check('拓展板电机速度带 SPD 影子块（默认 50）',
    /<block type="zk_parrot_speed"><value name="SPD"><shadow type="math_number"><field name="NUM">50<\/field><\/shadow><\/value><\/block>/.test(tbMotor));

  check('LED 模块分类里有 zk_parrot_led', tbLed.indexOf('type="zk_parrot_led"') >= 0);
  check('拓展板灯带 BR 影子块（默认 50）',
    /<block type="zk_parrot_led"><value name="BR"><shadow type="math_number"><field name="NUM">50<\/field><\/shadow><\/value><\/block>/.test(tbLed));

  /* 实测反序列化 */
  ws.clear();
  const domMotor = B.utils.xml.textToDom(tbMotor);
  const spdBlk = Array.from(domMotor.getElementsByTagName('block'))
    .find(x => x.getAttribute('type') === 'zk_parrot_speed');
  const spdReal = spdBlk ? B.Xml.domToBlock(spdBlk, ws) : null;
  check('拓展板电机速度 SPD 默认 50', spdReal && numOf(spdReal, 'SPD') === '50',
    spdReal ? numOf(spdReal, 'SPD') : 'null');

  ws.clear();
  const domLed = B.utils.xml.textToDom(tbLed);
  const ledBlk = Array.from(domLed.getElementsByTagName('block'))
    .find(x => x.getAttribute('type') === 'zk_parrot_led');
  const ledReal = ledBlk ? B.Xml.domToBlock(ledBlk, ws) : null;
  check('拓展板灯亮度 BR 默认 50', ledReal && numOf(ledReal, 'BR') === '50',
    ledReal ? numOf(ledReal, 'BR') : 'null');

  /* 生成代码确认带上默认值 */
  ws.clear();
  [spdBlk, ledBlk].forEach(b => { if (b) B.Xml.domToBlock(b, ws); });
  let pyExp = '';
  try { pyExp = ZKB.genPython(ws); } catch (e) { pyExp = 'ERR ' + e.message; }
  check('py 代码里拓展板电机速度带上了 50', /set_speed\([^)]*,\s*50\)/.test(pyExp), pyExp.replace(/\n/g, ' ').slice(0, 240));
  check('py 代码里拓展板灯亮度带上了 50', /led_on\([^)]*,\s*50\)/.test(pyExp), pyExp.replace(/\n/g, ' ').slice(0, 240));

  /* ========== 4. 分类归属 ========== */
  console.log('\n=== 3. 拓展板灯积木移到 LED 模块分类 ===');

  check('直流电机分类里不再有 zk_parrot_led', tbMotor.indexOf('type="zk_parrot_led"') < 0);
  check('直流电机分类里不再有 zk_parrot_led_bright', tbMotor.indexOf('type="zk_parrot_led_bright"') < 0);
  check('LED 模块分类里有 zk_parrot_led', tbLed.indexOf('type="zk_parrot_led"') >= 0);
  check('LED 模块分类里有 zk_parrot_led_bright', tbLed.indexOf('type="zk_parrot_led_bright"') >= 0);
  check('直流电机分类仍保留 zk_parrot_speed（电机相关）', tbMotor.indexOf('type="zk_parrot_speed"') >= 0);
  check('直流电机分类仍保留 zk_parrot_get（电机相关）', tbMotor.indexOf('type="zk_parrot_get"') >= 0);
  check('直流电机分类仍保留 zk_parrot_stop（电机相关）', tbMotor.indexOf('type="zk_parrot_stop"') >= 0);

  /* ========== 5. 设备自动添加映射同步 ========== */
  console.log('\n=== 4. 设备自动添加映射同步 ===');
  check('app.js 里 zk_parrot_led 映射到 ledModule',
    /zk_parrot_led:\s*'ledModule'/.test(appSrc));
  check('app.js 里 zk_parrot_led_bright 映射到 ledModule',
    /zk_parrot_led_bright:\s*'ledModule'/.test(appSrc));
  check('app.js 里 zk_parrot_speed 仍映射到 motor',
    /zk_parrot_speed:\s*'motor'/.test(appSrc));

  /* 实测：只有拓展板灯积木时，自动添加的是 LED 模块设备 */
  ws.clear();
  B.Xml.domToWorkspace(B.utils.xml.textToDom(
    '<xml xmlns="https://developers.google.com/blockly/xml">' +
    '<block type="zk_when_start"><next>' +
    '<block type="zk_parrot_led"><value name="BR"><shadow type="math_number"><field name="NUM">50</field></shadow></value></block>' +
    '</next></block></xml>'), ws);
  ZKB.SimBoard.setDevices([]);
  const added = ZKB.autoAddDevices();
  check('只有拓展板灯积木时自动添加 LED 模块设备',
    added.indexOf('ledModule') >= 0 && added.indexOf('motor') < 0, added.join(','));

  console.log('\n==============================================');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('==============================================');
  /* ⚠ 只设 exitCode 不够：app 里有 setInterval / requestAnimationFrame，
     事件循环不会自己空掉，进程会一直挂着（表现为"测试跑完了但不退出"）。
     和其它测试保持一致，直接 process.exit。 */
  server.close();
  win.close();
  process.exit(fail ? 1 : 0);
});
