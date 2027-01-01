/* ============================================================
 * 第一百零七轮测试：MP3 官方引脚列表 + 移除「播放文件夹」积木
 *
 *   A. 初始化 MP3 的 TX 下拉精确 12 项、RX 仅「-」
 *   B. 选引脚后的 Python / 仿真生成
 *   C. 彻底移除 zk_mp3_folder（定义 / 工具箱 / 映射 / 生成器）
 *   D. 老工程底层兼容 / 构建登记 / 缓存版本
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
  console.log('第一百零七轮：MP3 引脚列表 + 移除播放文件夹积木');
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
  const B = dom.window.Blockly;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    devBlocks: src('js/device-blocks.js'), toolbox: src('js/toolbox.js'),
    app: src('js/app.js'), py: src('js/gen-python.js'), sim: src('js/gen-sim.js'),
    engine: src('js/sim-engine.js'), html: src('index.html'),
    repo: src('tools/build-repo.js'), check: src('tools/browser-check-r107.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;
  const EXPECT = [
    ['P16', '16'], ['P0', '0'], ['P1', '1'], ['P6(buzzer)', '6'],
    ['P7(RGB)', '7'], ['P8', '8'], ['P9', '9'], ['P13', '13'],
    ['P14', '14'], ['P15', '15'], ['P19(SCL)', '19'], ['P20(SDA)', '20']
  ];

  /* ============ A. 引脚下拉 ============ */
  section('A. 初始化 MP3 引脚下拉（官方 12 项）');
  /* 从定义源确认 TX/RX 绑定的下拉数组（运行时经 jsonInit 闭包注入，
     init.toString() 只显示通用 this.jsonInit(json)，故同时核对源码与真浏览器） */
  const dropdowns = (() => {
    const m = S.devBlocks.match(/name: 'TX', options: (\w+)/);
    const r = S.devBlocks.match(/name: 'RX', options: (\w+)/);
    return { txName: m && m[1], rxName: r && r[1] };
  })();
  const txOptions = (() => {
    const m = S.devBlocks.match(/var MP3_PINS = \[([\s\S]*?)\];/);
    return m ? (m[1].match(/\['([^']+)', '([^']+)'\]/g) || []).map(x => {
      const q = x.match(/\['([^']+)', '([^']+)'\]/); return [q[1], q[2]];
    }) : [];
  })();
  check('★ TX 下拉函数绑定 MP3_PINS，RX 绑定 MP3_RX_PINS',
    dropdowns.txName === 'MP3_PINS' && dropdowns.rxName === 'MP3_RX_PINS',
    JSON.stringify(dropdowns));
  check('★ TX 共 12 项，与官方截图逐项顺序一致',
    txOptions.length === EXPECT.length &&
    EXPECT.every((e, i) => txOptions[i] && txOptions[i][0] === e[0] && txOptions[i][1] === e[1]),
    JSON.stringify(txOptions));
  EXPECT.forEach(e => check('★ TX 含 ' + e[0] + '（值 ' + e[1] + '）',
    txOptions.some(x => x[0] === e[0] && x[1] === e[1])));
  check('★ RX 下拉仅「-」一项（官方不接 RX）',
    has(S.devBlocks, "var MP3_RX_PINS = [['-', '-']];") &&
    !has(S.devBlocks, 'MP3_RX_PINS = [[\'-\', \'-\']].concat'));
  check('★ 不再出现 0~20 全量引脚的旧下拉实现',
    !has(S.devBlocks, 'for (var i = 0; i <= 20; i++)'));

  /* ============ B. 生成代码 ============ */
  section('B. 选引脚后的 Python / 仿真生成');
  check('★ Python 按 TX 字段生成 Pin.PXX，不输出 RX',
    has(S.py, "'mp3_' + c + ' = MP3_(uart_num=' + c + ',tx=Pin.P' + o.tx + ')'") &&
    has(S.py, "if (o.rx !== '-') L.push('# 串口 ' + c + ' 的 RX 引脚：P' + o.rx);"));
  check('★ 仿真 init 记录 TX 引脚并同步卡片',
    has(S.engine, "dd.tx = String(tx || '16');") &&
    has(S.engine, "'，TX=P' + dd.tx + '，RX='"));
  check('★ 浏览器校验真实展开 TX 下拉并逐项比对 12 项',
    has(S.check, 'menu.length === EXPECT.length') &&
    ['P0', 'P1', 'P6(buzzer)', 'P7(RGB)', 'P8', 'P9', 'P13', 'P14', 'P15', 'P19(SCL)', 'P20(SDA)']
      .every(l => has(S.check, "'" + l + "'")));

  /* ============ C. 移除播放文件夹积木 ============ */
  section('C. 彻底移除「MP3 播放文件夹」积木');
  check('★ device-blocks.js 不再定义 zk_mp3_folder',
    !has(S.devBlocks, "def('zk_mp3_folder'") && !has(S.devBlocks, "'zk_mp3_folder'"));
  check('★ jsdom 运行时 Blockly.Blocks 已无 zk_mp3_folder', !(B && B.Blocks['zk_mp3_folder']));
  check('★ 工具箱分类与影子块表已移除该积木',
    !has(S.toolbox, 'zk_mp3_folder') && !has(S.toolbox, '播放文件夹'));
  check('★ app.js 设备映射已移除该积木', !has(S.app, 'zk_mp3_folder'));
  check('★ gen-python / gen-sim 已移除该积木的 forBlock 与 devMap',
    !has(S.py, "PY.forBlock['zk_mp3_folder']") && !has(S.py, 'zk_mp3_folder:') &&
    !has(S.sim, "F['zk_mp3_folder']"));
  try { Z.SimBoard.addDevice('mp3'); } catch (e) { }
  const tb = Z.buildToolboxXml ? Z.buildToolboxXml(Z.SimBoard.getDevices()) : '';
  check('★ jsdom 运行时生成的工具箱 XML 不含 zk_mp3_folder',
    tb.indexOf('zk_mp3_folder') < 0 && tb.indexOf('zk_mp3_init') >= 0 &&
    (tb.match(/<block type="zk_mp3_/g) || []).length === 9,
    (tb.match(/<block type="zk_mp3_\w+"/g) || []).join(','));
  check('★ MP3 分类剩余 5 块官方积木 + 4 块旧积木',
    ['zk_mp3_init', 'zk_mp3_set_volume', 'zk_mp3_play_song', 'zk_mp3_cmd', 'zk_mp3_play_mode',
      'zk_mp3_play', 'zk_mp3_stop', 'zk_mp3_volume', 'zk_mp3_playing']
      .every(t => has(S.toolbox, "'" + t + "'")));

  /* ============ D. 兼容与构建 ============ */
  section('D. 老工程兼容 / 构建登记 / 缓存版本');
  check('★ 底层 _mp3_folder / playFolder 保留以兼容旧工程加载',
    has(S.py, 'def _mp3_folder(f, n):') && has(S.engine, 'playFolder: function (f, n)'));
  check('★ 缓存版本升到 20270101a（34 处，旧版 20261224a 不再出现）',
    has(S.html, '?v=20270101a') && !has(S.html, '?v=20261224a') &&
    (S.html.match(/\?v=20270101a/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R107 校验与 2 张截图',
    has(S.repo, 'browser-check-r107.js') &&
    has(S.repo, 'shot-r107-tx-pins.png') && has(S.repo, 'shot-r107-mp3-toolbox.png'));
  check('★ 浏览器校验覆盖 RX 仅「-」与选引脚后生成代码',
    has(S.check, "rxMenu.length === 1 && rxMenu[0] === '-'") &&
    has(S.check, "['P6(buzzer)', '6']") && has(S.check, "['P20(SDA)', '20']") &&
    has(S.check, "'mp3_1 = MP3_(uart_num=1,tx=Pin.P' + val + ')'"));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
