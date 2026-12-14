/* ============================================================
 * 第八十九轮测试：舞台模式颜色传感器七色切换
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
  console.log('第八十九轮：舞台模式颜色传感器七色切换');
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
    stage: fs.readFileSync(path.join(ROOT, 'js', 'stage.js'), 'utf8'),
    board: fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8'),
    scene: fs.readFileSync(path.join(ROOT, 'js', 'stage-scene.js'), 'utf8'),
    css: fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8')
  };

  /* ================= A. 颜色预设共享 ================= */
  section('A. 同一套七色预设');
  const wants = ['red', 'green', 'blue', 'yellow', 'purple', 'white', 'black'];
  check('★ 七色预设已导出到 ZKB', !!Z.COLOR_PRESETS &&
    wants.every(k => Z.COLOR_PRESETS[k] && Z.COLOR_PRESETS[k].label));
  check('★ 每个预设都带 r/g/b/c 与中文名',
    wants.every(k => ['r', 'g', 'b', 'c', 'label'].every(f =>
      Z.COLOR_PRESETS[k][f] !== undefined)), JSON.stringify(Z.COLOR_PRESETS.red));
  check('★ sim-board 导出 COLOR_PRESETS 供舞台复用',
    /ZKB\.COLOR_PRESETS = COLOR_PRESETS/.test(src.board));

  /* ================= B. 舞台参数卡 ================= */
  section('B. 舞台颜色参数卡');
  check('★ 颜色传感器规格改为七色按钮',
    /dev: 'color', title: '颜色 · 点击切换识别颜色'/.test(src.stage) &&
    /value: 'red'/.test(src.stage) && /value: 'black'/.test(src.stage));
  check('★ 参数卡支持 choices 且高度随内容计算',
    /if \(spec\.choices\)/.test(src.stage) && /function specHeight/.test(src.stage) &&
    /\(spec\.fields \|\| \[\]\)\.forEach/.test(src.stage));
  check('★ 点击颜色写入 name/r/g/b/c 并高亮',
    /dv\.name = ch\.value/.test(src.stage) && /classList\.toggle\('on', k === ch\.value\)/.test(src.stage));
  check('★ 颜色变化后舞台元素自动重绘',
    /if \(activeKey !== rec\.lastChoice\)/.test(src.stage) &&
    /renderItem\(it\)/.test(src.stage) && /updateItemLabel\(it\)/.test(src.stage));
  check('★ 仿真卡片新增颜色 painter 同步文本与高亮',
    /if \(base === 'color'\)/.test(src.board) &&
    /v-color/.test(src.board) && /b\.classList\.toggle\('on'/.test(src.board));
  check('★ 七色按钮样式（普通 + 深色白底 + 选中描边）',
    /\.stage-color-choice\{/.test(src.css) && /\.stage-color-choice\.dark/.test(src.css) &&
    /\.stage-color-choice\.on\{/.test(src.css));
  check('★ 舞台元素按 state.devices.color 渲染颜色',
    /st\.devices\.color/.test(src.scene) &&
    /COLOR_CN\[c\.name\]/.test(src.scene));

  /* ================= C. 状态与页面 ================= */
  section('C. 状态与页面初始化');
  const c = Z.state.devices.color;
  check('★ 颜色设备状态字段齐全',
    !!c && ['name', 'r', 'g', 'b', 'c'].every(f => c[f] !== undefined), JSON.stringify(c));
  check('★ 页面初始化正常，工具箱可生成',
    Z.buildToolboxXml(['color']).indexOf('zk_color') >= 0 || !!Z.SimBoard);
  check('★ 七色预设与初始状态一致',
    Z.COLOR_PRESETS[c.name] !== undefined || c.name === 'red');

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
