/* ============================================================
 * browser-check-r106.js —— 真浏览器验证第一百零六轮
 *
 *   node tools/browser-check-r106.js [网址]
 *
 *   需求：
 *     1. 素材库弹窗 UI 完善，关闭按钮放右上角
 *     2. 拓展库补齐官方 bluebit MP3 积木（5 块）
 *     3. MP3 虚拟仿真能用电脑扬声器 / 音箱真实播放声音
 *
 *   校验：关闭按钮几何位置 / 5 块积木定义与工具箱 /
 *         Python+仿真生成代码 / Web Audio 真实发声 /
 *         音量·暂停·继续·上一首·下一首·播放模式 / 设备卡片 / 停止静音
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const DOCS = path.join(ROOT, 'docs');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 360) : '')); }
}

(async () => {
  /* 允许无用户手势时启动 WebAudio，便于无头环境验证「真的发声」 */
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  /* 统计振荡器创建次数：内置曲目走 Web Audio → 电脑扬声器 */
  await ctx.addInitScript(() => {
    window.__oscCount = 0;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const orig = AC.prototype.createOscillator;
      AC.prototype.createOscillator = function () { window.__oscCount++; return orig.call(this); };
    } catch (e) { }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.ZKB.MusicLib &&
    window.Blockly && window.Blockly.getMainWorkspace, null, { timeout: 60000 });
  await page.waitForTimeout(1400);

  /* ================= 1. 素材库关闭按钮 ================= */
  console.log('\n【1. 素材库弹窗 UI：关闭按钮在右上角】');
  await page.click('#btn-mat-lib');
  await page.waitForTimeout(280);
  const ui = await page.evaluate(() => {
    const d = document.getElementById('mat-lib'), b = document.getElementById('mat-close');
    const r = d.getBoundingClientRect(), q = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    return {
      dlg: [r.x, r.y, r.width, r.height], btn: [q.x, q.y, q.width, q.height],
      right: Math.round(r.right - q.right), top: Math.round(q.top - r.top),
      pos: cs.position, radius: cs.borderRadius, cls: b.className,
      title: b.getAttribute('title'), aria: b.getAttribute('aria-label'),
      headPadRight: getComputedStyle(document.querySelector('.mat-head')).paddingRight,
      tabsWrap: getComputedStyle(document.querySelector('.mat-tabs')).flexWrap
    };
  });
  check('★ 关闭按钮绝对定位在弹窗右上角（右间距 12 / 上间距 9）',
    ui.pos === 'absolute' && ui.right >= 8 && ui.right <= 16 &&
    ui.top >= 4 && ui.top <= 18, JSON.stringify(ui));
  check('★ 使用专门的 .mat-close-btn 样式（圆形、不再是 mini-btn 深色按钮）',
    ui.cls.indexOf('mat-close-btn') >= 0 && ui.cls.indexOf('mini-btn') < 0 &&
    parseFloat(ui.radius) >= 15, ui.cls + ' / ' + ui.radius);
  check('★ 关闭按钮有无障碍标签；头部留白、标签可换行',
    /关闭/.test(ui.aria || '') && /关闭/.test(ui.title || '') &&
    parseFloat(ui.headPadRight) >= 50 && ui.tabsWrap === 'wrap',
    JSON.stringify({ aria: ui.aria, title: ui.title, pad: ui.headPadRight, wrap: ui.tabsWrap }));
  await page.locator('#mat-lib').screenshot({ path: path.join(DOCS, 'shot-r106-matlib.png') });
  await page.click('#mat-close');
  await page.waitForTimeout(150);
  check('★ 点右上角按钮能关闭弹窗',
    await page.evaluate(() => document.getElementById('mat-lib-mask').classList.contains('hidden')));

  /* ================= 2. 5 块官方 MP3 积木 ================= */
  console.log('\n【2. 拓展库 MP3 积木与工具箱】');
  const TYPES = ['zk_mp3_init', 'zk_mp3_set_volume', 'zk_mp3_play_song', 'zk_mp3_cmd', 'zk_mp3_play_mode'];
  await page.evaluate(() => ZKB.SimBoard.addDevice('mp3'));
  await page.waitForTimeout(400);
  const blocks = await page.evaluate(ts => {
    const out = { defs: {}, toolbox: ZKB.buildToolboxXml(ZKB.SimBoard.getDevices ? ZKB.SimBoard.getDevices() : null) };
    ts.forEach(t => {
      const d = Blockly.Blocks[t];
      out.defs[t] = d ? d.init.toString().slice(0, 800) : '';
    });
    return out;
  }, TYPES);
  check('★ 5 块官方 MP3 积木都已定义',
    TYPES.every(t => !!blocks.defs[t]), TYPES.filter(t => !blocks.defs[t]).join(','));
  check('★ 工具箱 MP3 分类里 5 块积木全部出现（顺序：初始化在最前）',
    TYPES.every(t => blocks.toolbox.indexOf('<block type="' + t + '"/>') >= 0 ||
      blocks.toolbox.indexOf('<block type="' + t + '">') >= 0) &&
    blocks.toolbox.indexOf('zk_mp3_init') < blocks.toolbox.indexOf('zk_mp3_play_song'),
    blocks.toolbox.slice(-500));
  check('★ 初始化积木默认 TX=P16、RX=-、串口 1',
    /<block type="zk_mp3_init"><field name="TX">16<\/field><field name="RX">-<\/field><field name="COMNUM">1<\/field>/.test(blocks.toolbox),
    (blocks.toolbox.match(/<block type="zk_mp3_init">.{0,180}/) || [''])[0]);
  check('★ 音量 / 曲目输入带影子块默认值 10 / 1',
    /<block type="zk_mp3_set_volume"><value name="V"><shadow type="math_number"><field name="NUM">10<\/field>/.test(blocks.toolbox) &&
    /<block type="zk_mp3_play_song"><value name="N"><shadow type="math_number"><field name="NUM">1<\/field>/.test(blocks.toolbox));

  /* ================= 3. 生成代码 ================= */
  console.log('\n【3. Python / 仿真代码生成】');
  const gen = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace(); ws.clear();
    const mk = (t, y) => {
      const b = ws.newBlock(t); b.initSvg(); b.render(); b.moveBy(40, y); return b;
    };
    const num = (b, inp, v) => {
      const s = ws.newBlock('math_number'); s.setFieldValue(String(v), 'NUM');
      s.initSvg(); s.render(); b.getInput(inp).connection.connect(s.outputConnection);
    };
    const a = mk('zk_mp3_init', 20), v = mk('zk_mp3_set_volume', 100), p = mk('zk_mp3_play_song', 180);
    const c = mk('zk_mp3_cmd', 260), m = mk('zk_mp3_play_mode', 340);
    num(v, 'V', 10); num(p, 'N', 1);
    a.setFieldValue('16', 'TX'); a.setFieldValue('-', 'RX'); a.setFieldValue('1', 'COMNUM');
    c.setFieldValue('pause', 'CMD'); m.setFieldValue('0', 'MODE');
    return { py: ZKB.genPython(ws), sim: ZKB.genSim(ws) };
  });
  const pyLines = gen.py.split('\n').map(s => s.trim());
  ['from bluebit import *', 'mp3_1 = MP3_(uart_num=1,tx=Pin.P16)',
    'mp3_1.volume(10)', 'mp3_1.play_song(1)', 'mp3_1.pause()', 'mp3_1.set_play_mode(0)']
    .forEach(l => check('★ Python 含 ' + l, pyLines.indexOf(l) >= 0, pyLines.filter(x => /mp3/.test(x)).join(' | ')));
  ['S.mp3.init("1", "16", "-")', 'S.mp3.setVolume(10, "1")', 'S.mp3.playSong(1, "1")',
    'S.mp3.cmd("pause", "1")', 'S.mp3.playMode(0, "1")']
    .forEach(l => check('★ 仿真代码含 ' + l, gen.sim.indexOf(l) >= 0, gen.sim.replace(/\n/g, ' | ')));
  /* 5 块积木成品截图（等 toast 消失） */
  await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); });
  await page.waitForTimeout(120);
  await page.locator('#blockly-workspace').screenshot({ path: path.join(DOCS, 'shot-r106-blocks.png') }).catch(() => { });

  /* ================= 4. 真实运行：电脑扬声器发声 ================= */
  console.log('\n【4. 虚拟仿真用电脑扬声器真实发声】');
  const probe = () => page.evaluate(() => ({
    cur: ZKB.MusicLib.current(), audioPlaying: ZKB.MusicLib.isPlaying(),
    speakerVol: ZKB.MusicLib.getVolume(), osc: window.__oscCount,
    dd: JSON.parse(JSON.stringify(ZKB.state.devices.mp3)),
    running: ZKB.SimEngine.isRunning(),
    card: {
      st: (document.getElementById('v-mp3-st') || {}).textContent,
      nm: (document.getElementById('v-mp3-name') || {}).textContent,
      song: (document.getElementById('v-mp3-song') || {}).textContent,
      mode: (document.getElementById('v-mp3-mode') || {}).textContent
    }
  }));
  const before = await probe();
  /* 第 3 节为了核对生成的 Python 放了「暂停 / 播放模式」积木，
     这里先移除它们，单独验证「初始化 + 音量 + 播放第 1 首」的出声效果。 */
  await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    ['zk_mp3_cmd', 'zk_mp3_play_mode'].forEach(t => {
      (ws.getBlocksByType(t) || []).forEach(b => b.dispose());
    });
    ZKB.SimEngine.run(ws);
  });
  await page.waitForTimeout(500);
  const on = await probe();
  check('★ 运行后音乐库真的在播（Web Audio 振荡器已创建，声音走电脑扬声器）',
    on.audioPlaying && on.cur === 'twinkle' && on.osc > before.osc,
    JSON.stringify({ osc0: before.osc, osc1: on.osc, cur: on.cur, playing: on.audioPlaying }));
  check('★ 音量 10/30 已换算成扬声器 1/3，播放状态写回设备',
    Math.abs(on.speakerVol - 1 / 3) < 0.01 && on.dd.playing === true &&
    on.dd.volume === 10 && on.dd.song === 1 && on.dd.tx === '16', JSON.stringify(on.dd));
  check('★ 设备卡片显示「播放中 / 曲目名 / 第1首 / 单曲不循环」',
    on.card.st === '播放中' && on.card.nm === '一闪一闪亮晶晶' &&
    on.card.song === '第1首' && on.card.mode === '单曲不循环', JSON.stringify(on.card));
  await page.locator('.mode-tab[data-mode="sim"]').click().catch(() => { });
  await page.waitForTimeout(250);
  await page.locator('#card-mp3').screenshot({ path: path.join(DOCS, 'shot-r106-mp3-card.png') }).catch(() => { });

  /* ================= 5. 音量与控制 ================= */
  console.log('\n【5. 音量 / 暂停 / 继续 / 上一首 / 下一首 / 播放模式】');
  const E = async (expr) => { await page.evaluate(s => eval(s), 'ZKB.SimEngine.mp3.' + expr); await page.waitForTimeout(180); return probe(); };
  let r = await E('setVolume(30)');
  check('★ 音量 30 → 扬声器 100%', Math.abs(r.speakerVol - 1) < 0.01 && r.dd.volume === 30, r.speakerVol);
  r = await E('cmd("pause")');
  check('★ 暂停：静音 + 卡片「已暂停」', !r.audioPlaying && r.dd.paused === true && r.card.st === '已暂停', JSON.stringify(r.dd));
  r = await E('cmd("play")');
  check('★ 继续：恢复发声', r.audioPlaying && r.dd.playing === true && !r.dd.paused, JSON.stringify(r.dd));
  r = await E('cmd("playNext")');
  check('★ 下一首：切到第 2 首《小星星》', r.cur === 'star' && r.dd.song === 2 && r.card.song === '第2首', JSON.stringify(r.dd));
  r = await E('cmd("playPrev")');
  check('★ 上一首：回到第 1 首', r.cur === 'twinkle' && r.dd.song === 1, JSON.stringify(r.dd));
  r = await E('playMode(1)');
  check('★ 单曲循环模式写回状态与卡片', r.dd.mode === 1 && r.card.mode === '单曲循环', JSON.stringify(r.dd));
  const loopCheck = await page.evaluate(() => {
    /* loop 模式重播后 MusicLib 的 mode 应为 loop */
    const m = ZKB.MusicLib;
    return { cur: m.current(), playing: m.isPlaying() };
  });
  check('★ 循环模式下曲目保持播放', loopCheck.playing && loopCheck.cur === 'twinkle', JSON.stringify(loopCheck));
  r = await E('cmd("stop")');
  check('★ 停止命令静音且卡片回到「停止」', !r.audioPlaying && r.dd.playing === false && r.card.st === '停止');

  /* ================= 6. 老积木与停止运行 ================= */
  console.log('\n【6. 旧积木兼容 / 停止运行静音 / 无 JS 错误】');
  const old = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace(); ws.clear();
    const b = ws.newBlock('zk_mp3_play'); b.setFieldValue('ode', 'NAME'); b.initSvg(); b.render();
    const sim = ZKB.genSim(ws); ZKB.SimEngine.run(ws);
    return { sim };
  });
  await page.waitForTimeout(400);
  const o = await probe();
  check('★ 旧「MP3 播放」积木也能真实出声', old.sim.indexOf('S.mp3.play(') >= 0 &&
    o.audioPlaying && o.cur === 'ode' && o.dd.name === '欢乐颂', JSON.stringify(o.dd));
  await page.evaluate(() => ZKB.SimEngine.stop());
  await page.waitForTimeout(200);
  const s = await probe();
  check('★ 停止运行后静音，MP3 卡片回到停止',
    !s.audioPlaying && !s.running && s.dd.playing === false, JSON.stringify(s.dd));
  check('★ 全程无 JS 运行错误', errors.length === 0, errors.join(' | '));

  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
