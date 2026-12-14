/* ============================================================
 * 第六十一轮测试：画笔状态卡片 / MQTT 大卡片 / 免接线文案 / 停止时静音
 *
 * 用户需求：
 *   1. 虚拟仿真里，画笔设备要显示当前状态（颜色、粗细……）
 *   2. MQTT 卡片换成大一点的卡片
 *   3. 硬件连接界面里 无线广播/MQTT/蓝牙/WiFi/NTP/天气/语音识别/画笔
 *      下方不再写「未连接」，改成 2.4G / 互联网 / 免连线 这类说明
 *   4. 点「运行」按程序播放音乐，点「停止」音乐要停
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');

let pass = 0, fail = 0, skipped = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 400) : ''));
  }
}
function skip(name, why) { skipped++; console.log('  ○ ' + name + '（跳过：' + why + '）'); }
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第六十一轮：画笔状态 / MQTT 大卡 / 免接线文案 / 停止静音');

  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': {
        '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
      }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise((r) => server.listen(0, r));
  const vc = new VirtualConsole();
  const errs = [];
  vc.on('jsdomError', (e) => errs.push(String(e && e.message)));
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
  });
  const win = dom.window;
  await new Promise((r) => setTimeout(r, 2600));
  const B = win.Blockly, ZKB = win.ZKB, doc = win.document;

  /* ================= A. 画笔状态 ================= */
  section('A. 画笔的实时状态');
  const st = ZKB.Stage;
  st.clear();
  const pen = st.add('pen', 300, 300, true);

  let info = st.penInfo();
  check('★ 画笔状态可读（粗细 / 颜色 / 落笔）',
    info && info.size >= 1 && /^#[0-9a-f]{6}$/i.test(info.hex) && info.down === false,
    JSON.stringify(info));
  check('默认笔色是纯蓝（Scratch 默认 HSV 240）', info.hex.toLowerCase() === '#0000ff', info.hex);
  check('默认粗细为 1', info.size === 1, info.size);

  st.penSetSize(null, 9);
  st.penSetColor(null, '#ff8800');
  st.penDown();
  info = st.penInfo();
  check('★ 改色改粗后状态同步', info.size === 9 && info.hex.toLowerCase() === '#ff8800' && info.down,
    JSON.stringify(info));
  check('能报出画笔跟随的元素名', info.holder === '画笔', info.holder);
  st.penUp();

  /* 卡片渲染 */
  section('B. 仿真里的画笔卡片');
  check('★ 画笔属于「其他」设备且免接线',
    ZKB.deviceMeta('pen').cat === 'other' && ZKB.WireLib.requiresConnection('pen') === false);

  const SB = ZKB.SimBoard;
  SB.addDevice('pen');
  await new Promise((r) => setTimeout(r, 500));
  const card = doc.getElementById('card-pen');
  check('★ 画笔卡片渲染出来了', !!card);
  check('★ 卡片是宽卡片（两格）', card && card.className.indexOf('wide') >= 0, card && card.className);
  check('★ 卡片有色块', !!doc.getElementById('v-pen-swatch'));
  check('★ 卡片有颜色 / 粗细 / 状态三行读数',
    !!doc.getElementById('v-pen-hex') && !!doc.getElementById('v-pen-size') &&
    !!doc.getElementById('v-pen-down'));
  check('★ 卡片有「全部擦除」按钮', !!doc.getElementById('pen-clear'));

  /* 刷新后数值应与画笔一致 */
  ZKB.SimBoard.refreshCards();
  await new Promise((r) => setTimeout(r, 200));
  check('★ 卡片显示的粗细与画笔一致（9）',
    doc.getElementById('v-pen-size').textContent === '9',
    doc.getElementById('v-pen-size').textContent);
  check('★ 卡片显示的颜色与画笔一致（#ff8800）',
    doc.getElementById('v-pen-hex').textContent.toLowerCase() === '#ff8800',
    doc.getElementById('v-pen-hex').textContent);

  /* 全部擦除按钮 */
  st.penDown();
  st.moveItem(pen.uid, 360, 340);
  const penLayer = doc.querySelector('.stage-layer-pen');
  check('画一笔后画笔层有内容', penLayer.querySelectorAll('line').length > 0);
  doc.getElementById('pen-clear').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 150));
  check('★ 点卡片上的「全部擦除」能清空笔迹', penLayer.querySelectorAll('line').length === 0);
  st.penUp();

  /* ================= C. MQTT 大卡片 ================= */
  section('C. MQTT 用大卡片');
  SB.addDevice('mqtt');
  await new Promise((r) => setTimeout(r, 500));
  const mq = doc.getElementById('card-mqtt');
  check('★ MQTT 卡片存在', !!mq);
  check('★ MQTT 卡片是宽卡片（grid-column: span 2）',
    mq && mq.className.indexOf('wide') >= 0, mq && mq.className);
  /* 第八十轮：按需求去掉「真实服务器 / 虚拟通道」按钮与地址文本框，
     卡片只保留虚拟仿真用的四个按钮。 */
  check('MQTT 卡片去掉真实/虚拟通道按钮，保留仿真控制按钮',
    !doc.getElementById('mqtt-real') && !doc.getElementById('mqtt-virtual') &&
    !doc.getElementById('mqtt-ws') &&
    ['mqtt-inject', 'mqtt-connect', 'mqtt-disconnect', 'mqtt-clear']
      .every(id => !!doc.getElementById(id)));

  /* ================= D. 硬件连接界面文案 ================= */
  section('D. 免接线设备不再显示「未连接」');
  ZKB.WireLib.open();
  await new Promise((r) => setTimeout(r, 700));
  const dock = doc.getElementById('wl-dock');
  const partText = function (id) {
    const part = dock.querySelector('.wl-part[data-dev="' + id + '"]');
    if (!part) return null;
    const tag = part.querySelector('.wl-port-tag');
    return tag ? tag.textContent.trim() : '';
  };
  const expect = {
    radio: '2.4G 无线', ble: '2.4G 蓝牙', wifi: '互联网', mqtt: '互联网',
    ntp: '互联网', weather: '互联网', asr: '互联网', pen: '免连线',
    qrcode: '板载'
  };
  Object.keys(expect).forEach((id) => {
    if (!SB.hasDevice(id)) SB.addDevice(id);
  });
  await new Promise((r) => setTimeout(r, 900));
  ZKB.WireLib.render ? ZKB.WireLib.render() : null;
  await new Promise((r) => setTimeout(r, 500));
  let bad = [];
  Object.keys(expect).forEach((id) => {
    const t = partText(id);
    if (t !== expect[id]) bad.push(id + '=' + t);
  });
  check('★ 无线 / 板载设备标签是协议说明而不是「未连接」', bad.length === 0, bad.join(' | '));
  check('★「无线广播」标成 2.4G', partText('radio') === '2.4G 无线', partText('radio'));
  check('★「画笔」标成免连线', partText('pen') === '免连线', partText('pen'));
  check('★ 有线的设备仍然是「未连接」', (function () {
    if (!SB.hasDevice('dht')) SB.addDevice('dht');
    ZKB.WireLib.render && ZKB.WireLib.render();
    const t = partText('dht');
    return t === null || t === '未连接';
  })());
  /* 顶部统计也不能再把「无线设备」算成没接线 */
  const stat = (doc.getElementById('wl-stat') || {}).textContent || '';
  check('★ 统计里单列「免接线」数量', /免接线\s*\d+\s*个/.test(stat), stat);
  check('★ 不再笼统提示「未连接的硬件不会工作」',
    stat.indexOf('未连接的硬件不会工作') < 0, stat);

  ZKB.WireLib.close();

  /* ================= E. 音乐与停止 ================= */
  section('E. 点「运行」按程序播放，点「停止」静音');
  const calls = [];
  const prevStop = ZKB.MusicLib.stop;
  ZKB.MusicLib.stop = function () { calls.push('stop'); };
  const prevPlay = ZKB.MusicLib.play;
  ZKB.MusicLib.play = function (id, mode) { calls.push('play:' + id + ':' + mode); return true; };

  /* ⚠ 用 headless 工作区：jsdom 里渲染态工作区建块会因为拿不到字体测量而崩
     （Blockly 的 getFastTextWidth 需要真实布局），这里只验代码生成与播放调用。 */
  const ws = new B.Workspace();
  /* 曲目下拉的取值来自音乐库，写死一个不存在的 id 会被下拉回退到第一首，
     这里取库里的第一首真实 id。 */
  const firstSong = (ZKB.MusicLib.list() || [])[0];
  const songId = firstSong ? firstSong.id : 'none';
  const xml = '<xml xmlns="https://developers.google.com/blockly/xml">' +
    '<block type="zk_when_start" x="20" y="20"><next>' +
    '<block type="zk_music_play">' +
    '<field name="NAME">' + songId + '</field><field name="MODE">once</field>' +
    '</block></next></block></xml>';
  B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);

  ZKB.SimEngine.run(ws);
  await new Promise((r) => setTimeout(r, 600));
  check('★ 运行前会先停掉残留音乐（避免两首叠着响）', calls.indexOf('stop') === 0, calls.join(','));
  check('★ 运行后按编程区播放（调用 MusicLib.play 且曲目正确）',
    calls.some((c) => c.indexOf('play:' + songId) === 0), calls.join(',') + ' / 期望 ' + songId);

  calls.length = 0;
  ZKB.SimEngine.stop();
  await new Promise((r) => setTimeout(r, 200));
  check('★ 点「停止」会调用 MusicLib.stop（音乐真的停）',
    calls.indexOf('stop') >= 0, calls.join(','));

  ZKB.MusicLib.stop = prevStop;
  ZKB.MusicLib.play = prevPlay;

  /* ================= 汇总 ================= */
  const realErrs = errs.filter((e) => !/Not implemented|css|stylesheet|play\(\)/i.test(e));
  if (realErrs.length) {
    console.log('\n页面脚本错误：');
    realErrs.slice(0, 5).forEach((e) => console.log('  ! ' + e.slice(0, 200)));
  }
  check('页面加载无脚本错误', realErrs.length === 0, realErrs.slice(0, 3).join(' | '));

  console.log('\n────────────────────────────────────────────────────');
  console.log('第六十一轮：通过 ' + pass + ' 项，失败 ' + fail + ' 项' +
    (skipped ? '，跳过 ' + skipped + ' 项' : ''));
  server.close();
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('测试自身异常：', e);
  process.exit(2);
});
