/* ============================================================
 * browser-check-r105.js —— 真浏览器验证第一百零五轮
 *
 *   node tools/browser-check-r105.js [网址]
 *
 *   需求：主控切到掌控板 3.0，没运行任何程序时板载灯不能亮；
 *         空闲态（未运行 / 已停止）板载灯默认关闭。
 *
 *   1. 2.0 / 3.0 初始空闲态三颗灯珠全灭（含白炽灯芯与光晕）
 *   2. 3D 模型 / 官方产品图两种显示方式下都熄灭
 *   3. 真实「设置彩灯」积木运行时能点亮，停止后立即熄灭
 *   4. 运行中切换主控不抢灯光；停止、切回 3.0、幂等 stop 均保持熄灭
 *   5. 全程无 JS 报错，输出空闲态与点亮态截图
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const DOCS = path.join(ROOT, 'docs');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.Board3D && window.ZKB.SimBoard &&
    window.Blockly && window.Blockly.getMainWorkspace, null, { timeout: 60000 });
  await page.waitForTimeout(1400);
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(300);

  /* 采样：状态 + 三颗灯珠的本体 / 光晕 / 柔光 / 白炽灯芯 */
  const probe = () => page.evaluate(() => {
    const st = ZKB.state, lamps = [];
    for (let i = 0; i < 3; i++) {
      const id = 'b3-rgb-' + i;
      const core = document.getElementById(id);
      const g = document.getElementById(id + '-glow');
      const h = document.getElementById(id + '-halo');
      const hot = document.getElementById(id + '-hot');
      lamps.push(core ? {
        fill: core.getAttribute('fill'),
        glow: parseFloat((g && g.getAttribute('opacity')) || '-1'),
        glowR: parseFloat((g && g.getAttribute('r')) || '-1'),
        halo: parseFloat((h && h.getAttribute('opacity')) || '-1'),
        hot: parseFloat((hot && hot.getAttribute('opacity')) || '-1')
      } : null);
    }
    return {
      board: ZKB.SimBoard.getMainBoard(), running: ZKB.SimEngine.isRunning(),
      dots: st.rgb.dots, brightness: st.rgb.brightness, lit: ZKB.rgbLitLevel(),
      lamps,
      legacy: [0, 1, 2].map(i => {
        const el = document.getElementById('rgb-' + i);
        return el ? el.getAttribute('fill') : null;
      })
    };
  });
  /* 空闲态判定：颜色全 0、灯珠暗色、光晕/柔光/白炽灯芯全部关闭 */
  const idle = r => r && r.running === false &&
    r.dots.every(c => c[0] === 0 && c[1] === 0 && c[2] === 0) &&
    r.lit === 0 && r.lamps.length === 3 && r.lamps.every(l => l &&
      l.fill === '#0d1013' && l.glow === 0 && l.halo === 0 && l.hot === 0);
  /* 点亮态判定：至少一颗灯珠是彩色、光晕与白炽灯芯可见 */
  const lit = r => r && r.lit > 0 && r.lamps.some(l => l &&
    /^rgb\(/.test(l.fill) && l.glow > 0 && l.halo > 0 && l.hot > 0);

  /* ================= 1. 2.0 初始空闲态 ================= */
  console.log('\n【1. 掌控板（2.0）初始空闲态】');
  const s2 = await probe();
  check('★ 未运行程序时 state.rgb 三颗灯珠全为 0、亮度仍是 80% 默认值',
    s2.board === 'mpython2' && !s2.running && s2.brightness === 0.8 && s2.lit === 0,
    JSON.stringify({ dots: s2.dots, brightness: s2.brightness, lit: s2.lit }));
  check('★ 2.0 板载灯本体暗色、光晕/柔光/白炽灯芯全关', idle(s2), JSON.stringify(s2.lamps));

  /* ================= 2. 切到 3.0（本轮 bug 复现点） ================= */
  console.log('\n【2. 切换主控到掌控板 3.0：没运行程序灯必须灭】');
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython3'));
  await page.waitForTimeout(450);
  const s3 = await probe();
  check('★ 切换后主控为 3.0 且仍处于空闲态', s3.board === 'mpython3' && !s3.running,
    JSON.stringify({ board: s3.board, running: s3.running }));
  check('★ 3.0 三颗板载灯全部熄灭（不再默认红色）', idle(s3), JSON.stringify(s3));
  check('★ 熄灭时光晕半径回到静态默认 13、柔光半径 7',
    s3.lamps.every(l => l && l.glowR === 13), JSON.stringify(s3.lamps.map(l => l && l.glowR)));
  check('★ rgbLitLevel 为 0（舞台台灯联动也不会误判成有灯）', s3.lit === 0, s3.lit);
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r105-board3-off.png') });

  /* ================= 3. 官方产品图模式 ================= */
  console.log('\n【3. 3.0 官方产品图模式】');
  await page.evaluate(() => ZKB.SimBoard.setBoard3Mode('photo'));
  await page.waitForTimeout(400);
  const photo = await probe();
  /* 产品图模式是静态 <img> + 热区，没有可点亮的 3D 灯珠节点；
     只要空闲状态数据仍全灭、不残留发光节点即可。 */
  check('★ 产品图模式空闲态数据仍全灭且无发光灯珠节点',
    photo.board === 'mpython3' && !photo.running && photo.lit === 0 &&
    photo.dots.every(c => c.every(v => v === 0)) &&
    photo.lamps.every(l => l === null), JSON.stringify(photo));
  await page.locator('#sim-board-wrap .zk-board3').screenshot({ path: path.join(DOCS, 'shot-r105-photo-off.png') });
  await page.evaluate(() => ZKB.SimBoard.setBoard3Mode('3d'));
  await page.waitForTimeout(400);
  check('★ 切回 3D 模型后仍保持熄灭', idle(await probe()), '3D 空闲态');

  /* ================= 4. 空闲态幂等复位 ================= */
  console.log('\n【4. 空闲态幂等复位（未运行时调用 stop）】');
  const dirty = await page.evaluate(() => {
    ZKB.state.rgb.dots = [[255, 0, 0], [255, 0, 0], [255, 0, 0]];
    ZKB.SimBoard.refreshRGB();
    ZKB.SimEngine.stop();          /* running=false，应只复位灯光 */
    return { dots: ZKB.state.rgb.dots, brightness: ZKB.state.rgb.brightness };
  });
  await page.waitForTimeout(150);
  check('★ 空闲态 stop() 清掉残留颜色并把亮度还原为 0.8',
    dirty.dots.every(c => c.every(v => v === 0)) && dirty.brightness === 0.8,
    JSON.stringify(dirty));
  check('★ 空闲态 stop() 后灯珠确实熄灭', idle(await probe()), 'stop 幂等');

  /* ================= 5. 真实积木运行 → 点亮 → 停止 ================= */
  console.log('\n【5. 真实「设置彩灯」积木：运行时亮，停止后灭】');
  const code = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    ws.clear();
    const b = ws.newBlock('zk_rgb_one');
    b.setFieldValue('0', 'N');
    b.setFieldValue('#00ff00', 'COLOR');
    b.initSvg(); b.render();
    return ZKB.genSim(ws);
  });
  check('★ 生成代码含 S.rgb.set(0, [0,255,0])',
    /S\.rgb\.set\('0', \[0, ?255, ?0\]\)/.test(code), code);
  await page.evaluate(() => ZKB.SimEngine.run(Blockly.getMainWorkspace()));
  await page.waitForTimeout(600);
  const on = await probe();
  check('★ 运行中积木能正常点亮 3.0 板载灯', on.running === true && lit(on), JSON.stringify(on));
  await page.locator('#sim-board-wrap .b3-board').screenshot({ path: path.join(DOCS, 'shot-r105-board3-on.png') });

  /* 运行中切换主控：灯光由程序说了算，不被空闲复位抢掉 */
  await page.evaluate(() => ZKB.SimBoard.setMainBoard('mpython2'));
  await page.waitForTimeout(400);
  const on2 = await probe();
  check('★ 运行中切换主控不强行关灯', on2.running === true && on2.lit > 0,
    JSON.stringify({ running: on2.running, lit: on2.lit }));
  check('★ 切换后灯光数据仍是积木设置的绿色（未被空闲复位清空）',
    on2.dots[0][1] === 255 && on2.lit > 0, JSON.stringify(on2.dots));
  check('★ 2.0 旧看板灯珠（DOM 存在时）也同步到亮色',
    on2.legacy.every(v => v === null || v === 'rgb(0,204,0)'), JSON.stringify(on2.legacy));

  await page.evaluate(() => ZKB.SimEngine.stop());
  await page.waitForTimeout(250);
  const off = await probe();
  check('★ 停止运行后板载灯立即关闭', idle(off), JSON.stringify(off));
  check('★ 停止后 2.0 旧看板灯珠也回到暗色',
    off.legacy.every(v => v === null || v === '#0d1013'), JSON.stringify(off.legacy));

  /* ================= 6. 来回切换与错误检查 ================= */
  console.log('\n【6. 主控来回切换与错误检查】');
  const round = await page.evaluate(async () => {
    const out = [];
    for (const b of ['mpython3', 'mpython2', 'mpython3']) {
      ZKB.SimBoard.setMainBoard(b);
      await new Promise(r => setTimeout(r, 160));
      out.push({ b, dots: ZKB.state.rgb.dots.map(c => c.slice()),
        lit: ZKB.rgbLitLevel(), running: ZKB.SimEngine.isRunning() });
    }
    return out;
  });
  check('★ 反复切换主控，空闲态始终全灭',
    round.every(r => r.running === false && r.lit === 0 &&
      r.dots.every(c => c.every(v => v === 0))), JSON.stringify(round));
  check('★ 全程无 JS 运行错误', errors.length === 0, errors.join(' | '));

  console.log('\n' + '='.repeat(56));
  console.log('合计 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  console.log('='.repeat(56));
  await browser.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
