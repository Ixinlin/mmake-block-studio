/* 第二十轮测试：AI 摄像头卡片布局优化 + 图片上传模拟 + AI 语音（转文字 / 合成）
 *
 * 需求来源：
 *   1. 虚拟仿真 · AI 摄像头可以「上传图片」模拟摄像头功能
 *   2. AI 摄像头卡片布局优化：
 *      图标在左上角 → 右侧摄像头画面 → 下方摄像头按钮 → 再下方三大识别功能
 *   3. 积木区「掌控板」新增：
 *      · AI 语音转文字（启动语音转文字 / 结果 / 置信度 / 是否命中指令）
 *      · AI 语音合成（朗读文字 / 停止朗读 / 正在朗读 / 朗读完毕）
 *
 * 测试分七组：
 *   1. 语音积木定义完整性
 *   2. 工具箱登记（掌控板分类，无需拓展设备即可用）
 *   3. 语音服务逻辑（ASR 置信度 / TTS 状态机 / 模拟朗读时长）
 *   4. 双份代码生成（仿真 JS 与 MicroPython）
 *   5. 摄像头卡片布局 DOM（三段式 + 四个按钮）
 *   6. 图片上传模拟摄像头（抽帧亮度 / 主色驱动识别）
 *   7. 掌控板语音小窗（第二十五轮：由屏幕下方小圆点唤起，悬浮在掌控板左侧）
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

function cssRules(text) {
  const out = {};
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(clean))) {
    m[1].split(',').forEach(selRaw => {
      const sel = selRaw.trim().replace(/\s+/g, ' ');
      if (!sel) return;
      (out[sel] = out[sel] || []).push(m[2]);
    });
  }
  return out;
}

const SPEECH_TYPES = [
  'zk_speech_recognize', 'zk_speech_text', 'zk_speech_conf', 'zk_speech_is',
  'zk_speech_speak', 'zk_speech_stop', 'zk_speech_speaking', 'zk_speech_done'
];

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
  /* jsdom 不会解码图片，canvas 也没有真实像素。
     这里做两处「环境适配」（不改产品代码，真实浏览器里用真解码）：
       1) canvas：一旦 drawImage 过，getImageData 返回一张固定纯色画面
       2) win.Image：设 src 后异步触发 onload，等价于真实解码成功 */
  const PIX = [90, 170, 110, 255];              /* 固定画面：中绿色 */
  win.HTMLCanvasElement.prototype.getContext = function () {
    let painted = false;
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      getImageData: (x, y, w, h) => {
        const ww = w || 1, hh = h || 1;
        const data = new Uint8ClampedArray(ww * hh * 4);
        if (painted) for (let i = 0; i < data.length; i += 4) {
          data[i] = PIX[0]; data[i + 1] = PIX[1]; data[i + 2] = PIX[2]; data[i + 3] = PIX[3];
        }
        return { data: data, width: ww, height: hh };
      },
      putImageData: noop,
      drawImage: () => { painted = true; },
      save: noop, restore: noop, scale: noop, translate: noop,
      rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
      fillText: noop, strokeText: noop, setLineDash: noop, setTransform: noop
    };
  };
  win.Image = class StubImage {
    constructor() { this.width = 32; this.height = 18; this.complete = false; this.onload = null; }
    set src(v) {
      this._src = v;
      this.complete = true;
      setTimeout(() => { this.onload && this.onload({ type: 'load', target: this }); }, 5);
    }
    get src() { return this._src || ''; }
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const SP = ZKB.Speech;
  const SB = ZKB.SimBoard;
  const V = ZKB.Vision;

  /* ========== 1. 语音积木定义 ========== */
  console.log('\n=== 1. AI 语音积木定义 ===');
  const ws = new win.Blockly.Workspace();
  const isHat = b => !b.previousConnection;
  const defOK = t => { try { ws.newBlock(t); return true; } catch (e) { return false; } };
  SPEECH_TYPES.forEach(t => check('积木已注册：' + t, defOK(t)));

  let b = ws.newBlock('zk_speech_recognize');
  check('启动语音转文字：帽子块（无 previousConnection）', isHat(b));
  check('启动语音转文字：指令下拉含「随机听一句」占位',
    /随机听一句/.test(JSON.stringify(b.getField('CMD').getOptions())),
    JSON.stringify(b.getField('CMD').getOptions()));
  check('启动语音转文字：下拉含常用课堂指令',
    ['开灯', '关灯', '播放音乐'].every(k =>
      JSON.stringify(b.getField('CMD').getOptions()).indexOf(k) >= 0));
  check('启动语音转文字：默认值为空（=随机听一句）', b.getFieldValue('CMD') === '');
  b.dispose();

  b = ws.newBlock('zk_speech_text');
  check('语音转文字结果：String 输出且无输入槽',
    !!b.outputConnection && b.inputConnection == null);
  b.dispose();
  b = ws.newBlock('zk_speech_conf');
  check('语音识别置信度：Number 输出', !!b.outputConnection);
  b.dispose();
  b = ws.newBlock('zk_speech_is');
  check('听到的指令是…吗：Boolean 输出', !!b.outputConnection);
  check('听到的指令是…吗：含常用指令下拉',
    ['开灯', '关灯'].every(k =>
      JSON.stringify(b.getField('CMD').getOptions()).indexOf(k) >= 0));
  b.dispose();

  b = ws.newBlock('zk_speech_speak');
  check('朗读…：帽子块（无 previousConnection）', isHat(b));
  check('朗读…：文字输入槽 TEXT 存在', !!b.getInput('TEXT'));
  check('朗读…：语速下拉含 慢/正常/快/很快',
    ['慢', '正常', '快', '很快'].every(k =>
      JSON.stringify(b.getField('RATE').getOptions()).indexOf(k) >= 0),
    JSON.stringify(b.getField('RATE').getOptions()));
  check('朗读…：音调下拉含 低沉/正常/偏高',
    ['低沉', '正常', '偏高'].every(k =>
      JSON.stringify(b.getField('PITCH').getOptions()).indexOf(k) >= 0));
  check('朗读…：音量下拉含 轻/中/响',
    ['轻', '中', '响'].every(k =>
      JSON.stringify(b.getField('VOL').getOptions()).indexOf(k) >= 0));
  check('朗读…：语速默认 1（正常）', b.getFieldValue('RATE') === '1');
  b.dispose();

  b = ws.newBlock('zk_speech_stop');
  check('停止朗读：有上连接口、无下连接口',
    !!b.previousConnection && !b.nextConnection);
  b.dispose();
  b = ws.newBlock('zk_speech_speaking');
  check('正在朗读吗：Boolean 输出', !!b.outputConnection);
  b.dispose();
  b = ws.newBlock('zk_speech_done');
  check('朗读完毕：Boolean 输出', !!b.outputConnection);
  b.dispose();

  /* ========== 2. 工具箱登记 ========== */
  console.log('\n=== 2. 工具箱登记 ===');
  /* 语音是板载能力，不依赖任何拓展设备，故 buildToolboxXml([]) 就应包含 */
  const tbXml = ZKB.buildToolboxXml([]);
  check('语音积木登记在「掌控板」分类（无需添加拓展设备即可用）',
    SPEECH_TYPES.every(t => tbXml.indexOf('"' + t + '"') >= 0));
  /* 第六十五轮：掌控板改回单分类，语音积木在「语音识别与朗读」分组里 */
  const boardCat = /<category name="掌控板"[\s\S]*?<\/category>/.exec(tbXml);
  check('★ 掌控板分类块已取到', !!boardCat);
  check('★ 8 个语音积木都在掌控板分类内部',
    boardCat && SPEECH_TYPES.every(t => boardCat[0].indexOf('"' + t + '"') >= 0));
  check('语音积木登记在掌控板分组附近、拓展分类之前（板载能力，不需设备）',
    tbXml.indexOf('zk_speech_recognize') > 0 &&
    !/<category name="拓展[^"]*"[\s\S]*?zk_speech_recognize/.test(tbXml));

  /* ========== 3. 语音服务逻辑 ========== */
  console.log('\n=== 3. AI 语音服务逻辑 ===');
  check('ZKB.Speech 已挂载', !!SP);
  check('ASR 指令池非空且含中文',
    SP.ASR_COMMANDS.length >= 20 &&
    SP.ASR_COMMANDS.every(c => /[一-龥]/.test(c)), SP.ASR_COMMANDS.length);
  check('ASR 预设与旧 WiFi 语音识别设备一致',
    ['开灯', '关灯', '开风扇', '关风扇', '播放音乐', '停止']
      .every(k => SP.ASR_PRESET.indexOf(k) >= 0));

  /* 置信度随音量变化 */
  const cQuiet = SP.confByVolume(80);      /* 极小声 */
  const cMid = SP.confByVolume(1500);
  const cLoud = SP.confByVolume(3900);
  check('音量极低时置信度明显偏低', cQuiet < 45, cQuiet);
  check('中等音量置信度居中', cMid > cQuiet && cMid < cLoud, [cQuiet, cMid, cLoud].join('/'));
  check('音量充足时置信度高', cLoud >= 90, cLoud);
  check('置信度始终在 0~100 之间',
    [0, 100, 2048, 4095, 99999].every(v => {
      const c = SP.confByVolume(v);
      return c >= 0 && c <= 100;
    }));

  /* 启动识别 */
  let r = SP.asrStart('', 2000);
  check('随机聆听返回一条指令', typeof r === 'string' && r.length > 0, r);
  check('随机聆听的结果在指令池内', SP.ASR_COMMANDS.indexOf(r) >= 0, r);
  check('语音转文字结果与启动一致', SP.asrText() === r);
  check('置信度已记录', SP.asrConf() > 0, SP.asrConf());
  r = SP.asrStart('开灯', 2000);
  check('指定指令时返回该指令', r === '开灯');
  check('指定指令置信度更高（≥88）', SP.asrConf() >= 88, SP.asrConf());
  check('听到的指令是 开灯 吗 → 真', SP.asrIs('开灯') === true);
  check('听到的指令是 关灯 吗 → 假', SP.asrIs('关灯') === false);
  check('识别历史已记录', SP.asrHistory().length >= 2);
  check('识别历史按时间倒序', SP.asrHistory()[0].text === '开灯');
  check('同步到 WiFi 语音识别设备（旧积木 zk_asr_text 可读到）',
    ZKB.state.net.asr.text === '开灯', ZKB.state.net.asr.text);

  /* 置信度档位 */
  check('置信度档位：不限 → 恒真', SP.asrConfLevel('any') === true);
  check('置信度档位：很高（≥92）在指定指令下为真', SP.asrConfLevel('veryhigh') === true);
  SP.asrStart('', 60);           /* 极小声 → 低置信度 */
  check('低音量下「很高」档位为假', SP.asrConfLevel('veryhigh') === false,
    SP.asrConf());

  /* 语音合成状态机 */
  SP.stop();
  check('初始未朗读', SP.speaking() === false);
  check('初始朗读完毕标记为真', SP.done() === true);
  const durNormal = SP.simDuration('你好世界', 1);
  const durFast = SP.simDuration('你好世界', 2);
  const durSlow = SP.simDuration('你好世界', 0.5);
  check('模拟朗读时长随语速加快而缩短', durFast < durNormal && durNormal < durSlow,
    [durSlow, durNormal, durFast].join('/'));
  check('模拟朗读时长有下限（不会瞬间读完）', SP.simDuration('', 1) >= 400);

  /* jsdom 无 SpeechSynthesis，应降级为模拟朗读（仍能跑通状态机） */
  check('无 Web Speech 时 hasWebVoice 为假（走模拟朗读）', SP.hasWebVoice() === false);
  const pSpeak = SP.speak('掌控板你好', 1, 1, 1);
  check('speak 返回 Promise', pSpeak && typeof pSpeak.then === 'function');
  return Promise.resolve(pSpeak).then(function (ok) {
    check('speak 成功发起朗读', ok === true);
    check('朗读中被标记为「正在朗读」', SP.speaking() === true, SP.speaking());
    check('朗读文本已记录', SP.lastText() === '掌控板你好', SP.lastText());
    check('朗读期间「朗读完毕」为假', SP.done() === false);
    check('空文本不朗读', SP.speak('') === false || SP.speaking() === false);

    /* 等待模拟朗读结束 */
    return SP.waitDone(4000);
  }).then(function (finished) {
    check('等待后朗读已结束', finished === true);
    check('结束后「正在朗读」为假', SP.speaking() === false);
    check('结束后「朗读完毕」为真', SP.done() === true);

    /* 连续朗读应打断上一句 */
    SP.speak('第一句很长很长的话', 0.5, 1, 1);
    SP.speak('第二句', 1, 1, 1);
    check('连续朗读以最后一句为准', SP.lastText() === '第二句', SP.lastText());
    SP.stop();
    check('停止朗读后状态复位', SP.speaking() === false && SP.done() === true);

    /* ========== 4. 代码生成 ========== */
    console.log('\n=== 4. 代码生成 ===');
    function attachValue(host, valBl) {
      const inp = host.getInput('V');
      if (!inp) return false;
      try { if (inp.connection.shadowDom) inp.connection.setShadowDom(null); } catch (e) { }
      try { inp.connection.connect(valBl.outputConnection); } catch (e) { return false; }
      return true;
    }
    function buildWS() {
      const w = new win.Blockly.Workspace();
      const hats = [], vals = [];
      SPEECH_TYPES.forEach(t => {
        const bl = w.newBlock(t);
        if (bl.outputConnection) vals.push(bl); else hats.push(bl);
      });
      for (let i = 0; i < hats.length - 1; i++) {
        if (hats[i].nextConnection && hats[i + 1].previousConnection) {
          hats[i].nextConnection.connect(hats[i + 1].previousConnection);
        }
      }
      const holders = vals.map(bl => {
        const h = w.newBlock('zk_print');
        attachValue(h, bl);
        return h;
      });
      return { w: w, holders: holders };
    }
    const A = buildWS();
    const simJS = ZKB.genSim(A.w);
    check('仿真 JS：无 undefined 残留',
      simJS.indexOf('undefined') < 0 &&
      A.holders.every(h => {
        try {
          return win.Blockly.JavaScript.valueToCode(h, 'V', win.Blockly.JavaScript.ORDER_NONE)
            .indexOf('undefined') < 0;
        } catch (e) { return false; }
      }), simJS);
    check('仿真 JS：调用 S.speechRecognize', /S\.speechRecognize\(/.test(simJS), simJS);
    check('仿真 JS：调用 S.speechSpeak 且 await（等朗读）',
      /await S\.speechSpeak\(/.test(simJS), simJS);
    check('仿真 JS：朗读带语速/音调/音量三个参数',
      /S\.speechSpeak\((?:[^()]|\([^()]*\))*?,\s*[\d.]+,\s*[\d.]+,\s*[\d.]+\)/.test(simJS), simJS);
    check('仿真 JS：调用 S.speechStop', /S\.speechStop\(/.test(simJS));
    const jsVals = A.holders.map(h => {
      try { return win.Blockly.JavaScript.valueToCode(h, 'V', win.Blockly.JavaScript.ORDER_NONE); }
      catch (e) { return ''; }
    });
    check('仿真 JS：文本读 S.speechText', jsVals.some(c => /S\.speechText\(\)/.test(c)),
      jsVals.join(' | '));
    check('仿真 JS：置信度读 S.speechConf', jsVals.some(c => /S\.speechConf\(\)/.test(c)));
    check('仿真 JS：正在朗读读 S.speechSpeaking',
      jsVals.some(c => /S\.speechSpeaking\(\)/.test(c)));
    check('仿真 JS：朗读完毕读 S.speechDone',
      jsVals.some(c => /S\.speechDone\(\)/.test(c)));

    const B = buildWS();
    const simPY = ZKB.genPython(B.w);
    check('MicroPython：无 undefined 残留', simPY.indexOf('undefined') < 0, simPY);
    check('MicroPython：注入 _speech_recognize 函数', /def _speech_recognize/.test(simPY));
    check('MicroPython：注入 _speech_speak 函数', /def _speech_speak/.test(simPY));
    check('MicroPython：注入 _speech_stop 函数', /def _speech_stop/.test(simPY));
    check('MicroPython：调用 _speech_recognize("")', /_speech_recognize\(""\)/.test(simPY), simPY);
    check('MicroPython：调用 _speech_speak 且带四个参数',
      /_speech_speak\((?:[^()]|\([^()]*\))*?,\s*[\d.]+,\s*[\d.]+,\s*[\d.]+\)/.test(simPY),
      (simPY.match(/.*_speech_speak.*/g) || ['<无 _speech_speak 行>']).join(' ⏎ '));
    const pyVals = B.holders.map(h => {
      try { return win.Blockly.Python.valueToCode(h, 'V', win.Blockly.Python.ORDER_NONE); }
      catch (e) { return ''; }
    });
    check('MicroPython：文本读 _speech_text()',
      pyVals.some(c => /_speech_text\(\)/.test(c)), pyVals.join(' | '));
    check('MicroPython：置信度读 _speech_conf()',
      pyVals.some(c => /_speech_conf\(\)/.test(c)));

    /* ========== 5. 摄像头卡片布局 ========== */
    console.log('\n=== 5. 摄像头卡片三段式布局 ===');
    const camViewRules = cssRules(fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8'));
    return (async function () {
    SB.setDevices(['camera']);
    await new Promise(r => setTimeout(r, 300));
    const card = doc.querySelector('#card-camera');
    check('AI 摄像头卡片已渲染', !!card);
    check('仍是两格大卡（wide）', card && card.classList.contains('wide'));
    check('第一层：左上角图标位 .cam-logo',
      !!card.querySelector('.cam-top .cam-logo'));
    check('左上角图标内含 SVG', !!card.querySelector('.cam-logo svg'));
    check('第一层：右侧画面 .cam-viewbox',
      !!card.querySelector('.cam-top .cam-viewbox'));
    check('画面内有兜底占位 .cam-fallback', !!card.querySelector('#cam-fallback'));
    check('第二层：按钮行 .cam-btns', !!card.querySelector('.cam-btns'));
    check('按钮行含拍照/调用摄像头/上传图片/清除画面 四个按钮',
    card.querySelectorAll('.cam-btns .chip-btn').length === 4,
      card.querySelectorAll('.cam-btns .chip-btn').length);
    check('第三层：三大识别面板区 .cam-panels', !!card.querySelector('.cam-panels'));
    check('三大面板均在 .cam-panels 内',
      card.querySelectorAll('.cam-panels .cam-panel').length === 3,
      card.querySelectorAll('.cam-panels .cam-panel').length);
    /* 顺序：cam-top → cam-btns → cam-panels */
    const wrap = card.querySelector('.cam-wrap');
    const kids = [...wrap.children].map(e => e.className);
    check('DOM 顺序为 画面 → 按钮 → 面板',
      kids[0] === 'cam-top' && kids[1] === 'cam-btns' && kids[2] === 'cam-panels',
      kids.join(' / '));

    /* ========== 6. 上传图片模拟摄像头 ========== */
    console.log('\n=== 6. 上传图片模拟摄像头 ===');
    const uSrc = fs.readFileSync(path.join(ROOT, 'tools', 'shots', 'r19-camera-card.png'));
    /* 构造一个 2x2 的 PNG（纯色，深灰偏亮），避免依赖外部图片 */
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
      'base64');
    /* 上传前先切到「印刷文字」识别：上传完成后会自动跑一次当前模式，
       这样可以同时验证「自动识别已执行」和「来源标记为真实画面」 */
    const vmodeText = card.querySelector('[data-vmode="text"]');
    if (vmodeText) vmodeText.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    const upFile = new win.File([png], '测试画面.png', { type: 'image/png' });
    card.querySelector('#cam-upload').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    /* 上传按钮会动态创建 <input type=file>，jsdom 里直接找到它塞文件 */
    const fileInputs = [...doc.querySelectorAll('input[type=file]')];
    const dynInput = fileInputs[fileInputs.length - 1];
    check('上传按钮动态创建了 file input', !!dynInput);
    check('file input 限定 image/*', dynInput && dynInput.accept === 'image/*');
    Object.defineProperty(dynInput, 'files', { value: [upFile], configurable: true });
    dynInput.dispatchEvent(new win.Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    const DV = ZKB.state.devices.camera;
    check('上传后取景框内出现 <img>', !!card.querySelector('#cam-view img'));
    check('上传后兜底占位已隐藏',
      card.querySelector('#cam-fallback').style.display === 'none');
    /* 兜底隐藏后画面区不能塌：比例由 .cam-viewbox 承担（真实浏览器量测见 tools/verify-r20-voice.js）*/
    check('兜底占位隐藏后画面区仍由 .cam-viewbox 承担比例',
      /aspect-ratio:\s*16\s*\/\s*9/.test(camViewRules['.cam-viewbox'].join('')) &&
      /position:\s*absolute/.test(camViewRules['.cam-screen'].join('')),
      camViewRules['.cam-viewbox'] && camViewRules['.cam-viewbox'].join(''));
    check('上传后标记来源为 upload', DV.srcKind === 'upload', DV.srcKind);
    check('上传后 real=true（识别走真实画面）', DV.real === true);
    check('已抽取平均亮度 0~255',
      typeof DV.realBrightness === 'number' && DV.realBrightness >= 0 && DV.realBrightness <= 255,
      DV.realBrightness);
    check('已抽取平均色 RGB 三元组',
      Array.isArray(DV.realHue) && DV.realHue.length === 3, JSON.stringify(DV.realHue));
    check('已按主色给出标签', typeof DV.label === 'string' && DV.label.length > 0, DV.label);
    check('状态栏显示已上传图片',
      /已上传图片/.test(card.querySelector('#cam-real-st').textContent),
      card.querySelector('#cam-real-st').textContent);
    check('上传后自动跑了一次识别，结果位已填充',
      card.querySelector('#v-vis-ocr').textContent !== '—',
      card.querySelector('#v-vis-ocr').textContent);

    /* 上传图片的亮度会影响文字识别置信度（vision 内部按 realBrightness 判定） */
    const vis = V._vis(1);
    check('视觉状态记录了来源 cam（上传图片等同真实画面）',
      vis.ocrSource === 'cam', vis.ocrSource);
    check('文字识别置信度随画面亮度计算（0~100）',
      vis.ocrConf >= 0 && vis.ocrConf <= 100, vis.ocrConf);

    /* 清除画面 */
    card.querySelector('#cam-clear').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 200));
    check('清除后取景框内的 <img> 已移除', !card.querySelector('#cam-view img'));
    check('清除后兜底占位恢复显示', card.querySelector('#cam-fallback').style.display !== 'none');
    check('清除后回到纯模拟（real=false）', DV.real === false);
    check('清除后来源标记为 sim', DV.srcKind === 'sim', DV.srcKind);
    check('清除后状态栏提示可上传图片',
      /上传图片/.test(card.querySelector('#cam-real-st').textContent),
      card.querySelector('#cam-real-st').textContent);
    void uSrc;

    /* ========== 7. 掌控板语音小窗（第二十五轮：由屏幕下方小圆点唤起） ========== */
    console.log('\n=== 7. 掌控板语音小窗 ===');
    /* 先确认板载传感器窗口里的语音区已被移除 */
    SB.openSensorPanel();
    await new Promise(r => setTimeout(r, 200));
    const spPanel = doc.getElementById('sensor-panel');
    check('板载传感器窗口已打开', !spPanel.classList.contains('hidden'));
    check('板载传感器窗口不再含语音区（.sp-voice 已移除）',
      !spPanel.querySelector('.sp-voice') && !doc.getElementById('sp-asr-run') &&
      !doc.getElementById('sp-tts-play'));
    check('板载传感器窗口仍保留麦克风/光线调节',
      !!doc.getElementById('sp-sound') && !!doc.getElementById('sp-light'));
    doc.getElementById('sensor-panel').classList.add('hidden');

    /* 点语音小圆点 → 弹出小窗 */
    const vpPanel = doc.getElementById('voice-panel');
    check('掌控板语音小窗默认隐藏', !!vpPanel && vpPanel.hidden === true);
    const voiceDot = doc.getElementById('board-voice-dot');
    check('掌控板屏幕下方有语音小圆点', !!voiceDot);
    check('小圆点标记为语音入口 data-act=voice',
      voiceDot && voiceDot.getAttribute('data-act') === 'voice');
    /* 事件链：#b3-board 上 mousedown 委托 → data-act=voice → toggleVoicePanel。
       jsdom 里 closest/getBoundingClientRect 行为与浏览器不同，
       这里直接调公开方法验证逻辑，事件链由 Chromium 脚本 tools/verify-r21-voice-popup.js 覆盖 */
    SB.toggleVoicePanel();
    await new Promise(r => setTimeout(r, 250));
    check('打开语音小窗后小窗显示', vpPanel && vpPanel.hidden === false);
    check('小圆点已高亮', voiceDot.classList.contains('on'));
    SB.closeVoicePanel();
    await new Promise(r => setTimeout(r, 100));
    check('关闭后小窗隐藏', vpPanel.hidden === true);
    check('关闭后小圆点取消高亮', !voiceDot.classList.contains('on'));
    check('切换式开关：再点一次可重新打开',
      (SB.toggleVoicePanel(), vpPanel.hidden === false));
    check('打开后仍高亮小圆点', voiceDot.classList.contains('on'));
    check('小窗用 fixed 悬浮在场景外（避开 3D 透视）',
      win.getComputedStyle(vpPanel).position === 'fixed' && !vpPanel.closest('#b3-scene'));
    check('小窗挂在 #sim-board-wrap 内', !!vpPanel.closest('#sim-board-wrap'));
    check('含语音转文字下拉 #vp-asr-cmd', !!doc.getElementById('vp-asr-cmd'));
    check('下拉已填充指令（≥20 项）',
      doc.getElementById('vp-asr-cmd').options.length >= 21,
      doc.getElementById('vp-asr-cmd').options.length);
    check('下拉首项为「随机听一句」',
      /随机听一句/.test(doc.getElementById('vp-asr-cmd').options[0].textContent));
    check('含「开始聆听」按钮', !!doc.getElementById('vp-asr-run'));
    check('含朗读文字输入框', !!doc.getElementById('vp-tts-text'));
    check('含语速下拉（慢/正常/快/很快）',
      [...doc.getElementById('vp-tts-rate').options].map(o => o.textContent).join(',')
        === '慢,正常,快,很快');
    check('含「朗读」「停止」按钮',
      !!doc.getElementById('vp-tts-play') && !!doc.getElementById('vp-tts-stop'));
    check('含关闭按钮 #voice-close', !!doc.getElementById('voice-close'));

    /* 开始聆听（选中「开风扇」） */
    doc.getElementById('vp-asr-cmd').value = '开风扇';
    doc.getElementById('vp-asr-run').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 150));
    check('聆听后回显文字为「开风扇」',
      doc.getElementById('vp-asr-text').textContent === '开风扇',
      doc.getElementById('vp-asr-text').textContent);
    check('聆听后回显置信度为百分比数字',
      /^\d+%$/.test(doc.getElementById('vp-asr-conf').textContent),
      doc.getElementById('vp-asr-conf').textContent);

    /* 朗读 */
    doc.getElementById('vp-tts-text').value = '掌控板语音合成测试';
    doc.getElementById('vp-tts-play').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 120));
    check('朗读后状态显示「朗读中…」',
      /朗读中/.test(doc.getElementById('vp-tts-st').textContent),
      doc.getElementById('vp-tts-st').textContent);
    doc.getElementById('vp-tts-stop').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 120));
    check('停止后状态不再是「朗读中」',
      !/朗读中/.test(doc.getElementById('vp-tts-st').textContent),
      doc.getElementById('vp-tts-st').textContent);

    /* ========== 8. 清理 ========== */
    console.log('\n=== 8. 清理 ===');
    SB.setDevices([]);
    await new Promise(r => setTimeout(r, 100));
    check('设备可全部清空', doc.querySelectorAll('#sim-devices .dev-card').length === 0);
    if (SB.closeVoicePanel) SB.closeVoicePanel();
    check('语音小窗已关闭', doc.getElementById('voice-panel').hidden === true);
    SP.stop();
    check('朗读已停止', SP.speaking() === false);

    console.log('\n' + '='.repeat(62));
    console.log('第二十轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
    console.log('='.repeat(62));
    server.close();
    process.exit(fail ? 1 : 0);
    })();
  });
});