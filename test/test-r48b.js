/* ============================================================
 * 第四十八轮测试
 *   1. 屏幕底色积木合一（清空 / 全亮 / 黑底 / 白底）
 *   2. 上传分块语法（配合 test-r48.js 的真实 Python 校验）
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : '')); }
}

const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
  rs.end(fs.readFileSync(fp));
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable',
    pretendToBeVisual: true, virtualConsole: vc
  }).catch(() => new JSDOM(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), {
    runScripts: 'dangerously', resources: 'usable',
    pretendToBeVisual: true, virtualConsole: vc,
    url: 'http://127.0.0.1:' + port + '/index.html'
  }));
  const win = dom.window;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  const noop = () => {};
  win.HTMLCanvasElement.prototype.getContext = () => ({
    canvas: {}, measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    setTransform: noop, save: noop, restore: noop, scale: noop, translate: noop,
    rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop,
    arc: noop, arcTo: noop, ellipse: noop, fill: noop, stroke: noop,
    fillRect: noop, clearRect: noop, fillText: noop, strokeText: noop,
    setLineDash: noop, drawImage: noop,
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: noop
  });
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;
  await new Promise(r => setTimeout(r, 2500));

  console.log('\n=== 0. 环境 ===');
  check('页面加载成功', !!win.ZKB);
  const B = win.Blockly, ZKB = win.ZKB;

  console.log('\n=== 1. 屏幕底色积木合一 ===');
  const tbXml = ZKB.buildToolboxXml([]);
  check('工具箱里有 zk_oled_screen', tbXml.indexOf('type="zk_oled_screen"') >= 0);
  check('工具箱里不再有 zk_oled_clear', tbXml.indexOf('type="zk_oled_clear"') < 0);
  check('工具箱里不再有 zk_oled_fill', tbXml.indexOf('type="zk_oled_fill"') < 0);

  /* 积木定义仍在（兼容老工程与官方 mxml） */
  check('zk_oled_clear 的定义仍保留', !!B.Blocks['zk_oled_clear']);
  check('zk_oled_fill 的定义仍保留', !!B.Blocks['zk_oled_fill']);

  const ws = B.getMainWorkspace();
  const domTb = B.utils.xml.textToDom(tbXml);
  const findBlk = (t) => Array.from(domTb.getElementsByTagName('block'))
    .find(x => x.getAttribute('type') === t);

  ws.clear();
  const scr = findBlk('zk_oled_screen');
  check('工具箱 XML 里有 zk_oled_screen 块', !!scr);
  const blk = scr ? B.Xml.domToBlock(scr, ws) : null;
  check('zk_oled_screen 能反序列化', !!blk);
  check('有一个下拉字段 V', blk && !!blk.getField('V'));

  /* 四个选项 */
  const opts = blk && blk.getField('V') ? blk.getField('V').getOptions() : [];
  const optTexts = opts.map(o => o[0]);
  check('下拉有「清空」', optTexts.indexOf('清空') >= 0, optTexts.join('/'));
  check('下拉有「全亮」', optTexts.indexOf('全亮') >= 0, optTexts.join('/'));
  check('下拉有「黑底」', optTexts.indexOf('黑底') >= 0, optTexts.join('/'));
  check('下拉有「白底」', optTexts.indexOf('白底') >= 0, optTexts.join('/'));

  /* 代码生成：四个选项各自的 py */
  function genPy() {
    /* blk 已经在工作区里，直接生成 */
    let py = '';
    try { py = ZKB.genPython(ws); } catch (e) { py = 'ERR ' + e.message; }
    return py.replace(/\s+/g, ' ').trim();
  }
  const cases = [
    ['clear', '清空', 'oled.fill(0)'],
    ['all', '全亮', 'oled.fill(1)'],
    ['black', '黑底', 'oled.fill(0)'],
    ['white', '白底', 'oled.fill(1)']
  ];
  cases.forEach(([val, label, expect]) => {
    blk.getField('V').setValue(val);
    const py = genPy();
    check('「' + label + '」生成 ' + expect, py.indexOf(expect) >= 0, py.slice(0, 200));
  });

  /* 四个选项的值必须互不相同，否则导出时无法还原学生选的是哪项 */
  const vals = opts.map(o => o[1]);
  check('四个选项的值互不相同', new Set(vals).size === vals.length, vals.join('/'));

  /* 仿真生成 */
  function genSim() {
    let s = '';
    try { s = ZKB.genSim(ws); } catch (e) { s = 'ERR ' + e.message; }
    return s.replace(/\s+/g, ' ').trim();
  }
  blk.getField('V').setValue('clear');
  check('仿真生成无异常', genSim().indexOf('ERR') !== 0, genSim().slice(0, 120));
  check('「清空」仿真是 S.oled.fill(0)', /S\.oled\.fill\(0\)/.test(genSim()), genSim().slice(0, 120));

  blk.getField('V').setValue('white');
  check('「白底」仿真是 S.oled.fill(1)', /S\.oled\.fill\(1\)/.test(genSim()), genSim().slice(0, 120));

  blk.getField('V').setValue('all');
  check('「全亮」仿真是 S.oled.fill(1)', /S\.oled\.fill\(1\)/.test(genSim()), genSim().slice(0, 120));

  console.log('\n=== 2. 官方 mxml 兼容性 ===');
  /* 官方 hunan_mpython_display_fill / _Clear 仍映射到旧积木 */
  const projSrc = fs.readFileSync(path.join(ROOT, 'js/project.js'), 'utf8');
  check('hunan_mpython_display_fill 仍映射到 zk_oled_fill',
    /'hunan_mpython_display_fill':\s*'zk_oled_fill'/.test(projSrc));
  check('hunan_mpython_display_Clear 仍映射到 zk_oled_clear',
    /'hunan_mpython_display_Clear':\s*'zk_oled_clear'/.test(projSrc));

  console.log('\n=== 3. 上传分块（源码静态检查）===');
  const slSrc = fs.readFileSync(path.join(ROOT, 'js/serial-link.js'), 'utf8');
  check('有 splitBytes 按字节切分', /function splitBytes\(bytes, chunkSize\)/.test(slSrc));
  check('上传用逐块独立转义', /toPyBytesContent\(chunks\[i\]\)/.test(slSrc));
  check('没有「先整体转义再切」', !/toPyBytesLiteral/.test(slSrc));
  check('分块 256 字节', /var CHUNK = 256/.test(slSrc));

  console.log('\n==============================================');
  console.log('  第四十八轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('==============================================');

  server.close(); win.close();
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('测试异常：', e);
  server.close();
  process.exit(1);
});
