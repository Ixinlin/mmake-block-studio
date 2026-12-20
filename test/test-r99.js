/* ============================================================
 * 第九十九轮测试：掌控板 3.0 离线语音 AI / 全彩 TFT / 素材库彩图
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
  console.log('第九十九轮：3.0 离线语音 AI / 1.47" 全彩 TFT / 素材库彩色图片');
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

  const W = dom.window, Z = W.ZKB, doc = W.document, B = W.Blockly;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    defs: src('js/blocks-defs.js'), box: src('js/toolbox.js'), app: src('js/app.js'),
    board: src('js/sim-board.js'), py: src('js/gen-python.js'), sim: src('js/gen-sim.js'),
    engine: src('js/sim-engine.js'), proj: src('js/project.js'), b3: src('js/board3d.js'),
    css: src('css/style.css'), img: src('js/oled-image.js'), mat: src('js/matlib.js'),
    html: src('index.html')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 离线语音 AI 积木与主控感知工具箱 ============ */
  section('A. 离线语音 AI 积木与工具箱');
  const TYPES = ['zk_asr3_init', 'zk_asr3_add', 'zk_asr3_clear', 'zk_asr3_update',
    'zk_asr3_id', 'zk_tts3_init', 'zk_tts3_say'];
  check('★ 7 块离线语音积木都已注册', TYPES.every(t => !!B.Blocks[t]),
    TYPES.filter(t => !B.Blocks[t]).join(','));
  check('★ 积木颜色统一为离线语音 AI 洋红',
    S.defs.includes("offlineAI: '#e6199c'") && S.defs.includes('var AI3 = C.offlineAI'));
  check('★ 官方 mxml 输入名沿用 wakeup_word / timeout / pinyin / id / text',
    ['wakeup_word', 'timeout', 'pinyin', 'id', 'text'].every(k => has(S.defs, "name: '" + k + "'")));
  check('★ 工具箱影子块带出唤醒词 / 拼音 / 指令号 / 播放文本',
    ['zk_asr3_init', 'zk_asr3_add', 'zk_tts3_say', 'zk_tft_text_line'].every(t =>
      has(S.box, t + ': [[')));

  const x3 = Z.buildToolboxXml([], 'mpython3'), x2 = Z.buildToolboxXml([], 'mpython2');
  check('★ 3.0 工具箱出现「离线语音AI」分类且含全部 7 块',
    has(x3, 'name="离线语音AI"') && TYPES.every(t => has(x3, '"' + t + '"')));
  check('★ 2.0 工具箱不出现离线语音 AI', !has(x2, '离线语音AI') && !has(x2, 'zk_asr3_init'));
  const iBoard = x3.indexOf('name="掌控板"'), iAI = x3.indexOf('name="离线语音AI"');
  const iAdv = x3.indexOf('name="高级"');
  check('★ 离线语音 AI 紧跟掌控板分类下方', iBoard >= 0 && iAI > iBoard && iAI < iAdv);
  check('★ 分类调色板已登记新分类', '离线语音AI' in Z.CAT_PALETTE);
  check('★ app.js 重建工具箱时传当前主控',
    has(S.app, 'ZKB.buildToolboxXml(ZKB.SimBoard.getDevices(), ZKB.SimBoard.getMainBoard())'));
  check('★ 切换主控 / 启动时都会刷新工具箱',
    has(S.board, 'if (ZKB.rebuildToolbox) ZKB.rebuildToolbox();'));

  Z.SimBoard.setMainBoard('mpython3');
  await new Promise(r => setTimeout(r, 260));
  const labels = Array.from(doc.querySelectorAll('.blocklyTreeLabel')).map(e => e.textContent);
  check('★ 切到 3.0 后左侧积木区真的出现「离线语音AI」', labels.includes('离线语音AI'),
    labels.join('|'));
  check('★ 3.0 屏幕显示分类换为 1~5 行彩屏积木',
    has(x3, 'zk_tft_text_line') && has(x3, 'zk_tft_clear_line') &&
    !has(x3, 'zk_oled_text_line') && has(x2, 'zk_oled_text_line'));
  check('★ 彩屏积木有 5 行下拉与 8 色下拉',
    (B.Blocks['zk_tft_text_line'].init && S.defs.includes("['5', '5']") &&
      S.defs.includes("['紫', 'magenta']")));

  /* ============ B. 代码生成与仿真运行时 ============ */
  section('B. 官方 audio.sr / audio.tts 代码与仿真');
  check('★ Python 头部按官方 .py 注入 import audio / sr / tts / 音量',
    ['import audio', 'from audio import sr', 'from audio import tts', 'audio.set_volume(100)']
      .every(k => has(S.py, k)));
  check('★ flags 收集 7 块语音积木', TYPES.every(t => has(S.py, t + ': ')));
  const ws = new B.Workspace();
  function mk(type, inputs) {
    const b = ws.newBlock(type);
    Object.keys(inputs || {}).forEach(function (k) {
      const v = inputs[k], s = ws.newBlock(v[0]);
      s.setFieldValue(String(v[2]), v[1]);
      b.getInput(k).connection.connect(s.outputConnection);
    });
    return b;
  }
  const PY = B.Python, JS = B.JavaScript;
  const cInit = PY.forBlock['zk_asr3_init'](mk('zk_asr3_init', {
    wakeup_word: ['text', 'TEXT', '我在'], timeout: ['math_number', 'NUM', '6000']
  }), PY);
  check('★ 生成的 sr.init 与官方 .py 一致',
    /sr\.init\(wakeup_word='我在',timeout=6000\)/.test(cInit), cInit);
  const cAdd = PY.forBlock['zk_asr3_add'](mk('zk_asr3_add', {
    id: ['math_number', 'NUM', '1'], pinyin: ['text', 'TEXT', 'kai deng']
  }), PY);
  check('★ 生成的 sr.add 与官方 .py 一致', /sr\.add\(1,'kai deng'\)/.test(cAdd), cAdd);
  check('★ 其余 sr / tts API 逐一对齐官方',
    PY.forBlock['zk_asr3_clear']().includes('sr.clear()') &&
    PY.forBlock['zk_asr3_update']().includes('sr.update()') &&
    PY.forBlock['zk_asr3_id']()[0] === 'sr.get_latest_id()' &&
    PY.forBlock['zk_tts3_init']().includes('tts.model_init()') &&
    PY.forBlock['zk_tts3_say'](mk('zk_tts3_say', { text: ['text', 'TEXT', '你好'] }), PY)
      .includes("tts.generate('你好')"));

  const b5 = mk('zk_tft_text_line', { T: ['text', 'TEXT', '你好'] });
  b5.setFieldValue('5', 'LINE'); b5.setFieldValue('red', 'COLOR');
  const c5 = PY.forBlock['zk_tft_text_line'](b5, PY);
  check('★ 第 5 行按 320×172 全彩 TFT 排版（每行 34px）',
    has(c5, 'oled.rect(0, 136, 320, 34, 0)') && has(c5, '文字颜色 red'), c5);
  const j5 = JS.forBlock['zk_tft_text_line'](b5, JS);
  check('★ 仿真生成器输出 5 行彩色文字', has(j5, 'S.oled.line5color(') && has(j5, 'red'), j5);
  check('★ 清除第 5 行同步走 5 行制',
    (function () { const b = ws.newBlock('zk_tft_clear_line'); b.setFieldValue('5', 'LINE');
      return has(JS.forBlock['zk_tft_clear_line'](b, JS), 'clearLine5(5)'); })());
  check('★ 仿真运行时有 asr3 / tts3 与最新指令 ID',
    ['asr3: (function ()', 'tts3: {', 'latestId: function', 'trigger: function'].every(k => has(S.engine, k)));
  check('★ 5 行彩色 / 彩图绘制 API 已导出',
    ['line5color', 'clearLine5', 'colorImage'].every(k =>
      typeof Z.SimEngine.oled[k] === 'function'));

  /* ============ C. 官方 mxml 兼容 ============ */
  section('C. 官方工程导入 / 导出互逆');
  const alias = Z.Project.HUNAN_ALIAS, emap = Z.Project.EXPORT_MAP;
  const pairs = [
    ['esp32s3ASRInit', 'zk_asr3_init'], ['esp32s3ASRadd', 'zk_asr3_add'],
    ['esp32s3ASRclear', 'zk_asr3_clear'], ['esp32s3ASRaddupdate', 'zk_asr3_update'],
    ['esp32s3ASRgetid', 'zk_asr3_id'], ['esp32s3TTSInit', 'zk_tts3_init'],
    ['esp32s3TTSGenerate', 'zk_tts3_say']
  ];
  check('★ 7 个官方 esp32s3* 类型都能导入', pairs.every(p => alias[p[0]] === p[1]));
  check('★ 导出回官方 mPython 类型', pairs.every(p => emap[p[1]] && emap[p[1]].type === p[0]));

  /* ============ D. 1.47 英寸全彩 TFT 与 3D 屏幕比例 ============ */
  section('D. 3.0 彩屏规格与 3D 屏幕比例');
  const front = doc.getElementById('b3-front');
  const rect3 = front && front.querySelector('rect[x="104"][y="76"][width="212"][height="114"]');
  check('★ 3D 正面按 320×172 比例重绘 TFT 屏面',
    !!rect3 && Math.abs(212 / 114 - 320 / 172) < 0.01, 212 / 114);
  check('★ 屏幕丝印标注 1.47" TFT · 320x172',
    has(S.b3, '1.47" TFT · 320x172') && has(S.b3, '全彩 TFT 320x172'));
  check('★ 3D 场景 canvas 定位与屏面比例一致',
    has(S.css, '.b3-scene.model3 .b3-oled') &&
    has(S.css, 'left:24.76%; top:29.23%; width:50.48%; height:43.85%;'));
  check('★ 场景带 model3 标记', !!doc.querySelector('.b3-scene.model3'));
  check('★ 3.0 彩屏调色板仍在（黑白像素转彩色）', has(S.b3, 'function colorize3Screen'));

  /* ============ E. 素材库彩色图片 ============ */
  section('E. 3.0 素材库上传彩图 / 彩色内容');
  check('★ fileToBitmap 支持 opts.color 生成真彩 dataURL',
    has(S.img, 'if (opts.color)') && has(S.img, 'colorURL = cvColor.toDataURL'));
  check('★ 彩图随图片库持久化 + 缩略图接口',
    has(S.img, 'color: rec.color || null') && typeof Z.OledImage.thumbURL === 'function');
  check('★ matlib 在 3.0 下走彩色上传、2.0 保持像素化',
    has(S.mat, '{ color: colorful }') && has(S.mat, 'color: res.colorURL || null') &&
    has(S.mat, '3.0 全彩 TFT（320×172）保留彩色'));
  check('★ 主控切换会重刷素材库缩略图', typeof Z.MatLib.refreshImages === 'function');
  check('★ 素材库无旧缩略图函数残留（表情页也能打开）', !has(S.mat, 'bitsThumbURL('));
  check('★ show() 在 3.0 有彩图时走真彩直通',
    has(S.img, 'ZKB.SimEngine.oled.colorImage(rec.color)'));
  check('★ colorize3Screen 放过真彩图避免失真',
    has(S.b3, 'ZKB.state.colorImageMode'));
  const fakeRec = { bits: new Uint8Array(128 * 64), color: 'data:image/png;base64,r99' };
  check('★ 3.0 缩略图直接返回彩图', Z.OledImage.thumbURL(fakeRec) === fakeRec.color);
  check('★ 彩色文字有 8 色（含橙）与 5 行制',
    has(S.engine, "'orange': '#ff9a3c'") && has(S.engine, 'line5color: function'));

  /* ============ F. 版本与构建 ============ */
  section('F. 缓存版本');
  check('★ index.html 已换新缓存版本', has(S.html, '?v=20261220b') && !has(S.html, '?v=20261220a'));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
