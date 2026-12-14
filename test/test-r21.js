/* 第二十五轮测试：掌控板语音小窗口
 * 覆盖：SVG 语音小圆点 / 浮窗结构与初始隐藏 / 点击开合与高亮 /
 *       指令下拉填充 / 语音转文字 / 文字转语音 / 关闭按钮 /
 *       积木事件同步 / 导出 API */
const http = require('http');
const path = require('path');
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml'
};
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain; charset=utf-8' });
  res.end(fs.readFileSync(f));
});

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
    let painted = false;
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      getImageData: (x, y, w, h) => {
        const ww = w || 1, hh = h || 1;
        const data = new Uint8ClampedArray(ww * hh * 4);
        if (painted) for (let i = 0; i < data.length; i += 4) {
          data[i] = 90; data[i + 1] = 170; data[i + 2] = 110; data[i + 3] = 255;
        }
        return { data: data, width: ww, height: hh };
      },
      putImageData: noop,
      drawImage: () => { painted = true; },
      save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
      fillText: noop, strokeText: noop, setLineDash: noop, setTransform: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const SB = ZKB.SimBoard;
  const SP = ZKB.Speech;
  /* 普通按钮用 click 模拟 */
  const click = el => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));

  await doc.querySelector('.mode-tab[data-mode="sim"]').click();
  await new Promise(r => setTimeout(r, 600));

  /* ========== 1. 语音小圆点（屏幕下方的金色圆点，SVG） ========== */
  console.log('\n=== 1. 屏幕下方的语音小圆点 ===');
  const dots = [...doc.querySelectorAll('.b3-voice-dot')];
  check('掌控板存在语音小圆点 .b3-voice-dot', dots.length >= 1, '数量=' + dots.length);
  check('正反面各一个（背面同样可点）', dots.length === 2, '数量=' + dots.length);
  const dot = doc.getElementById('board-voice-dot') || dots[0];
  check('正面小圆点带唯一 id #board-voice-dot', !!doc.getElementById('board-voice-dot'));
  check('小圆点挂在 3D 板内（.b3-board 内）',
    !!dot && !!dot.closest('#b3-board'), dot && !!dot.closest('#b3-board'));
  check('小圆点标记 data-act="voice"',
    !!dot && dot.getAttribute('data-act') === 'voice');
  check('小圆点带 title 提示', !!dot && /语音/.test(dot.getAttribute('title') || ''));
  const c1 = dot ? dot.querySelector('circle') : null;
  check('小圆点保留金色外圈（r=11）',
    !!c1 && c1.getAttribute('r') === '11' && /e8c24a|c9a233/i.test(c1.getAttribute('fill') || ''),
    c1 && (c1.getAttribute('r') + '/' + c1.getAttribute('fill')));
  check('小圆点含麦克风剪影（非纯圆点）',
    !!dot && dot.querySelectorAll('line, path').length >= 3,
    'line/path 数=' + (dot ? dot.querySelectorAll('line, path').length : 0));
  check('小圆点含透明热区（便于点中）',
    !!dot && !!dot.querySelector('rect[fill="transparent"]'));

  /* 位置：小圆点应在屏幕（白色外框）下方居中 */
  if (c1) {
    const cx = Number(c1.getAttribute('cx')), cy = Number(c1.getAttribute('cy'));
    check('小圆点在屏幕下方（cy=210 > 屏幕下边框 194）', cy > 194, 'cy=' + cy);
    check('小圆点水平居中（cx=210）', cx === 210, 'cx=' + cx);
  }
  check('正面屏幕（白框）仍存在', !!doc.getElementById('b3-oled'));
  check('触摸焊盘 P Y T H O N 未受影响',
    !!doc.querySelector('[data-act="touch"][data-key="N"]'));
  check('麦克风/光线传感器点击未受影响',
    !!doc.querySelector('[data-act="sensor"][data-k="sound"]') &&
    !!doc.querySelector('[data-act="sensor"][data-k="light"]'));

  /* ========== 2. 语音小窗口结构 ========== */
  console.log('\n=== 2. 语音小窗口结构 ===');
  const panel = doc.getElementById('voice-panel');
  check('存在语音小窗口 #voice-panel', !!panel);
  check('只有一个语音小窗口（不重复）', doc.querySelectorAll('#voice-panel').length === 1,
    doc.querySelectorAll('#voice-panel').length);
  /* 注意：小窗口刻意 NOT 放在 .b3-scene 里。
     .b3-scene 有 perspective，会把 position:fixed 的坐标按 3D 变换扭曲，
     实测 left 会被算成 1927（视口仅 1560），整个面板飞出屏幕。
     所以它挂在 #sim-board-wrap 下，由 placeVoicePanel() 按板子实测坐标定位。 */
  check('小窗口不在 3D 场景内（避开 perspective 扭曲 fixed）',
    !!panel && !panel.closest('#b3-scene'));
  check('小窗口挂在 #sim-board-wrap 下（与板子同级）',
    !!panel && !!panel.closest('#sim-board-wrap'));
  check('小窗口初始为隐藏状态', !!panel && panel.hidden === true, panel && panel.hidden);
  check('小窗口标题为「AI 语音」',
    !!panel && /AI\s*语音/.test(panel.querySelector('.zk-voice-hd').textContent));
  check('含关闭按钮 #voice-close', !!panel && !!doc.getElementById('voice-close'));
  check('含语音转文字区', !!panel && /语音转文字/.test(panel.textContent));
  check('含文字转语音区', !!panel && /文字转语音/.test(panel.textContent));
  check('含指令下拉 #vp-asr-cmd', !!doc.getElementById('vp-asr-cmd'));
  check('含「开始聆听」按钮 #vp-asr-run', !!doc.getElementById('vp-asr-run'));
  check('含转文字回显位 #vp-asr-text', !!doc.getElementById('vp-asr-text'));
  check('含置信度回显位 #vp-asr-conf', !!doc.getElementById('vp-asr-conf'));
  check('含朗读输入框 #vp-tts-text', !!doc.getElementById('vp-tts-text'));
  check('含语速下拉 #vp-tts-rate', !!doc.getElementById('vp-tts-rate'));
  check('含「朗读」按钮 #vp-tts-play', !!doc.getElementById('vp-tts-play'));
  check('含「停止」按钮 #vp-tts-stop', !!doc.getElementById('vp-tts-stop'));
  check('含朗读状态位 #vp-tts-st', !!doc.getElementById('vp-tts-st'));
  check('语速下拉含慢/正常/快/很快',
    ['0.7', '1', '1.4', '1.8'].every(v =>
      [...doc.getElementById('vp-tts-rate').options].some(o => o.value === v)));
  check('两块功能区都有 .zk-voice-sec 包裹',
    !!panel && panel.querySelectorAll('.zk-voice-sec').length === 2,
    panel && panel.querySelectorAll('.zk-voice-sec').length);

  /* ========== 3. 点击小圆点开合 ========== */
  console.log('\n=== 3. 点击小圆点开合小窗口 ===');
  /* jsdom 无 hit-test，SVG 圆点用 mousedown 事件模拟点击（产品监听的就是 mousedown）*/
  const dotClick = el => el.dispatchEvent(new win.MouseEvent('mousedown', { bubbles: true }));
  dotClick(dot);
  await new Promise(r => setTimeout(r, 200));
  check('点击小圆点后小窗口显示', panel.hidden === false);
  check('小圆点高亮（.on）', dot.classList.contains('on'));
  check('指令下拉已自动填充（≥20 项）',
    doc.getElementById('vp-asr-cmd').options.length >= 20,
    doc.getElementById('vp-asr-cmd').options.length);

  dotClick(dot);
  await new Promise(r => setTimeout(r, 200));
  check('再次点击小圆点后小窗口隐藏', panel.hidden === true);
  check('小圆点取消高亮', !dot.classList.contains('on'));

  /* 背面小圆点同样可点 */
  const backDot = dots.find(d => d !== dot);
  check('背面小圆点不带 id（避免与正面重复）',
    !!backDot && !backDot.id, backDot && backDot.id);
  dotClick(backDot);
  await new Promise(r => setTimeout(r, 200));
  check('点击背面小圆点也能打开小窗口', panel.hidden === false);
  check('背面小圆点也高亮', backDot.classList.contains('on'));
  check('正反两面小圆点高亮同步',
    dot.classList.contains('on') && backDot.classList.contains('on'));

  click(doc.getElementById('voice-close'));
  await new Promise(r => setTimeout(r, 200));
  check('点关闭按钮可关闭小窗口', panel.hidden === true);
  check('关闭后小圆点也取消高亮',
    !dot.classList.contains('on') && !backDot.classList.contains('on'));

  /* 导出 API */
  check('导出 openVoicePanel', typeof SB.openVoicePanel === 'function');
  check('导出 closeVoicePanel', typeof SB.closeVoicePanel === 'function');
  check('导出 toggleVoicePanel', typeof SB.toggleVoicePanel === 'function');
  SB.openVoicePanel();
  await new Promise(r => setTimeout(r, 200));
  check('openVoicePanel() 可直接打开', panel.hidden === false);
  SB.closeVoicePanel();
  await new Promise(r => setTimeout(r, 200));
  check('closeVoicePanel() 可直接关闭', panel.hidden === true);
  SB.toggleVoicePanel();
  await new Promise(r => setTimeout(r, 200));
  check('toggleVoicePanel() 可切换打开', panel.hidden === false);
  SB.toggleVoicePanel();
  await new Promise(r => setTimeout(r, 300));

  /* ========== 4. 语音转文字 ========== */
  console.log('\n=== 4. 语音小窗口里的语音转文字 ===');
  SB.openVoicePanel();
  await new Promise(r => setTimeout(r, 200));
  const cmdSel = doc.getElementById('vp-asr-cmd');
  check('小窗口下拉已填充（≥20 项）', cmdSel.options.length >= 20, cmdSel.options.length);
  check('下拉首项为「（随机听一句）」',
    /随机/.test(cmdSel.options[0] ? cmdSel.options[0].textContent : ''));
  check('下拉含课堂指令「开灯」「关灯」',
    [...cmdSel.options].some(o => o.value === '开灯') &&
    [...cmdSel.options].some(o => o.value === '关灯'));
  cmdSel.value = '开风扇';
  click(doc.getElementById('vp-asr-run'));
  await new Promise(r => setTimeout(r, 200));
  check('聆听后回显「开风扇」',
    doc.getElementById('vp-asr-text').textContent === '开风扇',
    doc.getElementById('vp-asr-text').textContent);
  check('聆听后显示置信度百分比',
    /^\d+%$/.test(doc.getElementById('vp-asr-conf').textContent),
    doc.getElementById('vp-asr-conf').textContent);
  check('指定指令时置信度 ≥92（很高档）',
    parseInt(doc.getElementById('vp-asr-conf').textContent, 10) >= 92,
    doc.getElementById('vp-asr-conf').textContent);
  check('小窗口与语音服务共用同一份状态',
    SP.asrText() === '开风扇' && doc.getElementById('vp-asr-text').textContent === SP.asrText(),
    SP.asrText());

  /* 随机听一句 */
  cmdSel.value = '';
  click(doc.getElementById('vp-asr-run'));
  await new Promise(r => setTimeout(r, 200));
  check('留空＝随机听一句（从指令库抽）',
    SP.ASR_COMMANDS.indexOf(doc.getElementById('vp-asr-text').textContent) >= 0,
    doc.getElementById('vp-asr-text').textContent);
  check('随机聆听后回显同步更新',
    doc.getElementById('vp-asr-text').textContent === SP.asrText());

  /* ========== 5. 文字转语音 ========== */
  console.log('\n=== 5. 语音小窗口里的文字转语音 ===');
  const ttsText = doc.getElementById('vp-tts-text');
  const ttsSt = doc.getElementById('vp-tts-st');
  check('朗读输入框有默认内容', !!ttsText.value && ttsText.value.length > 0, ttsText.value);
  ttsText.value = '小窗口朗读测试';
  click(doc.getElementById('vp-tts-play'));
  await new Promise(r => setTimeout(r, 300));
  check('点击朗读后状态为「朗读中…」', ttsSt.textContent === '朗读中…', ttsSt.textContent);
  check('语音服务记录了朗读文本', SP.lastText() === '小窗口朗读测试', SP.lastText());
  click(doc.getElementById('vp-tts-stop'));
  await new Promise(r => setTimeout(r, 300));
  check('点停止后不再朗读', SP.speaking() === false);
  check('停止后状态不是「朗读中…」', ttsSt.textContent !== '朗读中…', ttsSt.textContent);

  /* 空文本保护 */
  ttsText.value = '   ';
  click(doc.getElementById('vp-tts-play'));
  await new Promise(r => setTimeout(r, 200));
  check('空文本时点击朗读不会崩，且不进入朗读态', SP.speaking() === false);

  /* ========== 6. 积木运行同步到小窗口 ========== */
  console.log('\n=== 6. 积木运行结果同步到小窗口 ===');
  /* 只调 asrStart，不手动派发事件——验证 asrStart 自己会广播（zk-speech）*/
  SP.asrStart('播放音乐');
  await new Promise(r => setTimeout(r, 200));
  check('积木「启动语音转文字」结果同步显示',
    doc.getElementById('vp-asr-text').textContent === '播放音乐',
    doc.getElementById('vp-asr-text').textContent);
  const pSpeak = SP.speak('积木朗读同步', 1, 1, 1);
  win.dispatchEvent(new win.CustomEvent('zk-speech',
    { detail: { speaking: true, text: '积木朗读同步' } }));
  await new Promise(r => setTimeout(r, 200));
  check('积木「朗读」开始后小窗口显示朗读中',
    ttsSt.textContent === '朗读中…', ttsSt.textContent);
  await Promise.resolve(pSpeak);
  /* 模拟朗读是 setTimeout 驱动的（无 Web Speech 时按字数估算时长），
     需等simDuration 走完，onend 才会广播结束状态 */
  await SP.waitDone(4000);
  await new Promise(r => setTimeout(r, 200));
  check('朗读结束后小窗口回显「已念完」',
    /已念完/.test(ttsSt.textContent), ttsSt.textContent);

  /* ========== 7. 传感器面板已无语音区（第二十五轮需求） ========== */
  console.log('\n=== 7. 传感器面板已无语音区（语音功能只在小窗口） ===');
  SB.openSensorPanel();
  await new Promise(r => setTimeout(r, 300));

  /* 需求：语音转文字/文字转语音已从传感器面板移出，统一由
     掌控板屏幕下方的小圆点唤起的悬浮小窗口承载 */
  check('传感器面板不再有语音转文字输入框', !doc.getElementById('sp-asr-cmd'));
  check('传感器面板不再有语音转文字按钮', !doc.getElementById('sp-asr-run'));
  check('传感器面板不再有语音结果区', !doc.getElementById('sp-asr-text'));
  check('传感器面板不再有朗读文本框', !doc.getElementById('sp-tts-text'));
  check('传感器面板不再有朗读按钮', !doc.getElementById('sp-tts-play'));
  check('传感器面板不再有停止按钮', !doc.getElementById('sp-tts-stop'));
  check('传感器面板内无 .sp-voice 区块', doc.querySelectorAll('#sensor-panel .sp-voice').length === 0);
  /* 传感器面板本体仍应正常工作（麦克风/光线调节没被误删） */
  check('传感器面板本体仍在', !!doc.getElementById('sensor-panel'));
  check('麦克风调节控件仍在', !!doc.getElementById('sp-sound'));
  check('光线调节控件仍在', !!doc.getElementById('sp-light'));

  /* 语音能力只在小窗口里，且小窗口的指令库是完整的 */
  check('语音小窗口有指令下拉', !!cmdSel && cmdSel.options.length >= 20,
    cmdSel ? cmdSel.options.length : '无');
  check('指令库里含常用指令',
    [...cmdSel.options].some(o => o.value === '开风扇'));

  /* 重复打开不会叠加下拉项 */
  const n1 = cmdSel.options.length;
  SB.openVoicePanel(); SB.openVoicePanel(); SB.openVoicePanel();
  await new Promise(r => setTimeout(r, 300));
  check('多次打开语音小窗口不叠加下拉项',
    cmdSel.options.length === n1, n1 + ' → ' + cmdSel.options.length);

  /* ========== 8. 清理 ========== */
  console.log('\n=== 8. 清理 ===');
  SP.stop();
  SB.closeVoicePanel();
  await new Promise(r => setTimeout(r, 200));
  check('朗读已停止', SP.speaking() === false);
  check('语音小窗口已关闭', panel.hidden === true);
  check('小圆点已取消高亮', !dot.classList.contains('on'));

  console.log('\n============================================================');
  console.log('第二十五轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('============================================================');
  server.close();
  process.exit(fail ? 1 : 0);
});