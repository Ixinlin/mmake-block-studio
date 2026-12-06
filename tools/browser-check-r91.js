/* ============================================================
 * browser-check-r91.js —— 真浏览器验证第九十一轮
 *
 *   node tools/browser-check-r91.js [网址]
 *
 *   1. 示例⑧按键控制风扇（虚拟仿真 + 真机状态回投）
 *   2. 素材库上传背景图片 → 舞台应用 → 外观积木生成代码
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const SHOTS = {
  fan: path.join(ROOT, 'docs', 'shot-r91-fan.png'),
  bg: path.join(ROOT, 'docs', 'shot-r91-background.png')
};
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 340) : '')); }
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

  /* ================= 1. 示例8 ================= */
  console.log('\n【1. 示例⑧按键控制风扇】');
  await page.click('#btn-examples');
  await page.waitForTimeout(220);
  const exName = await page.textContent('#examples-menu .menu-item[data-i="7"]');
  check('★ 左上角菜单出现示例⑧按键控制风扇',
    /⑧/.test(exName) && /风扇/.test(exName), exName);
  await page.click('#examples-menu .menu-item[data-i="7"]');
  await page.waitForTimeout(800);
  const ex = await page.evaluate(() => ({
    tops: Blockly.getMainWorkspace().getTopBlocks(false).map(b => b.type + ':' + b.getFieldValue('BTN')),
    devices: ZKB.SimBoard.getDevices ? ZKB.SimBoard.getDevices() : [],
    mode: document.querySelector('.mode-tab.active').dataset.mode,
    fanItems: ZKB.Stage.getItems().filter(i => i.k === 'fan').length
  }));
  check('★ 载入后是 A/B 两个按键程序 + 风扇设备 + 客厅情景',
    ex.tops.join('|') === 'zk_when_btn:A|zk_when_btn:B' &&
    ex.devices.indexOf('fan') >= 0 && ex.mode === 'stage' && ex.fanItems >= 1,
    JSON.stringify(ex));

  await page.evaluate(() => ZKB.SimEngine.run(Blockly.getMainWorkspace()));
  await page.waitForTimeout(300);
  await page.evaluate(() => ZKB.SimBoard.pressBtn('A', true));
  await page.waitForTimeout(550);
  const on = await page.evaluate(() => {
    const it = ZKB.Stage.getItems().filter(i => i.k === 'fan')[0];
    const g = it && document.querySelector('.stage-item[data-uid="' + it.uid + '"] .stage-item-label');
    return { fan: ZKB.state.devices.fan,
      card: (document.querySelector('#v-fan') || {}).textContent,
      label: g && g.getAttribute('data-txt') };
  });
  check('★ 仿真按 A → 风扇开、仿真卡片 100、舞台显示风扇·100%',
    on.fan && on.fan.on === true && on.fan.power === 100 &&
    on.card === '100' && /风扇·100%/.test(on.label || ''), JSON.stringify(on));
  await page.screenshot({ path: SHOTS.fan });

  await page.evaluate(() => ZKB.SimBoard.pressBtn('B', true));
  await page.waitForTimeout(500);
  const off = await page.evaluate(() => ({
    fan: ZKB.state.devices.fan,
    card: (document.querySelector('#v-fan') || {}).textContent
  }));
  check('★ 仿真按 B → 风扇停止（power=0）',
    off.fan && off.fan.on === false && off.fan.power === 0 && off.card === '0', JSON.stringify(off));

  /* 真机状态回投：串口解析后调用 applyHardwareEvent */
  const hw = await page.evaluate(() => {
    const ok = ZKB.applyHardwareEvent('fan', '77');
    return { ok: ok, power: ZKB.state.devices.fan.power };
  });
  await page.waitForTimeout(260);
  const hwCard = await page.evaluate(() => (document.querySelector('#v-fan') || {}).textContent);
  check('★ 真机回投 __ZKB_HW__|fan|77 → 状态与仿真卡片同步',
    hw.ok && hw.power === 77 && hwCard === '77', JSON.stringify({ hw, hwCard }));
  await page.evaluate(() => ZKB.applyHardwareEvent('fan', '0'));

  const py = await page.evaluate(() =>
    ZKB.genPython(Blockly.getMainWorkspace(), { hwSync: true }));
  check('★ 上传代码含 _zk_hw / _buttonA / fan 状态行',
    /def _zk_hw/.test(py) && /_zk_hw\("buttonA", 1\)/.test(py) &&
    /_zk_hw\("fan", 100\)/.test(py) && /_zk_hw\("fan", 0\)/.test(py));

  /* ================= 2. 素材库背景 ================= */
  console.log('\n【2. 素材库上传背景 + 外观积木】');
  await page.click('#btn-mat-lib');
  await page.waitForTimeout(250);
  await page.click('.mat-tab[data-mt="background"]');
  await page.waitForTimeout(250);
  check('★ 素材库有「背景图片」标签页',
    await page.evaluate(() => !!document.querySelector('.mat-tab[data-mt="background"].active') &&
      !!document.getElementById('mat-bg-file')));

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('#mat-bg-file', { name: 'test-bg.png', mimeType: 'image/png', buffer: png });
  await page.waitForTimeout(800);
  const bgs = await page.evaluate(() => ({
    list: ZKB.MatLib.backgrounds().map(b => ({ id: b.id, name: b.name, thumb: !!b.thumb })),
    cells: document.querySelectorAll('#mat-bg-list [data-bg]').length
  }));
  check('★ 上传后背景出现在素材库列表',
    bgs.list.length >= 1 && bgs.cells >= 1 && /test-bg/.test(bgs.list[0].name), JSON.stringify(bgs));

  await page.click('#mat-bg-list [data-bg]');
  await page.waitForTimeout(500);
  const bg = await page.evaluate(() => {
    const im = document.getElementById('zk-bg-image');
    return { state: ZKB.Stage.bgState(), opacity: im && im.getAttribute('opacity'),
      href: im && (im.getAttribute('href') || '').slice(0, 22) };
  });
  check('★ 点击背景 → 舞台图片层显示并写入 bgState',
    bg.state && bg.state.kind === 'image' && bg.opacity === '1' &&
    /^data:image\//.test(bg.href), JSON.stringify(bg));

  const gen = await page.evaluate(() => {
    const ws = Blockly.getMainWorkspace();
    ws.clear();
    const id = ZKB.MatLib.backgrounds()[0].id;
    const xmlText = '<xml xmlns="http://www.w3.org/1999/xhtml">' +
      '<block type="zk_bg_image"><field name="IMG">' + id + '</field></block></xml>';
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xmlText), ws);
    return ZKB.genSim(ws);
  });
  check('★ 外观积木生成 S.stage.setBackgroundImage(id)',
    /S\.stage\.setBackgroundImage\("bg_/.test(gen), gen.trim().slice(0, 180));

  await page.click('#mat-close');
  await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS.bg });

  check('★ 全程无页面脚本错误', errors.length === 0, errors.join(' | '));
  console.log('\n通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('校验异常', e); process.exit(1); });
