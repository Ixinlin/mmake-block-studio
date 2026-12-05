/* ============================================================
 * browser-check-r61.js —— 真浏览器验证第六十一轮
 *
 *   node tools/browser-check-r61.js [网址]
 *
 * 验的都是"看起来对不对"，必须真浏览器：
 *   1. 画笔卡片有没有真的显示出颜色块与读数
 *   2. MQTT 卡片是不是比普通卡片宽一倍
 *   3. 硬件连接界面里无线设备下方写的是不是 2.4G / 互联网 / 免连线
 *   4. 程序放音乐 → 点停止 → 音乐真的停（isPlaying 变 false）
 * ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const URL_ = process.argv[2] || ('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : ''));
  }
}

(async () => {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

  console.log('打开 ' + URL_);
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.SimBoard, null, { timeout: 60000 });
  await page.waitForTimeout(1800);

  /* ---------- 1. 画笔卡片 ---------- */
  console.log('\n【1. 画笔卡片显示状态】');
  await page.evaluate(() => {
    const ZKB = window.ZKB;
    ZKB.SimBoard.setDevices(['pen', 'mqtt', 'radio', 'wifi', 'ble', 'ntp',
      'weather', 'asr', 'qrcode', 'dht']);
    ZKB.Stage.clear();
    ZKB.Stage.add('pen', 300, 300, true);
    ZKB.Stage.penSetSize(null, 12);
    ZKB.Stage.penSetColor(null, '#ff8800');
    ZKB.Stage.penDown();
    ZKB.SimBoard.refreshCards();
  });
  /* 卡片在「虚拟仿真」页签里才可见；不切过去宽度是 0 */
  await page.click('.mode-tab[data-mode="sim"]');
  await page.waitForTimeout(1000);

  const penUI = await page.evaluate(() => {
    const card = document.getElementById('card-pen');
    if (!card) return null;
    const sw = card.querySelector('#v-pen-swatch');
    const r = card.getBoundingClientRect();
    return {
      wide: card.className.indexOf('wide') >= 0,
      w: Math.round(r.width),
      swatchBg: sw ? getComputedStyle(sw).backgroundColor : '',
      hex: (card.querySelector('#v-pen-hex') || {}).textContent,
      size: (card.querySelector('#v-pen-size') || {}).textContent,
      down: (card.querySelector('#v-pen-down') || {}).textContent,
      holder: (card.querySelector('#v-pen-holder') || {}).textContent
    };
  });
  check('★ 画笔卡片在仿真区显示出来', !!penUI);
  check('★ 颜色块是当前笔色（#ff8800 → rgb(255,136,0)）',
    penUI && /255,\s*136,\s*0/.test(penUI.swatchBg), penUI && penUI.swatchBg);
  check('★ 粗细读数正确（12）', penUI && penUI.size === '12', penUI && penUI.size);
  check('★ 显示「落笔中」', penUI && penUI.down === '落笔中', penUI && penUI.down);
  check('★ 显示画笔跟随的元素', penUI && /画笔/.test(penUI.holder), penUI && penUI.holder);

  /* ---------- 2. MQTT 大卡片 ---------- */
  console.log('\n【2. MQTT 卡片更宽】');
  const widths = await page.evaluate(() => {
    const w = (id) => {
      const c = document.getElementById('card-' + id);
      return c ? Math.round(c.getBoundingClientRect().width) : 0;
    };
    return { mqtt: w('mqtt'), radio: w('radio'), pen: w('pen') };
  });
  check('★ MQTT 卡片宽度约为普通卡片的两倍',
    widths.mqtt > widths.radio * 1.6, JSON.stringify(widths));
  check('★ 画笔卡片也是宽卡片', widths.pen > widths.radio * 1.6, JSON.stringify(widths));

  const shot = path.join(ROOT, 'docs', 'shot-r61-cards.png');
  await page.screenshot({ path: shot });
  console.log('  已截图：' + shot);

  /* ---------- 3. 硬件连接文案 ---------- */
  console.log('\n【3. 硬件连接界面的免接线文案】');
  await page.evaluate(() => window.ZKB.WireLib.open());
  await page.waitForTimeout(1000);
  const tags = await page.evaluate(() => {
    const dock = document.getElementById('wl-dock');
    const out = {};
    ['radio', 'mqtt', 'ble', 'wifi', 'ntp', 'weather', 'asr', 'pen', 'qrcode', 'dht']
      .forEach((id) => {
        const p = dock.querySelector('.wl-part[data-dev="' + id + '"]');
        const t = p ? p.querySelector('.wl-port-tag') : null;
        out[id] = t ? t.textContent.trim() : null;
      });
    return out;
  });
  check('★ 无线广播 → 2.4G 无线', tags.radio === '2.4G 无线', tags.radio);
  check('★ MQTT → 互联网', tags.mqtt === '互联网', tags.mqtt);
  check('★ WiFi → 互联网', tags.wifi === '互联网', tags.wifi);
  check('★ 画笔 → 免连线', tags.pen === '免连线', tags.pen);
  check('★ 蓝牙 → 2.4G 蓝牙', tags.ble === '2.4G 蓝牙', tags.ble);
  check('★ 二维码 → 板载', tags.qrcode === '板载', tags.qrcode);
  check('★ 温湿度（有线）仍是「未连接」', tags.dht === '未连接' || tags.dht === null, tags.dht);

  const shot2 = path.join(ROOT, 'docs', 'shot-r61-wire.png');
  await page.screenshot({ path: shot2 });
  console.log('  已截图：' + shot2);
  await page.evaluate(() => window.ZKB.WireLib.close());
  await page.waitForTimeout(400);

  /* ---------- 4. 音乐：运行会播、停止会停 ---------- */
  console.log('\n【4. 运行放音乐，停止静音】');
  /* 上面为了验「有线设备仍显示未连接」加了温湿度，它没接线会拦住 ▶ 运行，
     这里先自动接线（真机上学生也是这么做的）。 */
  await page.evaluate(() => {
    if (window.ZKB.WireLib.autoConnectAll) window.ZKB.WireLib.autoConnectAll();
  });
  await page.waitForTimeout(500);
  const built = await page.evaluate(() => {
    const B = window.Blockly, ZKB = window.ZKB;
    const ws = B.getMainWorkspace();
    ws.clear();
    const song = (ZKB.MusicLib.list() || [])[0];
    const xml = '<xml xmlns="https://developers.google.com/blockly/xml">' +
      '<block type="zk_when_start" x="30" y="30"><next>' +
      '<block type="zk_music_play">' +
      '<field name="NAME">' + (song ? song.id : '') + '</field>' +
      '<field name="MODE">loop</field>' +
      '</block></next></block></xml>';
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    return song ? song.name : 'none';
  });
  await page.click('#btn-run');
  await page.waitForTimeout(1600);
  const playing = await page.evaluate(() => ({
    isPlaying: window.ZKB.MusicLib.isPlaying(),
    cur: window.ZKB.MusicLib.current()
  }));
  check('★ 点运行后音乐在播（' + built + '）', playing.isPlaying === true,
    JSON.stringify(playing));

  await page.click('#btn-stop');
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({
    isPlaying: window.ZKB.MusicLib.isPlaying(),
    running: window.ZKB.SimEngine.isRunning()
  }));
  check('★ 点停止后音乐停止', after.isPlaying === false, JSON.stringify(after));
  check('停止后仿真也已停止', after.running === false, JSON.stringify(after));

  const realErrs = errors.filter((e) => !/favicon|ResizeObserver|Autoplay/i.test(e));
  check('页面无脚本错误', realErrs.length === 0, realErrs.slice(0, 3).join(' | '));

  console.log('\n────────────────────────────────────────────────────');
  console.log('第六十一轮真浏览器：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('浏览器校验异常：', e);
  process.exit(2);
});
