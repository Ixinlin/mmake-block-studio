/* ============================================================
 * 第六十二轮测试：舞台背景积木 / 掌控板分类折叠与顺序 / 雨滴传感器 /
 *                 舞台元素参数控件 / C 形积木拼接
 *
 * 用户需求：
 *   1. 外观模块加入背景修改积木（如「将舞台背景设为纯白」）
 *   2. 掌控板积木按用途分类呈现并自动折叠；运动、外观移到掌控板上方
 *   3. 拓展库增加雨滴传感器，能通过引脚积木读模拟值
 *   4. 舞台模式下的部分拓展设备（如温湿度）可在元素下方直接调参数
 *   5. 如果 / 一直重复 / 重复 N 次等 C 形积木拖到别的积木上能自适应高度并拼接
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const G8 = path.join(ROOT, '参考资料', '八年级（湘教版示例程序）');
const USER_MXML = 'D:/Downloads/掌控图形化编程-20261104-2153.mxml';
/* 用户当时提供的参考程序（雨滴传感器 ≥200 亮红灯）精简版。
   ⚠ 不要把回归测试绑在用户下载目录上——那个文件会被清理/换电脑。
   这里留一份最小样例：若用户文件还在就用它，否则用内置样例，
   保证「打开官方式 mxml → 生成合法 Python / 仿真代码」这条链路一直被测到。 */
const BUILTIN_EXAMPLE = [
  '<!--mPythonType:0-->',
  '<!--zkbmeta=%7B%22app%22%3A%22zkb-graphical-ide%22%2C%22version%22%3A2%2C%22devices%22%3A%5B%22rain%22%5D%2C%22mode%22%3A%22mpython%22%7D-->',
  '<xml xmlns="https://developers.google.com/blockly/xml">',
  '  <block type="hunan_mpython_main" x="10" y="10"><next>',
  '    <block type="controls_forever"><statement name="SUBSTACK">',
  '      <block type="controls_if"><mutation else="1"></mutation>',
  '        <value name="IF0"><block type="logic_compare"><field name="OP">GTE</field>',
  '          <value name="A"><shadow type="math_number"><field name="NUM">0</field></shadow>',
  '            <block type="zk_pin_ain"><field name="PIN">0</field></block></value>',
  '          <value name="B"><shadow type="math_number"><field name="NUM">200</field></shadow></value>',
  '        </block></value>',
  '        <statement name="DO0"><block type="hunan_mpython_set_rgb_list_number">',
  '          <field name="N">ALL</field><field name="COLOR">#ff0000</field>',
  '          <value name="R"><shadow type="math_number"><field name="NUM">255</field></shadow></value>',
  '          <value name="G"><shadow type="math_number"><field name="NUM">0</field></shadow></value>',
  '          <value name="B"><shadow type="math_number"><field name="NUM">0</field></shadow></value>',
  '        </block></statement>',
  '        <statement name="ELSE"><block type="zk_rgb_off_one"><field name="N">ALL</field></block></statement>',
  '      </block>',
  '    </statement></block>',
  '  </next></block>',
  '</xml>'
].join('\n');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 400) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第六十二轮：舞台背景 / 掌控板折叠 / 雨滴传感器 / 舞台参数 / C 形拼接');

  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': {
        '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
      }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise((r) => server.listen(0, r));
  const vc = new VirtualConsole();
  const errs = [];
  vc.on('jsdomError', (e) => errs.push(String(e && e.message)));
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
  });
  const win = dom.window;
  await new Promise((r) => setTimeout(r, 2600));
  const B = win.Blockly, ZKB = win.ZKB, doc = win.document;
  const P = ZKB.Project;
  const Stage = ZKB.Stage;
  const SB = ZKB.SimBoard;

  /* 无渲染工作区：jsdom 里渲染态工作区建块会因字体测量崩 */
  function headless() { return new B.Workspace(); }

  /* ================= A. 舞台背景积木 ================= */
  section('A. 外观模块：舞台背景积木');
  const bgXml = ZKB.buildToolboxXml([]);
  check('★ 工具箱「外观」里有背景积木',
    /<block type="zk_bg_color"><\/block>/.test(bgXml) &&
    /<block type="zk_bg_preset"><\/block>/.test(bgXml));
  check('背景积木在「外观」分类里（紧跟分类开头）',
    bgXml.indexOf('name="外观"') < bgXml.indexOf('zk_bg_color') &&
    bgXml.indexOf('zk_bg_color') < bgXml.indexOf('zk_look_show'));

  const wBg = headless();
  const hat = wBg.newBlock('zk_when_start');
  const bc = wBg.newBlock('zk_bg_color');
  bc.setFieldValue('#ffffff', 'COLOR');
  const bp = wBg.newBlock('zk_bg_preset');
  bp.setFieldValue('white', 'BG');
  hat.nextConnection.connect(bc.previousConnection);
  bc.nextConnection.connect(bp.previousConnection);
  const simBg = ZKB.genSim(wBg);
  check('★ 仿真代码调用 S.stage.setBackground("#ffffff")',
    /S\.stage\.setBackground\("#ffffff"\)/.test(simBg), simBg.slice(0, 300));
  check('★ 预设积木调用 S.stage.setBackgroundPreset("white")',
    /S\.stage\.setBackgroundPreset\("white"\)/.test(simBg), simBg.slice(0, 300));
  const pyBg = ZKB.genPython(wBg);
  check('★ 真机侧输出「仅在网页舞台生效」的注释（不会生成无效硬件代码）',
    /纯白|#ffffff/.test(pyBg) && /只在网页舞台|仿真/.test(pyBg), pyBg.slice(0, 400));

  Stage.setBgPreset('white');
  check('★ setBgPreset("white") 把背景刷成纯白',
    Stage.bgState() && Stage.bgState().value === '#ffffff',
    JSON.stringify(Stage.bgState()));
  const tint = doc.getElementById('zk-bg-tint');
  check('★ 背景覆层真的显示在舞台上（opacity=1）',
    !!tint && tint.getAttribute('opacity') === '1' && tint.getAttribute('fill') === '#ffffff',
    tint && tint.outerHTML.slice(0, 200));
  Stage.setBgColor('#123456');
  check('★ 取色器颜色也能直接设', Stage.bgState().value === '#123456');
  const snap = Stage.serialize();
  check('★ 背景随舞台存档一起保存', snap.bg && snap.bg.value === '#123456', JSON.stringify(snap.bg));
  Stage.clearBg();
  check('恢复默认背景后覆层隐藏', !Stage.bgState() && tint.getAttribute('opacity') === '0');
  Stage.restore(snap);
  check('★ 打开工程能还原背景', Stage.bgState() && Stage.bgState().value === '#123456',
    JSON.stringify(Stage.bgState()));
  /* parse → extra.stage 的完整链路 */
  const mxmlBg = P.toMxml(headless(), [], { mode: 'mpython', stage: snap });
  const parsedBg = P.parse(mxmlBg, '带背景.mxml');
  check('★ 保存 .mxml 后能从文件里读回背景',
    !!(parsedBg.extra && parsedBg.extra.stage && parsedBg.extra.stage.bg &&
      parsedBg.extra.stage.bg.value === '#123456'));
  Stage.clearBg();

  /* ================= B. 掌控板单分类与模块顺序 ================= */
  section('B. 掌控板分组与模块顺序');
  const names = [];
  const reCat = /<category name="([^"]+)"/g;
  let m;
  while ((m = reCat.exec(bgXml)) !== null) names.push(m[1]);
  check('★ 运动 / 外观排在掌控板上方',
    names.indexOf('运动') < names.indexOf('掌控板') &&
    names.indexOf('外观') < names.indexOf('掌控板'), names.join(','));
  /* 第六十三轮：用户指定的完整顺序 */
  check('★ 主模块顺序 = 控制→逻辑→屏幕显示→运动→外观→变量→掌控板→高级',
    names.slice(0, 7).join(',') === '控制,逻辑,屏幕显示,运动,外观,变量,掌控板' &&
    names.indexOf('高级') > names.indexOf('掌控板'), names.slice(0, 12).join(','));
  /* 第六十五轮：不再折叠，改回单分类 + 积木上方类别标签 */
  check('★ 掌控板只有一个分类（不再拆 6 个折叠子分类）',
    (bgXml.match(/<category name="掌控板"/g) || []).length === 1 &&
    !/zk-board-child/.test(bgXml) && !/zk-board-toggle/.test(bgXml));
  /* 第七十一轮：控制 7 组 + 掌控板 6 组（新增事件程序）+ 逻辑 4 组
     （条件与判断 / 文本判断 / 文本 / 数学运算）= 17 个分组标签。 */
  const GROUPS = ['事件程序', '彩灯', '板载传感器', '声音与音乐',
    '语音识别与朗读', '引脚与 ADC'];
  const ctrlXml = (bgXml.match(/<category name="控制"[\s\S]*?<\/category>/) || [''])[0];
  check('★ 掌控板积木上方共 ' + GROUPS.length + ' 个类别标签',
    GROUPS.every((g) => bgXml.indexOf('text="' + g + '"') >= 0));
  /* 第一百零四轮：屏幕显示分类新增「坐标 128×64 / 320×172」标签，17 → 18 */
  check('★ 全工具箱分组标签共 18 个（控制 7 + 掌控板 6 + 逻辑 4 + 屏幕显示 1）',
    (bgXml.match(/zk-board-group/g) || []).length === 18,
    (bgXml.match(/zk-board-group/g) || []).length);
  const boardXml = (bgXml.match(/<category name="掌控板"[\s\S]*?<\/category>/) || [''])[0];
  check('★ 全部掌控板积木都放在同一个分类里',
    ['zk_pin_ain', 'zk_music_play', 'zk_rgb_one', 'zk_speech_speak']
      .every((t) => boardXml.indexOf(t) >= 0));
  /* 第七十一轮：按用户要求事件帽子回到掌控板，控制只留网页运行入口 */
  check('★ 事件帽子只在掌控板，控制只留运行入口',
    boardXml.indexOf('zk_when_btn') >= 0 && ctrlXml.indexOf('zk_when_btn') < 0 &&
    ctrlXml.indexOf('zk_when_run') >= 0);
  check('★ 工具箱 DOM 里没有折叠子分类标记',
    doc.querySelectorAll('.blocklyToolboxCategory.zk-board-child').length === 0 &&
    doc.body.className.indexOf('zk-board-open') < 0);
  /* 第六十五轮：拖到工具箱删除时背景不再被抹成透明 */
  const cssText = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  check('★ CSS 不再有「删除时背景透明」规则',
    !/\.blocklyToolboxDelete\{background:transparent/.test(cssText));
  check('★ CSS 给删除态保留了积木区底色',
    /\.blocklyToolboxDelete\{[\s\S]{0,200}background-color:#e9edf2/.test(cssText));
  const appText = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  check('★ app.js 在删除事件后清理 blocklyToolboxDelete 并恢复配色',
    /BLOCK_DELETE[\s\S]{0,400}classList\.remove\('blocklyToolboxDelete'\)/.test(appText) &&
    /syncCategoryColours/.test(appText));

  /* ================= C. 雨滴传感器 ================= */
  section('C. 拓展库：雨滴传感器');
  const rainMeta = ZKB.deviceMeta('rain');
  check('★ 设备清单里有雨滴传感器', !!rainMeta && /雨滴/.test(rainMeta.name),
    JSON.stringify(rainMeta));
  check('★ AO 接 P0（与参考资料 / 示例程序一致）',
    rainMeta && rainMeta.pins.indexOf('P0') >= 0, rainMeta && rainMeta.pins.join(','));
  check('★ 有设备图标', /<svg/.test(ZKB.deviceIcon('rain', 40)));
  check('★ 有设备介绍（含 LM393 / AO）',
    !!(ZKB.DeviceIntro._intro.rain &&
      /LM393/.test(ZKB.DeviceIntro._intro.rain.what) &&
      /AO/.test(ZKB.DeviceIntro._intro.rain.how)));
  check('★ 属于 io 接线族（要拉线到 P0）',
    ZKB.WireLib.ifaceOf('rain') === 'io' && ZKB.WireLib.requiresConnection('rain') === true);
  check('★ 工具箱有「雨滴传感器」分类，且含引脚积木',
    /name="雨滴传感器"[\s\S]{0,600}zk_pin_ain/.test(ZKB.buildToolboxXml(['rain'])));
  check('★ 积木依赖表里登记了 rain',
    (ZKB.DEVICE_BLOCK_TYPES.rain || []).indexOf('zk_pin_ain') >= 0);
  check('★ 打开含雨滴积木的工程会自动补设备',
    ZKB.BLOCK_DEVICE_MAP.zk_rain_read === 'rain' && ZKB.BLOCK_DEVICE_MAP.zk_rain_wet === 'rain');

  /* 卡片 */
  SB.setDevices(['rain', 'dht', 'ultrasonic', 'lightExt']);
  await new Promise((r) => setTimeout(r, 500));
  const rainCard = doc.getElementById('card-rain');
  check('★ 仿真里有雨滴传感器卡片', !!rainCard);
  check('★ 卡片有雨量滑杆与模拟值读数',
    !!doc.getElementById('sl-rain') && !!doc.getElementById('v-rain-val') &&
    !!doc.getElementById('v-rain-wet'));

  /* 状态 → 模拟值 */
  ZKB.state.devices.rain.wet = 80;
  SB.refreshCards();
  check('★ 雨量 80% → 模拟值 3276',
    (doc.getElementById('v-rain-val') || {}).textContent === '3276',
    (doc.getElementById('v-rain-val') || {}).textContent);
  const wRain = headless();
  const h2 = wRain.newBlock('zk_when_start');
  const rr = wRain.newBlock('zk_rain_read');
  h2.nextConnection.connect(rr.previousConnection);
  const simRain = ZKB.genSim(wRain);
  check('★ 雨滴积木生成 S.rainValue()', /S\.rainValue\(\)/.test(simRain), simRain.slice(0, 200));
  const pyRain = ZKB.genPython(wRain);
  check('★ 真机侧生成 pin_0.read_analog() 且声明 ANALOG 模式',
    /pin_0\.read_analog\(\)/.test(pyRain) && /ANALOG/.test(pyRain), pyRain.slice(0, 600));

  /* 引脚积木读到的就是雨量（启动一次仿真拿运行时对象） */
  ZKB.SimBoard.setConnected({ rain: 'P0' });
  try { await ZKB.SimEngine.run(headless()); } catch (e) { /* 空工作区，忽略 */ }
  try { ZKB.SimEngine.stop(); } catch (e) { }
  const rt = ZKB.SimEngine.runtime && ZKB.SimEngine.runtime();
  check('★ 运行时可读（rainValue / pinAin）', !!(rt && rt.rainValue && rt.pinAin));
  if (rt) {
    check('★ rainValue() 按雨量返回 ADC 值', rt.rainValue() === 3276, rt.rainValue());
    check('★ pinAin(0) 接了雨滴传感器 → 返回同一个模拟值',
      rt.pinAin(0) === 3276, rt.pinAin(0));
    check('★ pinAin(1) 没接设备 → 走默认随机值', rt.pinAin(1) !== 3276, rt.pinAin(1));
    ZKB.state.devices.rain.wet = 0;
    check('★ 雨量归零后读到 0（示例里 ≥200 判断会熄灭彩灯）',
      rt.pinAin(0) === 0, rt.pinAin(0));
    ZKB.state.devices.rain.wet = 80;
  }

  /* ================= D. 舞台元素参数控件 ================= */
  section('D. 舞台元素下方直接调参数');
  check('★ 舞台登记了温湿度 / 雨量 / 距离 / 亮度四组参数',
    ['dhtSensor', 'rainSensor', 'ultraSensor', 'lightSensor'].every(
      (k) => !!Stage.paramSpecs()[k]));
  Stage.clear();
  const dhtEl = Stage.add('dhtSensor', 200, 200, true);
  dhtEl.dev = 'dht';
  const rainEl = Stage.add('rainSensor', 420, 200, true);
  rainEl.dev = 'rain';
  Stage.syncDevices();
  await new Promise((r) => setTimeout(r, 700));   /* 等几帧让参数卡建出来 */
  const fos = doc.querySelectorAll('foreignObject.stage-param-fo');
  check('★ 舞台元素下方出现参数卡（foreignObject）', fos.length >= 2, fos.length);
  const allInputs = doc.querySelectorAll('foreignObject.stage-param-fo input[type=range]');
  check('★ 参数卡里有可拖动的滑杆', allInputs.length >= 3, allInputs.length);
  const cardsText = Array.from(doc.querySelectorAll('.stage-param-card')).map((c) => c.textContent).join('|');
  check('★ 温湿度卡片同时有「温度」「湿度」', /温度/.test(cardsText) && /湿度/.test(cardsText), cardsText);
  check('★ 雨滴卡片有「雨量」', /雨量/.test(cardsText), cardsText);

  /* 拖温度滑杆 → state.devices.dht.t 变化，仿真卡片同步 */
  const tInput = Array.from(allInputs).find((el) => {
    const row = el.parentElement;
    return row && /温度/.test(row.textContent);
  });
  check('★ 找到温度滑杆', !!tInput);
  if (tInput) {
    tInput.value = '37';
    tInput.dispatchEvent(new win.Event('input', { bubbles: true }));
    check('★ 拖舞台滑杆直接改了温度值', ZKB.state.devices.dht.t === 37, ZKB.state.devices.dht.t);
    check('★ 虚拟仿真卡片温度读数同步',
      (doc.getElementById('v-dht-t') || {}).textContent === '37',
      (doc.getElementById('v-dht-t') || {}).textContent);
  }
  /* 卡片上的 pointerdown 不应冒泡成「拖元素」 */
  const cardEl = doc.querySelector('.stage-param-card');
  let bubbled = false;
  doc.getElementById('stage-svg').addEventListener('pointerdown', () => { bubbled = true; }, false);
  if (cardEl) cardEl.dispatchEvent(new win.Event('pointerdown', { bubbles: true, cancelable: true }));
  check('★ 卡片上的指针事件不会冒泡触发元素拖动', !bubbled);

  /* ================= E. C 形积木拼接 ================= */
  section('E. C 形积木自适应高度与拼接');
  check('★ 吸附半径加大（默认 28 → ≥40）', B.config.snapRadius >= 40, B.config.snapRadius);
  check('★ 空语句槽加高（默认 24 → ≥40）',
    B.getMainWorkspace().getRenderer().getConstants().EMPTY_STATEMENT_INPUT_HEIGHT >= 40,
    B.getMainWorkspace().getRenderer().getConstants().EMPTY_STATEMENT_INPUT_HEIGHT);
  check('★ 暴露自动包裹接口 ZKB.wrapStatementBlock', typeof ZKB.wrapStatementBlock === 'function');

  const wsC = headless();
  const forev = wsC.newBlock('controls_forever');
  const iff = wsC.newBlock('controls_if');
  const rgb = wsC.newBlock('zk_rgb_one');
  /* 「一直重复」后面先接着一串积木（模拟 C 形块拖到积木链上方） */
  forev.nextConnection.connect(iff.previousConnection);
  iff.nextConnection.connect(rgb.previousConnection);
  check('包裹前：C 形块后面挂着 2 块积木',
    forev.nextConnection.isConnected() && !forev.getInput('SUBSTACK').connection.isConnected());
  const wrapped = ZKB.wrapStatementBlock(forev.id);
  check('★ 拖到别的积木上会自动把下方积木「包进」执行槽',
    wrapped && !forev.nextConnection.isConnected() &&
    forev.getInput('SUBSTACK').connection.isConnected(),
    'wrapped=' + wrapped);
  check('★ 包进去的是原来那串（如果 + 设置彩灯）',
    forev.getInput('SUBSTACK').connection.targetBlock() === iff &&
    iff.getNextBlock() === rgb);
  /* 结构自适应：槽里能继续往下接积木，整串仍挂在 C 形块内。
     像素级高度变化放到真浏览器校验（tools/browser-check-r62.js）里量。 */
  let last = rgb;
  for (let i = 0; i < 3; i++) {
    const w = wsC.newBlock('zk_wait_sec');
    last.nextConnection.connect(w.previousConnection);
    last = w;
  }
  let chainN = 0, cur = forev.getInput('SUBSTACK').connection.targetBlock();
  while (cur) { chainN++; cur = cur.getNextBlock(); }
  check('★ C 形块的执行槽容纳整串积木（自适应长度）', chainN === 5, chainN);
  /* 槽内已有内容时不应重复包裹 */
  const forev2 = wsC.newBlock('controls_forever');
  const inner = wsC.newBlock('zk_rgb_one');
  forev2.getInput('SUBSTACK').connection.connect(inner.previousConnection);
  const tail = wsC.newBlock('zk_wait_sec');
  forev2.nextConnection.connect(tail.previousConnection);
  check('★ 执行槽里已有积木时不会被抢走',
    ZKB.wrapStatementBlock(forev2.id) === false &&
    forev2.getInput('SUBSTACK').connection.targetBlock() === inner &&
    forev2.getNextBlock() === tail);

  /* ================= F. 用户参考工程 ================= */
  section('F. 参考程序能打开、能生成合法代码');
  {
    const raw = fs.existsSync(USER_MXML) ? fs.readFileSync(USER_MXML, 'utf8') : BUILTIN_EXAMPLE;
    const parsed = P.parse(raw, '掌控图形化编程.mxml');
    check('★ 用户导出的 .mxml 能被解析', !!parsed && !!parsed.xml);
    const remapped = P.remapTypes(parsed.xml);
    const wUser = headless();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(remapped), wUser);
    const nBlocks = wUser.getAllBlocks(false).length;
    check('★ 打开后积木完整（含 if / 一直重复 / 读取模拟引脚 嵌套）', nBlocks >= 6, nBlocks);
    const pyUser = ZKB.genPython(wUser);
    check('★ 参考程序生成的 Python 含「读取模拟引脚」判断',
      /read_analog\(\)/.test(pyUser) && /while/.test(pyUser), pyUser.slice(0, 400));
    const tmp = path.join(require('os').tmpdir(), 'zkb_r62_user.py');
    fs.writeFileSync(tmp, pyUser, 'utf8');
    let pyOk = true, pyErr = '';
    try {
      require('child_process').execFileSync('python', ['-c',
        'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', tmp],
        { stdio: 'pipe' });
    } catch (e) { pyOk = false; pyErr = String(e.stderr || e.message).slice(0, 300); }
    check('★ 生成的 Python 能通过 compile() 语法检查', pyOk, pyErr);
    const simUser = ZKB.genSim(wUser);
    let jsOk = true;
    try { win.eval('(async function (S) {\n' + simUser + '\n})'); } catch (e) { jsOk = false; }
    check('★ 生成的仿真代码能被 JS 解析', jsOk);
  }
  check('★ 参考资料 docx 里雨滴传感器接 P0 的结论已落到设备定义',
    /P0/.test(rainMeta.pins.join(',')));

  /* ================= 汇总 ================= */
  console.log('\n────────────────────────────────');
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  if (errs.length) console.log('页面错误：' + errs.slice(0, 3).join(' | '));
  server.close(); dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
