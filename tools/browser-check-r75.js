/* ============================================================
 * browser-check-r75.js —— 真浏览器验证第七十五轮
 *
 *   node tools/browser-check-r75.js [网址]
 *
 *   1. 人体红外可拖线连到 P15，连线端点落在接口中心
 *   2. 旋钮电位器矢量图（刻度 / 指针 / G V S）在硬件连接与仿真卡片里正常
 *   3. SIoT 弹窗两种方式卡片（掌控 IoT / 本地 SIoT 网盘 + 提取码）
 *   4. 控制分类积木整体黄色系（含 Blockly 内置 if / 循环）
 * ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOT_WIRE = path.join(ROOT, 'docs', 'shot-r75-wire.png');
const SHOT_SIOT = path.join(ROOT, 'docs', 'shot-r75-siot.png');
const SHOT_CTRL = path.join(ROOT, 'docs', 'shot-r75-control.png');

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
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 220)));
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard && window.Blockly,
    null, { timeout: 60000 });
  await page.waitForTimeout(1600);

  /* ================= 1. 人体红外连线 ================= */
  console.log('\n【1. 人体红外可连接拓展板】');
  await page.click('.mode-tab[data-mode="sim"]');
  await page.click('#btn-wire-lib');
  await page.evaluate(() => {
    const Z = window.ZKB;
    Z.SimBoard.setDevices(['pir', 'knob']);
    Z.WireLib.clearConnections();
    Z.WireLib.render();
  });
  await page.waitForTimeout(450);
  const iface = await page.evaluate(() => window.ZKB.WireLib.ifaceOf('pir'));
  check('★ PIR 被识别为可接线的 IO 设备', iface === 'io', iface);
  const pirBox = await page.evaluate(() => {
    const r = document.querySelector('.wl-part[data-dev="pir"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(pirBox.x, pirBox.y);
  await page.waitForTimeout(250);
  const anchor = await page.evaluate(() => {
    const a = document.querySelector('.wl-part.sel .wl-anchor.r');
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  check('★ 点设备后出现控点', !!anchor, JSON.stringify(anchor));
  const port = await page.evaluate(() => {
    const c = document.querySelector('#wl-ports .wl-port[data-port="P15"] circle');
    const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (anchor) {
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.down();
    await page.mouse.move(port.x, port.y, { steps: 10 });
    await page.waitForTimeout(180);
    const hot = await page.evaluate(() =>
      document.querySelector('#wl-ports .wl-port[data-port="P15"]').classList.contains('wire-ok'));
    check('★ 拉线时 P15 被高亮为可用接口', hot);
    await page.mouse.up();
    await page.waitForTimeout(350);
  }
  const conn = await page.evaluate(() =>
    window.ZKB.WireLib.conns().filter(c => c.devId === 'pir').map(c => c.port));
  check('★ 人体红外成功连接到 P15', conn.indexOf('P15') >= 0, JSON.stringify(conn));
  /* 扩展板外层有 CSS 3D 透视，getScreenCTM() 不含祖先变换，
     所以像 R74 一样直接比较连线端点圆与接口圆点的屏幕位置。 */
  const delta = await page.evaluate(() => {
    const g = document.querySelector('#wl-links .wl-link[data-dev="pir"]');
    if (!g) return null;
    const ends = Array.from(g.querySelectorAll('circle')).map(c => c.getBoundingClientRect());
    const port = document.querySelector('#wl-ports .wl-port[data-port="P15"] circle').getBoundingClientRect();
    const px = port.x + port.width / 2, py = port.y + port.height / 2;
    let best = null;
    ends.forEach(e => {
      const dx = Math.round(e.x + e.width / 2 - px), dy = Math.round(e.y + e.height / 2 - py);
      if (!best || Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy)) best = { dx: dx, dy: dy };
    });
    return best;
  });
  check('★ 连线端点落在 P15 圆点中心（|偏差| ≤ 2px）',
    delta && Math.abs(delta.dx) <= 2 && Math.abs(delta.dy) <= 2, JSON.stringify(delta));

  /* ================= 2. 旋钮矢量图 ================= */
  console.log('\n【2. 旋钮电位器矢量图】');
  const knob = await page.evaluate(() => {
    const c = document.querySelector('.wl-part[data-dev="knob"]');
    if (!c) return null;
    const svg = c.querySelector('svg');
    return {
      svg: !!svg, vec: !!c.querySelector('.m3d-vec'),
      txt: (c.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      lines: svg ? svg.querySelectorAll('line').length : 0,
      w: svg ? Math.round(svg.getBoundingClientRect().width) : 0
    };
  });
  check('★ 硬件连接里旋钮是内联矢量 SVG', !!knob && knob.svg && knob.vec, JSON.stringify(knob));
  check('★ 含刻度线与 G/V/S(AO) 标注',
    !!knob && knob.lines >= 8 && /G/.test(knob.txt) && /V/.test(knob.txt) && /AO/.test(knob.txt),
    JSON.stringify(knob));
  await page.screenshot({ path: SHOT_WIRE });

  await page.evaluate(() => window.ZKB.WireLib.close());
  await page.waitForTimeout(250);
  const simKnob = await page.evaluate(() => {
    const c = document.getElementById('card-knob');
    return !!c && !!c.querySelector('svg') && !!c.querySelector('.m3d-vec');
  });
  check('★ 虚拟仿真里的旋钮卡片同样用矢量图', simKnob);

  /* ================= 3. SIoT 两种方式 ================= */
  console.log('\n【3. SIoT：掌控 IoT / 本地 SIoT】');
  await page.click('#btn-siot');
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelector('#siot-dialog .siot-body').scrollTop = 0; });
  const ways = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.siot-ways a')).map(a => ({ href: a.href, text: a.textContent.trim() })));
  check('★ 方式 1 打开掌控 IoT',
    ways.some(w => w.href === 'https://iot.mpython.cn/'), JSON.stringify(ways));
  check('★ 方式 2 是百度网盘链接（含提取码参数）',
    ways.some(w => /pan\.baidu\.com\/s\/1nuK5bJib2lbg1JbPvmzkTQ/.test(w.href)),
    JSON.stringify(ways));
  const body = await page.textContent('#siot-dialog .siot-panel[data-panel="login"]');
  check('★ 弹窗写明 SIoT_V2_Win_2618 与提取码 vt7h',
    /SIoT_V2_Win_2618/.test(body) && /vt7h/.test(body));
  await page.click('#siot-code-copy');
  await page.waitForTimeout(150);
  check('★ 复制提取码按钮可用', await page.evaluate(() =>
    !!document.getElementById('siot-code-copy') && !document.getElementById('siot-mask').classList.contains('hidden')));
  check('★ 原登录表单仍完整', await page.evaluate(() =>
    ['siot-user', 'siot-pwd', 'siot-server', 'siot-client']
      .every(id => !!document.getElementById(id))));
  await page.screenshot({ path: SHOT_SIOT });
  await page.evaluate(() => window.ZKB.SIoTConfig.close());
  await page.waitForTimeout(200);

  /* ================= 4. 控制分类黄色系 ================= */
  console.log('\n【4. 控制分类黄色系】');
  const colors = await page.evaluate(() => {
    const ws = window.Blockly.getMainWorkspace();
    const out = {};
    ['controls_if', 'controls_ifelse', 'controls_flow_statements',
      'controls_repeat_ext', 'controls_forever', 'zk_when_run', 'zk_wait_sec'].forEach(t => {
        try { const b = ws.newBlock(t); out[t] = b.getColour(); b.dispose(); }
        catch (e) { out[t] = 'ERR'; }
      });
    return { theme: window.ZKB.COLORS, blocks: out };
  });
  check('★ 主题色为明黄 / 金黄 / 琥珀',
    colors.theme.control === '#f5ad21' && colors.theme.event === '#f5ad21' &&
    colors.theme.control_loop === '#f5ad21', JSON.stringify(colors.theme));
  check('★ 内置「如果 / 否则 / 跳出循环」是金黄',
    ['controls_if', 'controls_ifelse', 'controls_flow_statements']
      .every(t => colors.blocks[t] === '#f5ad21'), JSON.stringify(colors.blocks));
  check('★ 循环与自建控制积木都是黄色系',
    colors.blocks.controls_repeat_ext === '#f5ad21' &&
    colors.blocks.controls_forever === '#f5ad21' &&
    colors.blocks.zk_when_run === '#f5ad21' &&
    colors.blocks.zk_wait_sec === '#f5ad21', JSON.stringify(colors.blocks));
  const row = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.blocklyTreeRow'))
      .find(x => x.textContent.trim() === '控制');
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  if (row) { await page.mouse.click(row.x, row.y); await page.waitForTimeout(700); }
  const fly = (await page.evaluate(() => Array.from(document.querySelectorAll('.blocklyFlyout text'))
    .map(t => t.textContent).join('|'))).replace(/\u00a0/g, ' ');
  check('★ 控制分类飞出区正常显示', /当点击运行按钮时/.test(fly) && /如果/.test(fly) && /等待/.test(fly),
    fly.slice(0, 220));
  await page.screenshot({ path: SHOT_CTRL });

  check('★ 桌面页没有 JS 运行时错误', errors.length === 0, errors.join(' | '));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('校验异常：', e); process.exit(1); });
