/* ============================================================
 * browser-check-r72.js —— 真浏览器验证第七十二轮
 *   1. 硬件连接：点设备出控点 → 点空白控点不消失 → 按住控点拖线跟随 → 松开接上接口
 *   2. SIoT 弹窗：新建多个主题并保存，MQTT 积木默认值跟随
 *   3. ML5：拓展库卡片、五类能力按钮、工具箱子分类
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_WIRE = path.join(ROOT, 'docs', 'shot-r72-wire.png');
const SHOT_SIOT = path.join(ROOT, 'docs', 'shot-r72-siot.png');
const SHOT_ML5 = path.join(ROOT, 'docs', 'shot-r72-ml5.png');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 320) : ''));
  }
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  /* ================= 1. 硬件连接控点 ================= */
  console.log('\n【1. 拓展设备控点连线】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.click('#btn-wire-lib');
  await page.evaluate(() => {
    window.ZKB.SimBoard.setDevices(['dht']);
    window.ZKB.WireLib.clearConnections();
    window.ZKB.WireLib.render();
  });
  await page.waitForTimeout(500);
  const part = await page.evaluate(() => {
    const p = document.querySelector('.wl-part[data-dev="dht"]');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check('★ 硬件连接面板里出现设备', !!part, JSON.stringify(part));
  if (part) {
    await page.mouse.click(part.x, part.y);
    await page.waitForTimeout(250);
    const sel = await page.evaluate(() => ({
      sel: !!document.querySelector('.wl-part[data-dev="dht"].sel'),
      anchors: document.querySelectorAll('.wl-part[data-dev="dht"] .wl-anchor').length
    }));
    check('★ 点击设备后两侧控点出现', sel.sel && sel.anchors === 2, JSON.stringify(sel));

    /* 点空白：控点不消失 */
    const blank = await page.evaluate(() => {
      const r = document.getElementById('wl-stage').getBoundingClientRect();
      return { x: r.x + 30, y: r.y + r.height - 30 };
    });
    await page.mouse.click(blank.x, blank.y);
    await page.waitForTimeout(200);
    check('★ 点空白后控点仍在（不消失）',
      await page.evaluate(() => !!document.querySelector('.wl-part[data-dev="dht"].sel')));

    /* 按住右侧控点拖到接口 */
    const pts = await page.evaluate(() => {
      const a = document.querySelector('.wl-part[data-dev="dht"] .wl-anchor.r');
      const g = document.querySelector('#wl-ports .wl-port:not(.used):not(.gold-used):not(.wl-port-dim)');
      if (!a || !g) return null;
      const ra = a.getBoundingClientRect(), rg = g.getBoundingClientRect();
      return {
        a: { x: ra.x + ra.width / 2, y: ra.y + ra.height / 2 },
        p: { x: rg.x + rg.width / 2, y: rg.y + rg.height / 2 },
        port: g.getAttribute('data-port')
      };
    });
    check('★ 找到控点目标接口', !!pts, JSON.stringify(pts));
    if (pts) {
      await page.mouse.move(pts.a.x, pts.a.y);
      await page.mouse.down();
      await page.mouse.move((pts.a.x + pts.p.x) / 2, (pts.a.y + pts.p.y) / 2, { steps: 8 });
      const mid = await page.evaluate(() =>
        /stroke-dasharray/.test(document.getElementById('wl-links').innerHTML));
      check('★ 按住控点拖动时出现跟随鼠标的连接线', mid);
      await page.mouse.move(pts.p.x, pts.p.y, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(400);
      const connected = await page.evaluate(() => ({
        conns: window.ZKB.WireLib.conns().filter(c => c.devId === 'dht').length,
        sel: !!document.querySelector('.wl-part[data-dev="dht"].sel')
      }));
      check('★ 松开后设备连接到接口', connected.conns >= 1, JSON.stringify(connected));
      check('★ 接完线控点仍不消失', connected.sel);
      await page.screenshot({ path: SHOT_WIRE });
      check('★ 硬件连接截图已保存', fs.existsSync(SHOT_WIRE));
    }
  }
  await page.click('#wl-close');
  await page.waitForTimeout(300);

  /* ================= 2. SIoT 设置弹窗（R73 起为四页签） ================= */
  console.log('\n【2. SIoT 物联网项目设置】');
  await page.click('#btn-siot');
  await page.click('#siot-login');  /* R76：先登陆，页签才可用 */
  await page.waitForTimeout(250);
  check('★ 点 SIoT 按钮弹出设置窗口',
    await page.evaluate(() => !document.getElementById('siot-mask').classList.contains('hidden')));
  await page.click('#siot-tab-projects');
  await page.locator('#siot-new-proj').fill('class01');
  await page.click('#siot-add-proj');
  await page.click('#siot-tab-devices');
  await page.locator('#siot-new-dev-proj').fill('class01');
  await page.locator('#siot-new-dev').fill('light1');
  await page.click('#siot-add-dev');
  await page.click('#siot-tab-login');
  await page.click('#siot-logout');  /* R76：登陆按钮此时已隐藏，先退出再重新登陆 */
  await page.locator('#siot-server').fill('192.168.1.150');
  await page.click('#siot-login');
  await page.screenshot({ path: SHOT_SIOT });
  check('★ SIoT 弹窗截图已保存', fs.existsSync(SHOT_SIOT));
  await page.evaluate(() => window.ZKB.SIoTConfig.close());
  await page.waitForTimeout(300);
  const cfg = await page.evaluate(() => ({
    logged: window.ZKB.SIoTConfig.get().loggedIn,
    server: window.ZKB.SIoTConfig.get().server,
    topics: window.ZKB.SIoTConfig.topics()
  }));
  check('★ 新建项目 / 设备生成主题并保存服务器',
    cfg.logged && cfg.topics.indexOf('class01/light1') >= 0 &&
    cfg.server === '192.168.1.150', JSON.stringify(cfg));
  const mqDefault = await page.evaluate(() => window.ZKB.buildToolboxXml(['mqtt']));
  check('★ MQTT 积木默认值跟随 SIoT 设置',
    mqDefault.indexOf('192.168.1.150') >= 0 && mqDefault.indexOf('/Seifer') >= 0);

  /* ================= 3. ML5 ================= */
  console.log('\n【3. 机器学习(ML5)】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.evaluate(() => window.ZKB.SimBoard.setDevices(['ml5']));
  await page.waitForTimeout(600);
  check('★ ML5 卡片出现在虚拟仿真',
    await page.evaluate(() => !!document.getElementById('card-ml5')));
  check('★ 卡片有取景框与能力按钮',
    await page.evaluate(() => {
      const c = document.getElementById('card-ml5');
      return !!c && !!c.querySelector('.ml5-card-canvas') &&
        c.querySelectorAll('[data-ml5]').length >= 5;
    }));
  await page.click('[data-ml5="face"]');
  await page.waitForTimeout(400);
  const faceTxt = await page.evaluate(() =>
    (document.querySelector('#v-ml5-result') || {}).textContent || '');
  check('★ 点人脸追踪后卡片显示检测结果', /检测到/.test(faceTxt), faceTxt);
  await page.click('[data-ml5="obj"]');
  await page.waitForTimeout(400);
  const objTxt = await page.evaluate(() =>
    (document.querySelector('#v-ml5-result') || {}).textContent || '');
  check('★ 点物体识别后显示类别', /物体：/.test(objTxt), objTxt);
  await page.screenshot({ path: SHOT_ML5 });
  check('★ ML5 卡片截图已保存', fs.existsSync(SHOT_ML5));
  const ml5Types = await page.evaluate(() => {
    const xml = window.ZKB.buildToolboxXml(['ml5']);
    return ['摄像头', 'KNN物体分类', 'FaceAPI人脸追踪', 'FaceAPI人脸识别',
      'PoseNet姿态追踪', 'mobileNet物体识别']
      .filter(n => xml.indexOf('name="' + n + '"') >= 0);
  });
  check('★ 工具箱含 ML5 六个子分类', ml5Types.length === 6, JSON.stringify(ml5Types));
  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('校验异常：', e); process.exit(1); });
