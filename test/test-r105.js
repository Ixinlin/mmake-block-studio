/* ============================================================
 * 第一百零五轮测试：空闲态（未运行 / 已停止）掌控板 3.0 板载灯默认关闭
 *
 * 现象：主控切到 3.0、没运行任何程序，三颗 RGB 灯珠却红色亮起。
 * 根因：state.rgb 初值就是三颗红色灯珠，renderBoard() 在切换主控时
 *       调 refreshRGB() 把它刷到新板上，空闲态从没有人复位过。
 * 校验：初始状态 / 空闲复位接口 / 停止与主控切换调用点 /
 *       灯珠视觉（含白炽灯芯与光晕半径）/ 历史断言 / 构建登记。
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
  console.log('第一百零五轮：掌控板 3.0 空闲态板载灯默认关闭');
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
  /* 开源仓库把 test-r*.js 收进 test/ 目录，本地开发目录放在根：
     历史断言文件两种布局下都要能读到。 */
  const testSrc = f => fs.existsSync(path.join(ROOT, f))
    ? src(f) : fs.readFileSync(path.join(ROOT, 'test', f), 'utf8');
  const S = {
    board: src('js/sim-board.js'), engine: src('js/sim-engine.js'),
    b3: src('js/board3d.js'), scene: src('js/stage-scene.js'),
    html: src('index.html'), repo: src('tools/build-repo.js'),
    check: src('tools/browser-check-r105.js'),
    r9: testSrc('test-r9.js'), r17: testSrc('test-r17.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;
  const allZero = dots => dots && dots.length === 3 && dots.every(c => c.every(v => v === 0));

  /* ============ A. 初始状态与空闲复位接口 ============ */
  section('A. state.rgb 初始状态与 resetIdleRGB');
  check('★ 初始三颗灯珠全为 0（不再默认红色），亮度仍是 80% 默认值',
    has(S.board, 'rgb: { brightness: 0.8, dots: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] },'));
  check('★ sim-board 不再出现「三颗红色灯珠」的默认初值',
    !has(S.board, 'dots: [[255, 0, 0], [255, 0, 0], [255, 0, 0]]'));
  check('★ 新增 resetIdleRGB：清灯珠颜色、亮度回 0.8、刷新板面',
    has(S.board, 'function resetIdleRGB()') &&
    has(S.board, 'state.rgb.brightness = 0.8;') &&
    has(S.board, 'ZKB.SimBoard.refreshRGB()'));
  check('★ resetIdleRGB 已挂到 ZKB.SimBoard 对外接口',
    has(S.board, 'resetIdleRGB: resetIdleRGB,'));
  check('★ 说明注释写明「空闲态 / 主控切换 / 停止运行」语义',
    has(S.board, '空闲态复位板载 RGB 灯') && has(S.board, '第一百零五轮'));
  check('★ jsdom 运行时初始状态确实是全灭 + 80% 亮度',
    allZero(Z.state.rgb.dots) && Z.state.rgb.brightness === 0.8,
    JSON.stringify(Z.state.rgb));
  check('★ jsdom 运行时 ZKB.rgbLitLevel() 为 0',
    typeof Z.rgbLitLevel === 'function' && Z.rgbLitLevel() === 0, Z.rgbLitLevel && Z.rgbLitLevel());
  check('★ 调用 resetIdleRGB 幂等（残留颜色被清、亮度还原）',
    (() => {
      Z.state.rgb.dots = [[255, 0, 0], [255, 0, 0], [255, 0, 0]];
      Z.state.rgb.brightness = 0.2;
      Z.SimBoard.resetIdleRGB();
      return allZero(Z.state.rgb.dots) && Z.state.rgb.brightness === 0.8;
    })(), JSON.stringify(Z.state.rgb));

  /* ============ B. 主控切换与停止运行的调用点 ============ */
  section('B. 主控切换 / 启动 / 停止运行的空闲复位');
  const applyBody = S.board.slice(S.board.indexOf('function applyMainBoard()'),
    S.board.indexOf('function syncBoardSwitchUI()'));
  check('★ applyMainBoard 启动时按空闲态复位（带 isRunning 判定）',
    has(applyBody, 'isRunning()') && has(applyBody, 'resetIdleRGB();'),
    applyBody.slice(0, 300));
  const setBody = S.board.slice(S.board.indexOf('function setMainBoard(v)'),
    S.board.indexOf('function setBoardSide(side)'));
  check('★ setMainBoard 切换主控后若未运行则复位灯光',
    has(setBody, 'renderBoard();') && has(setBody, 'isRunning()') &&
    setBody.indexOf('renderBoard();') < setBody.indexOf('resetIdleRGB();'),
    setBody.slice(0, 400));
  check('★ stop() 在从未运行时也幂等复位灯光，且不写停止日志',
    /function stop\(\) \{\s*if \(!running\) \{[\s\S]{0,400}resetIdleRGB\(\);[\s\S]{0,160}return;/.test(S.engine));
  check('★ 停止运行分支统一调用 resetIdleRGB',
    has(S.engine, '第一百零五轮：停止运行 → 板载灯默认关闭') &&
    /ZKB\.SimBoard\.resetIdleRGB\(\);/.test(S.engine));
  check('★ 不再把停止后的亮度硬编码成 0.3',
    !has(S.engine, 'st.rgb.brightness = 0.3'));
  check('★ 新一轮运行 S.reset() 仍先清空灯珠（起点是灭的）',
    /reset: function \(\) \{[\s\S]{0,300}st\.rgb\.dots = \[\[0, 0, 0\], \[0, 0, 0\], \[0, 0, 0\]\];/.test(S.engine));

  /* ============ C. 灯珠视觉：熄灭要彻底 ============ */
  section('C. syncRGB 熄灭态视觉');
  check('★ 熄灭时白炽灯芯关闭（不再留白色亮点）',
    has(S.b3, "if (hot) hot.setAttribute('opacity', lit ? (0.35 + kk * 0.55).toFixed(3) : '0');"));
  check('★ 亮灯时白炽灯芯仍按 0.35 + kk*0.55 显示',
    has(S.b3, '(0.35 + kk * 0.55).toFixed(3)'));
  check('★ 熄灭时柔光半径回到静态默认 7，亮灯按 11+bl*3 缩放',
    has(S.b3, "halo.setAttribute('r', lit ? (11 + bl * 3).toFixed(1) : '7');"));
  check('★ 熄灭时光晕半径回到静态默认 13，亮灯按 7+bl*2 缩放',
    has(S.b3, "glow.setAttribute('r', lit ? (7 + bl * 2).toFixed(1) : '13');"));
  check('★ 熄灭判定（sum>12）与暗色灯珠 #0d1013 保持不变',
    has(S.b3, 'var lit = sum > 12;') && has(S.b3, "'#0d1013'"));
  check('★ 注释说明空闲态不能留中心白点',
    has(S.b3, '空闲态（灯珠熄灭）必须连同白点一起关掉'));

  /* ============ D. 舞台联动与历史断言 ============ */
  section('D. 舞台联动注释与历史断言同步');
  check('★ 舞台路灯注释更新：板载灯空闲态默认熄灭',
    has(S.scene, '空闲态（第一百零五轮起）默认熄灭'));
  const roadSrc = S.scene.slice(S.scene.indexOf('function roadLampSource'),
    S.scene.indexOf('function roadLampOn'));
  check('★ roadLampSource 仍不把板载 RGB 算作拓展灯源',
    !has(roadSrc, 'rgbLitLevel') && !has(roadSrc, 'st.rgb'));
  check('★ test-r9 历史断言改为「熄灭后白炽灯芯也熄灭」',
    has(S.r9, "熄灭后白炽灯芯也熄灭（=0）") && !has(S.r9, '熄灭后白炽灯芯仍保持点亮'));
  check('★ test-r17 历史断言改为「熄灭时白炽灯芯也关闭」',
    has(S.r17, '0/1/2 号灯珠熄灭时白炽灯芯也关闭') &&
    !has(S.r17, '白炽灯芯保持点亮（未设色也亮）'));

  /* ============ E. 真浏览器校验、版本与登记 ============ */
  section('E. 真浏览器校验与构建登记');
  check('★ R105 浏览器校验覆盖 2.0 / 3.0 初始空闲态',
    has(S.check, 'const idle = r') && has(S.check, '切换主控到掌控板 3.0') &&
    has(S.check, '【1. 掌控板（2.0）初始空闲态】'));
  check('★ R105 浏览器校验用真实 zk_rgb_one 积木验证运行 / 停止',
    has(S.check, "ws.newBlock('zk_rgb_one')") && has(S.check, 'ZKB.SimEngine.stop()') &&
    has(S.check, 'S.rgb.set'));
  check('★ R105 浏览器校验覆盖官方产品图模式与空闲幂等 stop',
    has(S.check, "setBoard3Mode('photo')") && has(S.check, '空闲态幂等复位'));
  check('★ R105 校验输出 3 张截图',
    ['shot-r105-board3-off.png', 'shot-r105-board3-on.png', 'shot-r105-photo-off.png']
      .every(f => has(S.check, f)));
  check('★ 缓存版本升到 20270101a（34 处，旧版 20261224a 不再出现）',
    has(S.html, '?v=20270101a') && !has(S.html, '?v=20261224a') &&
    (S.html.match(/\?v=20270101a/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R105 校验与截图',
    has(S.repo, 'browser-check-r105.js') && has(S.repo, 'shot-r105-board3-off.png') &&
    has(S.repo, 'shot-r105-photo-off.png'));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
