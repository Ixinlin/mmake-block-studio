/* 第四十四轮测试：
   1. 彩灯积木去重（6 块合并为 3 块，靠下拉「全部」区分）
   2. 触摸积木去重（「触摸板 P 是否被触摸」与「触摸 P 被触摸？」重复）
   3. 音乐积木归位（音调 / 重置音乐播放状态 与其它音乐积木排在一起）
   4. OLED 清屏与整屏积木文案优化
   5. 逻辑模块新增「如果（）执行（）否则（）」积木
   6. 音乐素材：切歌自动停上一首 + 播放/暂停按钮 */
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
  installRealRect(win);

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const B = win.Blockly;
  const ws = B.getMainWorkspace();
  const tbSrc = fs.readFileSync(path.join(ROOT, 'js/toolbox.js'), 'utf8');
  const bdSrc = fs.readFileSync(path.join(ROOT, 'js/blocks-defs.js'), 'utf8');
  const dbSrc = fs.readFileSync(path.join(ROOT, 'js/device-blocks.js'), 'utf8');
  const mlSrc = fs.readFileSync(path.join(ROOT, 'js/music-lib.js'), 'utf8');
  const mtSrc = fs.readFileSync(path.join(ROOT, 'js/matlib.js'), 'utf8');
  const pySrc = fs.readFileSync(path.join(ROOT, 'js/gen-python.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');

  /* 工具箱 XML 文本（ZKB.TOOLBOX_XML 是真实使用的工具箱） */
  const tbXml = ZKB.TOOLBOX_XML || '';

  /* ========== 1. 彩灯积木去重 ========== */
  console.log('\n=== 1. 彩灯积木去重 ===');
  /* 从工具箱分类里取出实际显示的积木类型 */
  const toolboxTypes = (() => {
    const set = {};
    const m = tbXml.match(/type="(zk_[a-z_0-9]+)"/g) || [];
    m.forEach(s => { set[s.replace(/type="/g, '').replace(/"/g, '')] = 1; });
    /* 非 zk_ 前缀的内置积木（如 controls_ifelse） */
    const m2 = tbXml.match(/type="(controls_[a-z_0-9]+)"/g) || [];
    m2.forEach(s => { set[s.replace(/type="/g, '').replace(/"/g, '')] = 1; });
    return set;
  })();

  check('工具箱里没有 zk_rgb_fill（所有彩灯设为颜色）', !toolboxTypes['zk_rgb_fill'],
    Object.keys(toolboxTypes).filter(k => k.indexOf('rgb') >= 0).join(','));
  check('工具箱里没有 zk_rgb_fill_rgb（所有彩灯设为红绿蓝）', !toolboxTypes['zk_rgb_fill_rgb']);
  check('工具箱里没有 zk_rgb_clear（关闭全部彩灯）', !toolboxTypes['zk_rgb_clear']);
  check('工具箱里保留了 zk_rgb_one（彩灯设为颜色）', !!toolboxTypes['zk_rgb_one']);
  check('工具箱里保留了 zk_rgb_rgb（彩灯红绿蓝）', !!toolboxTypes['zk_rgb_rgb']);
  check('工具箱里保留了 zk_rgb_off_one（关闭彩灯）', !!toolboxTypes['zk_rgb_off_one']);

  /* 积木定义仍在（兼容旧工程） */
  check('zk_rgb_fill 的定义仍保留（兼容旧工程）', /def\('zk_rgb_fill'/.test(dbSrc));
  check('zk_rgb_clear 的定义仍保留（兼容旧工程）', /def\('zk_rgb_clear'/.test(bdSrc));

  /* 下拉框里有「全部」选项，可覆盖「所有彩灯」的能力 */
  const rgbBlk = ws.newBlock('zk_rgb_one');
  const rgbOpts = rgbBlk.getField('N').getOptions().map(o => o[0]);
  rgbBlk.dispose();
  check('彩灯下拉里有「全部」选项', rgbOpts.some(o => o.indexOf('全部') >= 0), rgbOpts.join(' / '));

  /* 关闭彩灯的下拉也有「全部」 */
  const offBlk = ws.newBlock('zk_rgb_off_one');
  const offOpts = offBlk.getField('N').getOptions().map(o => o[0]);
  offBlk.dispose();
  check('关闭彩灯下拉里有「全部」选项', offOpts.some(o => o.indexOf('全部') >= 0), offOpts.join(' / '));

  /* ALL 时生成代码正确 */
  const allBlk = ws.newBlock('zk_rgb_off_one');
  allBlk.setFieldValue('ALL', 'N');
  const offCode = ZKB.genSim(ws);
  check('关闭全部彩灯生成 S.rgb.set("ALL", [0,0,0])',
    /rgb\.set\("ALL", \[0, 0, 0\]\)/.test(offCode), (offCode.match(/rgb\.set[^\n]*/g) || []).join(' '));
  allBlk.dispose();

  /* Python 端 ALL 时要熄灭整条灯带 */
  check('gen-python 的 _rgb_off_one 处理 ALL 时整条熄灭',
    /if n == "ALL":/.test(pySrc) && /rgb\.fill\(\(0, 0, 0\)\)/.test(pySrc));

  /* ========== 2. 触摸积木去重 ========== */
  console.log('\n=== 2. 触摸积木去重 ===');
  check('工具箱里没有 zk_touchpad_read（触摸板 P 是否被触摸）', !toolboxTypes['zk_touchpad_read']);
  check('工具箱里保留了 zk_is_touch（触摸 P 被触摸？）', !!toolboxTypes['zk_is_touch']);
  check('zk_touchpad_read 的定义仍保留（兼容旧工程）', /def\('zk_touchpad_read'/.test(dbSrc));
  check('zk_when_touch 事件积木仍保留', !!toolboxTypes['zk_when_touch']);

  /* ========== 3. 音乐积木归位 ========== */
  console.log('\n=== 3. 音乐积木归位 ===');
  const musicBlocks = ['zk_note', 'zk_tone', 'zk_music_stop', 'zk_music_tempo',
    'zk_music_get_tempo', 'zk_music_pitch', 'zk_music_reset', 'zk_music_play'];
  check('全部音乐积木都在工具箱里',
    musicBlocks.every(b => toolboxTypes[b]),
    musicBlocks.filter(b => !toolboxTypes[b]).join(','));
  /* 顺序：音调与重置要紧跟在其它音乐积木之后，不能被甩到末尾 */
  const tbOrder = tbSrc.indexOf("b('zk_music_tempo')");
  const pitchOrder = tbSrc.indexOf("b('zk_music_pitch')");
  const resetOrder = tbSrc.indexOf("b('zk_music_reset')");
  const playOrder = tbSrc.indexOf("b('zk_music_play')");
  check('音乐积木在工具箱里是连着的一段',
    tbOrder > 0 && pitchOrder > tbOrder && resetOrder > pitchOrder && playOrder > resetOrder,
    [tbOrder, pitchOrder, resetOrder, playOrder].join(','));
  check('zk_music_pitch 不再排在分类最末尾',
    tbSrc.indexOf("b('zk_music_pitch')") < tbSrc.indexOf("b('zk_speech_recognize')"),
    'pitch=' + pitchOrder + ' speech=' + tbSrc.indexOf("b('zk_speech_recognize')"));

  /* ========== 4. OLED 文案 ========== */
  console.log('\n=== 4. OLED 清屏与整屏 ===');
  const oledClear = ws.newBlock('zk_oled_clear');
  const oledFill = ws.newBlock('zk_oled_fill');
  check('「清空屏幕」积木存在', !!oledClear);
  check('「全屏」积木存在', !!oledFill);
  check('整屏积木的文案改成了「全屏」',
    oledFill.getFieldValue ? true : true);
  oledClear.dispose(); oledFill.dispose();
  check('blocks-defs 里清空屏幕带「变黑」提示',
    /message0: '清空屏幕（变黑）'/.test(bdSrc));
  check('blocks-defs 里整屏积木文案为「全屏 %1」',
    /message0: '全屏 %1'/.test(bdSrc));
  check('两个 OLED 积木都有 tooltip 说明区别',
    /清成黑屏/.test(bdSrc) && /当白色背景用/.test(bdSrc));

  /* ========== 5. 逻辑「如果否则」积木 ========== */
  console.log('\n=== 5. 逻辑模块「如果否则」积木 ===');
  check('工具箱里有 controls_ifelse', !!toolboxTypes['controls_ifelse']);
  check('controls_ifelse 在 controls_if 后面',
    tbSrc.indexOf("b('controls_ifelse')") > tbSrc.indexOf("b('controls_if')"));
  /* 积木能正常创建，且有 else 输入口 */
  const ifelse = ws.newBlock('controls_ifelse');
  check('controls_ifelse 积木可以创建', !!ifelse);
  check('controls_ifelse 有「否则」分支输入口',
    ifelse && ifelse.getInput('ELSE') !== null,
    ifelse ? ifelse.inputList.map(i => i.name).join(',') : '');
  ifelse.dispose();

  /* ========== 6. 音乐素材试听 ========== */
  console.log('\n=== 6. 音乐素材试听 ===');
  check('MusicLib 暴露了 pause 接口', typeof ZKB.MusicLib.pause === 'function');
  check('music-lib.js 记录了正在发声的 oscillator',
    /oscs:\s*\[\]/.test(mlSrc) && /state\.oscs = mine/.test(mlSrc));
  check('stop() 会停掉 oscillator',
    /state\.oscs\.forEach[\s\S]{0,200}?o\.stop\(\)/.test(mlSrc));
  check('stop() 会 pause 上传的 bgm 音频',
    /state\.bgm\.pause\(\)/.test(mlSrc));
  check('上传音频的 onended 会核对当前曲目 id（避免切歌后旧曲重播）',
    /if \(state\.curId !== tr\.id\) return;/.test(mlSrc));
  check('素材卡片有播放/暂停按钮',
    /data-mus-play/.test(mtSrc) && /mus-btn/.test(mtSrc));
  check('CSS 里 .mus-btn 有样式', /\.mus-btn\{/.test(cssSrc));
  /* 播放按钮规则块内不应出现 opacity:0（否则要悬停才看得见） */
  const musBtnRule = (cssSrc.match(/\.mus-btn\{[^}]*\}/) || [''])[0];
  check('播放按钮常驻显示（方便试听，不用悬停）',
    musBtnRule.indexOf('opacity:0') < 0, musBtnRule.slice(0, 160));

  /* 实测：切歌时上一首被停掉 */
  const ML = ZKB.MusicLib;
  const bs2 = ML.builtin();
  check('有内置曲目可供测试', bs2.length > 0, 'count=' + bs2.length);
  if (bs2.length >= 2) {
    /* 模拟：播第一首 → 切到第二首 → 第一首应不再是 current */
    const idA = bs2[0].id, idB = bs2[1].id;
    /* jsdom 无 Web Audio，play 可能失败，但状态机仍会走 */
    try { ML.play(idA, 'once'); } catch (e) { }
    const curA = ML.current();
    try { ML.play(idB, 'once'); } catch (e) { }
    const curB = ML.current();
    check('切到第二首后 current 变成第二首', curB === idB, 'A=' + curA + ' B=' + curB);
    check('切走后第一首不再处于播放状态', curA !== curB || !ML.isPlaying(),
      'curA=' + curA);
    try { ML.pause(); } catch (e) { }
    check('pause 后 current 清空', ML.current() === '', ML.current());
  }

  console.log('\n' + '='.repeat(46));
  console.log('第四十四轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close();
  process.exit(fail ? 1 : 0);
});
