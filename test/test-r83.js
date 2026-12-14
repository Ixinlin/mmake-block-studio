/* ============================================================
 * 第八十三轮测试：MQTT 按钮区分 / 示例7移除 / 启动帽子 / 配色统一
 *                Mmake 品牌 / 赞赏与公众号弹窗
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
  console.log('第八十三轮：MQTT 按钮 / 示例 / 黄色统一 / Mmake 品牌与赞赏');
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

  const win = dom.window, B = win.Blockly, Z = win.ZKB, doc = win.document;
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(ROOT, 'js', 'sim-board.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const q = (sel) => doc.querySelector(sel);
  const qa = (sel) => Array.prototype.slice.call(doc.querySelectorAll(sel));

  /* ================= A. MQTT 两个按钮 ================= */
  section('A. MQTT 卡片：发送消息与模拟下发方向区分');
  Z.SimBoard.setDevices(['mqtt']);
  const card = doc.getElementById('card-mqtt');
  check('★ 两个按钮文案已区分方向',
    q('#mqtt-publish').textContent === '▶ 发送消息' &&
    q('#mqtt-inject').textContent === '↓ 模拟下发');
  check('★ 卡片有方向说明文字',
    /本板发布，同主题订阅者/.test(card.textContent) &&
    /外部服务器推一条消息给本板/.test(card.textContent) &&
    /方向相反，不会重复/.test(card.textContent));
  check('★ 发送消息调 mqttPub、模拟下发调 injectMqtt（方向相反）',
    /id="mqtt-publish"/.test(boardSrc) && /rt\.mqttPub\(topic, msg\)/.test(boardSrc) &&
    /id="mqtt-inject"/.test(boardSrc) && /injectMqtt\(topic, msg, 'manual'\)/.test(boardSrc));

  /* ================= B. 示例7移除 ================= */
  section('B. 入门示例去掉 MQTT 物联灯');
  check('★ 入门示例 8 个且不再有「⑦ MQTT 物联灯」',
    Z.EXAMPLES.length === 8 &&
    !Z.EXAMPLES.some(e => /MQTT 物联灯/.test(e.name)) &&
    Z.EXAMPLES.some(e => /⑦ 天气播报站/.test(e.name)),
    Z.EXAMPLES.map(e => e.name).join(' / '));
  check('★ 菜单为 12 项 / 3 分组',
    qa('#examples-menu .menu-item[data-i]').length === 12 &&
    qa('#examples-menu .menu-head').length === 3);
  check('★ MQTT 物联灯收发两个独立示例仍在',
    Z.MQTT_EXAMPLES.length === 2);

  /* ================= C. 四个示例启动帽子 ================= */
  section('C. 掌控IOT / MQTT 物联灯示例都从启动开始初始化');
  const iotEx = Z.IOT_EXAMPLES, mqttEx = Z.MQTT_EXAMPLES;
  check('★ 掌控IOT 两示例都含「当掌控板启动时」+ 平台初始化',
    iotEx.every(e => /<block type="zk_when_start"/.test(e.xml) &&
      /<block type="zk_iot_setup"/.test(e.xml) &&
      /<block type="zk_iot_connect"/.test(e.xml)));
  check('★ MQTT 物联灯两示例都含「当掌控板启动时」+ MQTT 初始化参数',
    mqttEx.every(e => /<block type="zk_when_start"/.test(e.xml) &&
      /<block type="zk_siot_init"/.test(e.xml) &&
      /<block type="zk_mqtt_do_connect"/.test(e.xml)));
  {
    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(iotEx[1].xml), ws);
    const types = ws.getAllBlocks(false).map(b => b.type);
    check('★ 掌控IOT 接收示例可解析（启动+平台+订阅+接收）',
      types.indexOf('zk_when_start') >= 0 && types.indexOf('zk_iot_setup') >= 0 &&
      types.indexOf('zk_iot_received') >= 0, JSON.stringify(types));
    check('★ 启动程序体生成正确（仿真 / 真机）',
      /S\.task\(/.test(Z.genSim(ws)) && /mqtt = MQTTClient|iot\(/.test(Z.genPython(ws)));
  }
  {
    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(mqttEx[1].xml), ws);
    const types = ws.getAllBlocks(false).map(b => b.type);
    check('★ MQTT 接收示例可解析（启动+初始化+连接+订阅+点灯）',
      types.indexOf('zk_when_start') >= 0 && types.indexOf('zk_siot_init') >= 0 &&
      types.indexOf('zk_mqtt_sub') >= 0 && types.indexOf('zk_rgb_one') >= 0,
      JSON.stringify(types));
  }

  /* ================= D. 配色统一 ================= */
  section('D. 控制与掌控板事件积木统一黄色');
  check('★ 事件 / 控制 / 循环三种色值完全一致',
    Z.COLORS.event === '#f5ad21' && Z.COLORS.control === '#f5ad21' &&
    Z.COLORS.control_loop === '#f5ad21',
    JSON.stringify({ e: Z.COLORS.event, c: Z.COLORS.control, l: Z.COLORS.control_loop }));
  check('★ 掌控板事件组的 6 块都是同一黄色', (function () {
    const ws = new B.Workspace();
    return ['zk_when_start', 'zk_when_btn', 'zk_when_touch', 'zk_when_shake',
      'zk_is_btn', 'zk_is_touch'].every(t => {
        const b = ws.newBlock(t);
        const ok = b.getColour() === '#f5ad21';
        b.dispose();
        return ok;
      });
  })());
  check('★ 内置控制 / 循环积木也统一为金黄', (function () {
    const ws = new B.Workspace();
    return ['controls_if', 'controls_repeat_ext', 'controls_forever'].every(t => {
      const b = ws.newBlock(t);
      if (b.initSvg) b.initSvg();
      const ok = b.getColour() === '#f5ad21';
      b.dispose();
      return ok;
    });
  })());

  /* ================= E. 品牌与右下角 ================= */
  section('E. Mmake 品牌 / 赞赏与公众号弹窗');
  check('★ 品牌文字改为 Mmake图形化编程 + 新 logo',
    /Mmake图形化编程/.test(q('.brand-text strong').textContent) &&
    /assets\/Mmake\.png/.test(q('.brand img').getAttribute('src')) &&
    fs.existsSync(path.join(ROOT, 'assets', 'Mmake.png')));
  check('★ 反馈链接与弹窗已移除，Make+ 改成赞赏',
    html.indexOf('fb-mask') < 0 && !doc.getElementById('fb-mask') &&
    html.indexOf('意见反馈') < 0 && html.indexOf('txc.qq.com') < 0 &&
    !/Make\+/.test(q('#status-right').textContent) &&
    /赞赏/.test(q('#status-right').textContent) &&
    /bindRewardOfficial/.test(appSrc));
  check('★ 版权 / 公众号文字 / 邮箱保留',
    /版权©心灵同学/.test(q('#status-right').textContent) &&
    /微信公众号:i心灵空间/.test(q('#status-right').textContent) &&
    /2477938069@qq\.com/.test(q('#status-right').textContent));
  const rm = doc.getElementById('reward-mask'), om = doc.getElementById('official-mask');
  check('★ 赞赏弹窗含微信收款码与指定提示',
    !!rm && rm.classList.contains('hidden') &&
    /wechat-pay-qrcode\.png/.test(rm.innerHTML) &&
    /所有赞赏金额将用于网页维护和开发，感谢支持！/.test(rm.textContent));
  check('★ 公众号弹窗含二维码与引导文字',
    !!om && om.classList.contains('hidden') &&
    /wechat-official-qrcode\.jpg/.test(om.innerHTML) &&
    /关注公众号|i心灵空间/.test(om.textContent));
  check('★ 两个二维码图片随发布目录一起拷贝',
    /copyDir\('assets'\)/.test(fs.readFileSync(path.join(ROOT, 'tools', 'build-publish.js'), 'utf8')) &&
    fs.existsSync(path.join(ROOT, 'assets', 'wechat-pay-qrcode.png')) &&
    fs.existsSync(path.join(ROOT, 'assets', 'wechat-official-qrcode.jpg')));
  click('btn-reward');
  check('★ 点「赞赏」弹窗出现', !rm.classList.contains('hidden'));
  click('reward-close');
  check('★ 关闭赞赏弹窗', rm.classList.contains('hidden'));
  click('btn-official');
  check('★ 点公众号文字弹窗出现', !om.classList.contains('hidden'));
  click('official-close');
  check('★ 关闭公众号弹窗', om.classList.contains('hidden'));
  check('★ 赞赏/公众号弹窗定位在右下角',
    /#reward-mask, #official-mask\{[\s\S]{0,140}?right:18px; bottom:34px/.test(css));

  /* ================= F. 回归 ================= */
  section('F. 前几轮功能未受影响');
  check('★ 掌控IOT 悬浮窗导航与缩放仍在',
    !!doc.getElementById('iot-navbar') && !!doc.getElementById('iot-resize'));
  check('★ MQTT 主题删除与发送消息按钮仍在',
    !!doc.getElementById('mqtt-topic-del') && !!doc.getElementById('mqtt-publish'));
  check('★ 掌控IOT 平台积木仍注册', !!B.Blocks.zk_iot_setup && !!B.Blocks.zk_iot_received);

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
