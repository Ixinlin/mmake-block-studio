/* ============================================================
 * 第一百零六轮测试：素材库弹窗 UI + 官方 bluebit MP3 积木 / 扬声器仿真
 *
 *   A. 素材库关闭按钮固定在右上角
 *   B. 5 块官方 MP3 积木、工具箱分类、默认值、设备映射
 *   C. Python 生成（对照 MP3音乐播放积木参考.py）
 *   D. 仿真生成与 mp3Sim 真实发声链路（音量 / 控制 / 模式）
 *   E. music-lib 新增接口与 ensureCtx 改名（避免 resume 同名覆盖）
 *   F. 设备卡片 / 构建登记 / 缓存版本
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
  console.log('第一百零六轮：素材库弹窗 UI + MP3 积木与扬声器仿真');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain'
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2200));

  const Z = dom.window.ZKB;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    html: src('index.html'), css: src('css/style.css'),
    devBlocks: src('js/device-blocks.js'), toolbox: src('js/toolbox.js'),
    py: src('js/gen-python.js'), sim: src('js/gen-sim.js'),
    engine: src('js/sim-engine.js'), mus: src('js/music-lib.js'),
    board: src('js/sim-board.js'), app: src('js/app.js'),
    devices: src('js/devices.js'), repo: src('tools/build-repo.js'),
    check: src('tools/browser-check-r106.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;
  const TYPES = ['zk_mp3_init', 'zk_mp3_set_volume', 'zk_mp3_play_song',
    'zk_mp3_cmd', 'zk_mp3_play_mode'];

  /* ============ A. 素材库弹窗 UI ============ */
  section('A. 素材库关闭按钮固定在右上角');
  check('★ 关闭按钮改成专用 mat-close-btn，带 title / aria-label',
    has(S.html, 'class="mat-close-btn" id="mat-close" title="关闭素材库" aria-label="关闭素材库"'));
  check('★ #mat-lib 设 position:relative 作为定位参照',
    /#mat-lib\{[^}]*position:relative;/s.test(S.css));
  check('★ 关闭按钮绝对定位右上角（top:9px / right:12px / 30×30 圆形）',
    /\.mat-close-btn\{[^}]*position:absolute; top:9px; right:12px;[^}]*width:30px; height:30px;[^}]*border-radius:50%;/s.test(S.css));
  check('★ 悬停变红并旋转，键盘焦点有可见轮廓',
    has(S.css, '.mat-close-btn:hover{background:#e0483e;') &&
    has(S.css, 'transform:rotate(90deg);') && has(S.css, '.mat-close-btn:focus-visible'));
  check('★ 头部右侧留白 56px、标签允许换行',
    has(S.css, 'padding-right:56px;') && has(S.css, '.mat-tabs{display:flex; gap:4px; margin-left:12px; flex-wrap:wrap;}'));
  check('★ matlib.js 仍按 id 绑定关闭事件',
    has(src('js/matlib.js'), "var cl = $('mat-close');") &&
    has(src('js/matlib.js'), "cl.addEventListener('click', hide)"));

  /* ============ B. 积木与工具箱 ============ */
  section('B. 5 块官方 bluebit MP3 积木');
  TYPES.forEach(t => check('★ 积木定义 ' + t,
    has(S.devBlocks, "def('" + t + "', {") && has(S.devBlocks, "colour: C.music")));
  check('★ 登记 ZKB.DEVICE_BLOCKS_R106',
    has(S.devBlocks, 'ZKB.DEVICE_BLOCKS_R106 = [') &&
    TYPES.every(t => has(S.devBlocks, "'" + t + "'")));
  check('★ 初始化下拉含 TX / RX / 串口号，TX 默认 P16 置首位',
    has(S.devBlocks, "['P16', '16']") &&
    has(S.devBlocks, "name: 'TX', options: MP3_PINS") &&
    has(S.devBlocks, "name: 'RX', options: MP3_RX_PINS") &&
    has(S.devBlocks, "var MP3_COM = [['1', '1'], ['2', '2']]"));
  check('★ 播放控制下拉含 pause/play/stop/playNext/playPrev',
    ['pause', 'play', 'stop', 'playNext', 'playPrev'].every(c =>
      has(S.devBlocks, "['" + (c === 'pause' ? '暂停' : c === 'play' ? '继续' :
        c === 'stop' ? '停止' : c === 'playNext' ? '下一首' : '上一首') + "', '" + c + "']")));
  check('★ 播放模式下拉 0~3 与官方 set_play_mode 对应',
    has(S.devBlocks, "['单曲不循环播放模式(默认)', '0']") &&
    has(S.devBlocks, "['单曲循环播放模式', '1']") &&
    has(S.devBlocks, "['随机播放模式', '3']"));
  check('★ 工具箱 mp3 分类把 5 块新积木排在最前',
    TYPES.every(t => has(S.toolbox, "'" + t + "'")) &&
    S.toolbox.indexOf("mp3: { name: 'MP3 模块'") >= 0 &&
    S.toolbox.indexOf("'zk_mp3_init'") < S.toolbox.indexOf("'zk_mp3_play',"));
  check('★ 数值影子块默认音量 10 / 第 1 首',
    has(S.toolbox, "zk_mp3_set_volume: [['V', '10']]") &&
    has(S.toolbox, "zk_mp3_play_song: [['N', '1']]"));
  check('★ 初始化积木在工具箱里预置 TX=16 / RX=- / 串口 1',
    has(S.toolbox, "bf('zk_mp3_init', { TX: '16', RX: '-', COMNUM: '1' })"));
  check('★ 载入工程时 5 块积木都映射到 mp3 设备',
    TYPES.every(t => has(S.app, t + ": 'mp3'")));
  check('★ 拓展库设备描述更新为 bluebit MP3 + 扬声器仿真',
    has(S.devices, 'bluebit MP3 音乐播放（电脑扬声器仿真）'));
  check('★ jsdom 运行时 5 块积木已注册',
    TYPES.every(t => !!(dom.window.Blockly && dom.window.Blockly.Blocks[t])),
    TYPES.filter(t => !(dom.window.Blockly && dom.window.Blockly.Blocks[t])).join(','));

  /* ============ C. Python 生成 ============ */
  section('C. Python 生成对齐官方参考 .py');
  check('★ flags 增加 mp3Bluebit 且 5 块积木触发它',
    has(S.py, 'mp3Bluebit: false') && TYPES.every(t => has(S.py, t + ": 'mp3Bluebit'")));
  check('★ 头部 import bluebit 覆盖 MP3',
    has(S.py, "if (flags.ultra || flags.color || flags.mp3Bluebit) L.push('from bluebit import *');"));
  check('★ preamble 按初始化积木生成 MP3_(uart_num=…,tx=Pin.P…)',
    has(S.py, "'mp3_' + c + ' = MP3_(uart_num=' + c + ',tx=Pin.P' + o.tx + ')'") &&
    has(S.py, "if (!mp3Coms['1']) mp3Coms['1'] = { tx: '16', rx: '-' };"));
  check('★ forBlock 用 mp3_实例 + 官方方法名',
    has(S.py, "function mp3Var(b) { return 'mp3_' + (b && b.getFieldValue('COMNUM') || 1); }") &&
    has(S.py, ".volume(' + v(b, 'V', '10')") &&
    has(S.py, ".play_song(' + v(b, 'N', '1')") &&
    has(S.py, '.set_play_mode(') &&
    has(S.py, "['pause', 'play', 'stop', 'playNext', 'playPrev']"));

  /* ============ D. 仿真生成与真实发声 ============ */
  section('D. 仿真生成与电脑扬声器发声链路');
  const simCalls = ['init', 'setVolume', 'playSong', 'cmd', 'playMode'];
  check('★ gen-sim 为新积木生成 S.mp3.* 调用',
    simCalls.every(c => has(S.sim, "S.mp3." + c + "(")) &&
    has(S.sim, "function com(b) { return JSON.stringify(String(b.getFieldValue('COMNUM') || '1')); }"));
  check('★ 模块级 mp3Sim 同时挂到运行时 S 与对外 API',
    has(S.engine, 'var mp3Sim = {') &&
    has(S.engine, 'mp3: mp3Sim,') &&
    (S.engine.match(/mp3: mp3Sim,/g) || []).length === 2);
  check('★ _start 用 MusicLib.byIndex 取第 N 首并 play() 出声',
    has(S.engine, 'var tr = M && M.byIndex ? M.byIndex(n) : null;') &&
    has(S.engine, "M.play(tr.id, loop ? 'loop' : 'once')") &&
    has(S.engine, '电脑扬声器/音箱'));
  check('★ 官方 0~30 音量换算成扬声器 0~1',
    has(S.engine, 'M.setVolume(dd.volume / 30)') &&
    has(S.engine, 'Math.max(0, Math.min(30, Number(v) || 0))'));
  check('★ cmd 支持暂停 / 继续 / 停止 / 上/下一首',
    ["c === 'pause'", "c === 'play'", "c === 'stop'", "c === 'playNext' || c === 'playPrev'"]
      .every(t => has(S.engine, t)) && has(S.engine, 'M.resume()'));
  check('★ playMode 0~3 含随机选曲与循环立刻生效',
    has(S.engine, 'Math.max(0, Math.min(3, parseInt(m, 10) || 0))') &&
    has(S.engine, "if (dd.mode === 3)") && has(S.engine, 'dd.mode === 1 || dd.mode === 2'));
  check('★ 旧积木也接上真实发声（play/stop/volume，playFolder 仅留老工程兼容）',
    has(S.engine, 'var ok = M.play(name,') && has(S.engine, 'if (M && M.stop) M.stop();') &&
    has(S.engine, 'playFolder: function (f, n)'));
  check('★ 停止运行时复位 MP3 播放状态',
    has(S.engine, 'st.devices.mp3.playing = false;'));
  check('★ jsdom 运行时 ZKB.SimEngine.mp3 可用且能设音量',
    !!(Z.SimEngine && Z.SimEngine.mp3 && Z.SimEngine.mp3.setVolume) &&
    Z.SimEngine.mp3.setVolume(20) === 20 && Math.abs(Z.MusicLib.getVolume() - 20 / 30) < 0.01,
    Z.MusicLib && Z.MusicLib.getVolume && Z.MusicLib.getVolume());

  /* ============ E. music-lib 新接口 ============ */
  section('E. music-lib 音量 / 继续 / 按序号取曲目');
  check('★ 音频上下文函数改名 ensureCtx，避免与对外 resume() 同名覆盖',
    has(S.mus, 'function ensureCtx()') && has(S.mus, 'var c = ensureCtx();') &&
    !has(S.mus, 'var c = resume();') &&
    has(S.mus, '原名 resume()，与新增的对外「继续播放」'));
  check('★ 新增 setVolume / getVolume / resume / byIndex 并导出',
    ['function setVolume(v)', 'function getVolume()', 'function resume()', 'function byIndex(n)']
      .every(t => has(S.mus, t)) &&
    has(S.mus, 'play: play, stop: stop, pause: pause, resume: resume,') &&
    has(S.mus, 'setVolume: setVolume, getVolume: getVolume, byIndex: byIndex,'));
  check('★ 内置曲目增益与上传音频音量都跟随 state.volume',
    has(S.mus, 'gain.gain.value = 0.16 * state.volume;') && has(S.mus, 'a.volume = state.volume;') &&
    has(S.mus, 'state.gain.gain.value = 0.16 * state.volume;'));
  check('★ pause 记录 pausedId，resume 恢复或重播，stop 清掉',
    has(S.mus, 'state.pausedId = state.curId;') &&
    has(S.mus, "var mode = (state.mode === 'loop' || state.mode === 'bgLoop') ? 'loop' : 'once';") &&
    has(S.mus, "state.pausedId = '';\n    state.gain = null;"));
  check('★ jsdom 运行时 byIndex(1) 是内置第 1 首，setVolume 边界有效',
    Z.MusicLib.byIndex(1) && Z.MusicLib.byIndex(1).id === 'twinkle' &&
    Z.MusicLib.setVolume(99) === 1 && Z.MusicLib.setVolume(-1) === 0);

  /* ============ F. 设备卡片与构建登记 ============ */
  section('F. 仿真卡片 / 构建登记 / 缓存版本');
  check('★ MP3 默认状态含 song / mode / com / paused',
    has(S.board, "mp3: { playing: false, name: '', volume: 15, song: 0, mode: 0,") &&
    has(S.board, "com: '1', tx: '16', rx: '-', paused: false }"));
  check('★ 卡片显示曲目序号、播放模式，并说明电脑扬声器发声',
    has(S.board, 'v-mp3-song') && has(S.board, 'v-mp3-mode') &&
    has(S.board, '仿真用电脑扬声器 / 音箱发声'));
  check('★ painter 显示暂停态 / 循环模式，卡片按钮走引擎真实发声',
    has(S.board, "DV.paused ? '已暂停'") &&
    has(S.board, "['单曲不循环', '单曲循环', '全部循环', '随机播放'][DV.mode || 0]") &&
    has(S.board, 'E.playSong(1)') && has(S.board, "E.cmd('playNext')"));
  check('★ 滑杆同步调节扬声器音量', has(S.board, 'E.setVolume(parseFloat(mp3Sl.value) || 0)'));
  check('★ 缓存版本升到 20270101a（34 处，旧版 20261224a 不再出现）',
    has(S.html, '?v=20270101a') && !has(S.html, '?v=20261224a') &&
    (S.html.match(/\?v=20270101a/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R106 校验与 3 张截图',
    has(S.repo, 'browser-check-r106.js') &&
    ['shot-r106-matlib.png', 'shot-r106-blocks.png', 'shot-r106-mp3-card.png']
      .every(f => has(S.repo, f)));
  check('★ 浏览器校验覆盖关闭按钮位置、生成代码、Web Audio 发声与控制',
    ['mat-close-btn', 'createOscillator', 'MP3_(uart_num', 'S.mp3.playSong',
      'playNext', 'playMode(1)', 'shot-r106-matlib.png']
      .every(t => has(S.check, t)));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
