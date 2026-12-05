/* ============================================================
 * browser-check-r74.js —— 真浏览器验证第七十四轮
 *
 *   node tools/browser-check-r74.js [网址]
 *
 *   1. 接口位置：P16 / M1 的连接线端点落在接口圆点中心
 *   2. 六款设备矢量图：硬件连接里都是 SVG，没有文字回退卡
 *   3. SIoT：四页签视觉、主题下拉联动、备注弹窗、消息监控
 *      （图表开关、导出 CSV、自动刷新、时间筛选）
 *   4. MQTT：订阅积木齿轮 → 1~5 个主题；打印 MQTT 消息积木
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_WIRE = path.join(ROOT, 'docs', 'shot-r74-wire.png');
const SHOT_ART = path.join(ROOT, 'docs', 'shot-r74-art.png');
const SHOT_SIOT = path.join(ROOT, 'docs', 'shot-r74-siot.png');
const SHOT_MON = path.join(ROOT, 'docs', 'shot-r74-monitor.png');
const SHOT_MQTT = path.join(ROOT, 'docs', 'shot-r74-mqtt.png');
const SHOT_SUB = path.join(ROOT, 'docs', 'shot-r74-sub.png');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : ''));
  }
}

(async () => {
  const browser = await chromium.launch();
  console.log('打开 ' + URL_);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  /* ================= 1. 接口位置 ================= */
  console.log('\n【1. 接口位置：P16 / M1 连线端点】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.click('#btn-wire-lib');
  await page.evaluate(() => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices(['rain', 'heater']);
    Z.WireLib.clearConnections();
    Z.WireLib.render();
  });
  await page.waitForTimeout(500);

  async function connectTo(dev, pin) {
    await page.evaluate(() => window.ZKB.WireLib.cancelWiring &&
      window.ZKB.WireLib.cancelWiring());
    const part = await page.evaluate((dev) => {
      const el = document.querySelector('.wl-part[data-dev="' + dev + '"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, dev);
    if (!part) return { ok: false, why: 'no-part' };
    await page.mouse.click(part.x, part.y);
    await page.waitForTimeout(250);
    const anchor = await page.evaluate(() => {
      const a = document.querySelector('.wl-part.sel .wl-anchor.r');
      if (!a) return null;
      const r = a.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (!anchor) return { ok: false, why: 'no-anchor' };
    const port = await page.evaluate((pin) => {
      const c = document.querySelector('#wl-ports .wl-port[data-port="' + pin + '"] circle');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, pin);
    if (!port) return { ok: false, why: 'no-port' };
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.down();
    await page.mouse.move(port.x, port.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(450);
    return page.evaluate((opt) => {
      const link = document.querySelector('.wl-link[data-dev="' + opt.dev + '"]');
      if (!link) return { ok: false, why: 'no-link' };
      /* M 口一组会让两个物理端子各画一条线，逐个端子比，取最小偏差 */
      const circles = Array.from(link.querySelectorAll('circle'));
      const ends = circles.slice(-2).map(c => c.getBoundingClientRect());
      const pins = opt.pin === 'M1+' ? ['M1+', 'M1-'] : [opt.pin];
      let best = null;
      pins.forEach((pin) => {
        const c = document.querySelector('#wl-ports .wl-port[data-port="' + pin +
          '"] circle').getBoundingClientRect();
        ends.forEach((e) => {
          const dx = Math.round(e.x + e.width / 2 - (c.x + c.width / 2));
          const dy = Math.round(e.y + e.height / 2 - (c.y + c.height / 2));
          if (!best || Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy)) {
            best = { dx: dx, dy: dy, pin: pin };
          }
        });
      });
      return Object.assign({ ok: true, port: window.ZKB.SimBoard.portOf(opt.dev) }, best);
    }, { dev: dev, pin: pin });
  }

  const r16 = await connectTo('rain', 'P16');
  check('★ P16 连线端点与接口中心重合（|偏差| ≤ 2px）',
    r16 && r16.ok && Math.abs(r16.dx) <= 2 && Math.abs(r16.dy) <= 2, JSON.stringify(r16));
  const rm1 = await connectTo('heater', 'M1+');
  check('★ M1 连线端点与端子中心重合（|偏差| ≤ 2px）',
    rm1 && rm1.ok && Math.abs(rm1.dx) <= 2 && Math.abs(rm1.dy) <= 2, JSON.stringify(rm1));
  await page.screenshot({ path: SHOT_WIRE });

  /* ================= 2. 六款矢量图 ================= */
  console.log('\n【2. 六款设备矢量图】');
  await page.evaluate(() => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices(['rain', 'water', 'tds', 'oxygen', 'activeBuzzer', 'ml5']);
    Z.WireLib.render();
  });
  await page.waitForTimeout(600);
  const art = await page.evaluate(() => {
    const parts = Array.from(document.querySelectorAll('.wl-part'));
    return {
      cards: parts.length,
      svg: parts.filter(p => p.querySelector('.m3d-vec svg')).length,
      fallback: parts.filter(p => p.querySelector('.hw-fallback')).length,
      names: parts.map(p => (p.querySelector('.wl-part-n') || {}).textContent || '')
    };
  });
  check('★ 六张卡片都渲染出矢量图',
    art.cards === 6 && art.svg === 6 && art.fallback === 0, JSON.stringify(art));
  check('★ 卡片名称完整（雨滴/水位/水质/溶解氧/蜂鸣器/ML5）',
    ['雨滴', '水位', '水质', '溶解氧', '蜂鸣器', 'ML5']
      .every(n => art.names.join('').indexOf(n) >= 0), art.names.join('|'));
  await page.screenshot({ path: SHOT_ART });
  await page.evaluate(() => window.ZKB.WireLib.close());

  /* ================= 3. SIoT ================= */
  console.log('\n【3. SIoT：视觉 / 主题下拉 / 备注 / 消息监控】');
  await page.click('#btn-siot');
  await page.click('#siot-login');  /* R76：先登陆，页签才可用 */
  await page.waitForTimeout(350);
  check('★ 登陆页美化元素齐全',
    await page.evaluate(() => {
      const d = document.getElementById('siot-dialog');
      return !!d && !!d.querySelector('.siot-hero') && !!d.querySelector('.siot-card') &&
        !!document.getElementById('siot-status-chip');
    }));
  await page.screenshot({ path: SHOT_SIOT });

  await page.click('#siot-tab-projects');
  await page.fill('#siot-new-proj', 'class74');
  await page.click('#siot-add-proj');
  await page.click('#siot-tab-devices');
  await page.fill('#siot-new-dev-proj', 'class74');
  await page.fill('#siot-new-dev', 'temp');
  await page.click('#siot-add-dev');
  await page.waitForTimeout(250);
  await page.click('#siot-tab-send');
  const opts = await page.$$eval('#siot-send-topic option', os => os.map(o => o.value));
  check('★ 新建项目/设备后主题下拉自动更新',
    opts.indexOf('class74/temp') >= 0, JSON.stringify(opts));
  await page.selectOption('#siot-send-topic', 'class74/temp');
  check('★ 主题下拉可切换不同主题',
    await page.$eval('#siot-send-topic', s => s.value === 'class74/temp'));

  /* 备注弹窗 */
  await page.click('#siot-tab-devices');
  await page.waitForTimeout(200);
  await page.click('#siot-dev-rows tr[data-dev="temp"] a[data-act="note"]');
  await page.waitForTimeout(250);
  check('★ 备注弹窗打开（自定义，不是系统 prompt）',
    await page.evaluate(() => !document.getElementById('siot-note-mask').classList.contains('hidden')));
  await page.fill('#siot-note-input', '教室温度');
  await page.click('#siot-note-ok');
  await page.waitForTimeout(250);
  check('★ 备注保存并显示在表格',
    await page.evaluate(() => /教室温度/.test(document.getElementById('siot-dev-rows').textContent)));

  /* 发三条消息 → 查看消息 */
  await page.click('#siot-tab-send');
  for (const v of ['26.1', '26.8', '27.4']) {
    await page.selectOption('#siot-send-topic', 'class74/temp');
    await page.fill('#siot-send-msg', v);
    await page.click('#siot-send');
    await page.waitForTimeout(180);
  }
  await page.click('#siot-tab-devices');
  await page.waitForTimeout(200);
  await page.click('#siot-dev-rows tr[data-dev="temp"] a[data-act="msgs"]');
  await page.waitForTimeout(450);
  const mon = await page.evaluate(() => ({
    open: window.ZKB.SIoTConfig.monitorState().open,
    rows: document.querySelectorAll('#siot-mon-rows tr').length,
    chart: !!document.querySelector('#siot-mon-chart svg'),
    title: (document.getElementById('siot-mon-title-topic') || {}).textContent
  }));
  check('★ 查看消息进入监控（3 条 + 图表 + 标题）',
    mon.open && mon.rows === 3 && mon.chart && mon.title === 'class74/temp', JSON.stringify(mon));
  await page.screenshot({ path: SHOT_MON });

  await page.click('#siot-mon-chart-btn');
  await page.waitForTimeout(200);
  check('★ 隐藏图表',
    await page.evaluate(() => !document.querySelector('#siot-mon-chart svg')));
  await page.click('#siot-mon-chart-btn');
  await page.waitForTimeout(200);
  check('★ 再显示图表',
    await page.evaluate(() => !!document.querySelector('#siot-mon-chart svg')));

  const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await page.click('#siot-mon-export');
  const download = await dl;
  check('★ 导出查询结果触发 CSV 下载',
    !!download && /\.csv$/.test(download.suggestedFilename()),
    download && download.suggestedFilename());

  await page.fill('#siot-mon-msg', '28.0');
  await page.click('#siot-mon-send');
  await page.waitForTimeout(400);
  check('★ 监控页内发送后自动刷新出新消息',
    await page.evaluate(() => document.querySelectorAll('#siot-mon-rows tr').length === 4));
  check('★ 自动刷新开关默认打开',
    await page.$eval('#siot-mon-auto', c => c.checked));
  /* 自动刷新：等一轮，行数不应减少 */
  await page.waitForTimeout(2300);
  check('★ 自动刷新后表格仍为最新 4 条',
    await page.evaluate(() => document.querySelectorAll('#siot-mon-rows tr').length === 4));
  await page.evaluate(() => window.ZKB.SIoTConfig.close());

  /* ================= 4. MQTT 订阅与打印 ================= */
  console.log('\n【4. MQTT：齿轮设置 1~5 主题 / 打印积木】');
  await page.evaluate(() => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices(['mqtt']);
    Z.rebuildToolbox();
    const ws = Blockly.getMainWorkspace();
    ws.clear();
    const b = ws.newBlock('zk_mqtt_sub');
    b.initSvg(); b.render(); b.moveBy(560, 120);
  });
  await page.waitForTimeout(700);
  const gear = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    const b = ws.getAllBlocks().filter(x => x.type === 'zk_mqtt_sub')[0];
    const img = b.getSvgRoot().querySelector('image');
    if (!img) return null;
    const r = img.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width };
  });
  check('★ 订阅积木左上角有齿轮图标', !!gear && gear.w > 8, JSON.stringify(gear));
  if (gear) {
    await page.mouse.click(gear.x, gear.y);
    await page.waitForTimeout(300);
    check('★ 点齿轮弹出「订阅主题数量」',
      await page.evaluate(() => !document.getElementById('mqtt-sub-mask').classList.contains('hidden')));
    await page.screenshot({ path: SHOT_SUB });
    await page.check('input[name="mqtt-sub-n"][value="5"]');
    await page.click('#mqtt-sub-ok');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => {
      const b = Blockly.getMainWorkspace().getAllBlocks().filter(x => x.type === 'zk_mqtt_sub')[0];
      return { n: b.subN_, inputs: b.inputList.filter(i => /^ADD/.test(i.name)).length };
    });
    check('★ 选 5 个主题后积木出现 5 个输入口',
      after.n === 5 && after.inputs === 5, JSON.stringify(after));
  }
  await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    const b = ws.getAllBlocks().filter(x => x.type === 'zk_mqtt_sub')[0];
    b.moveBy(0, 140);
    const pr = ws.newBlock('zk_mqtt_print');
    pr.initSvg(); pr.render(); pr.moveBy(560, 330);
  });
  await page.waitForTimeout(400);
  /* 截图以左侧 MQTT 飞出区为主（含打印积木），订阅数量另见 shot-r74-sub.png */
  await page.screenshot({ path: SHOT_MQTT });
  const mqRow = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.blocklyTreeRow'))
      .find(x => x.textContent.trim() === 'MQTT');
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  if (mqRow) {
    await page.mouse.click(mqRow.x, mqRow.y);
    await page.waitForTimeout(700);
    const fly = (await page.evaluate(() =>
      Array.from(document.querySelectorAll('.blocklyFlyout text'))
        .map(t => t.textContent).join('|'))).replace(/\u00a0/g, ' ');
    check('★ MQTT 分类含「打印 MQTT 消息」',
      fly.indexOf('打印 MQTT 消息') >= 0, fly.slice(0, 260));
    check('★ 订阅与打印积木并排可见',
      fly.indexOf('MQTT 订阅') >= 0 && fly.indexOf('MQTT 收到的消息内容') >= 0);
    await page.screenshot({ path: SHOT_MQTT });
  }

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
