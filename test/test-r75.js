/* ============================================================
 * 第七十五轮测试：人体红外接线 / 旋钮矢量图 / SIoT 两种方式 / 控制黄色系
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 400) : ''));
  }
}
function section(t) { console.log('\n【' + t + '】'); }

(async () => {
  console.log('第七十五轮：人体红外接线 · 旋钮矢量图 · SIoT 两种方式 · 控制黄色系');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain',
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2400));

  const win = dom.window, B = win.Blockly, Z = win.ZKB, doc = win.document;
  const click = (id) => doc.getElementById(id).dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const wireSrc = fs.readFileSync(path.join(ROOT, 'js', 'wirelib.js'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(ROOT, 'js', 'board3d.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');

  /* ================= A. 人体红外接线 ================= */
  section('A. 人体红外（PIR）可连接拓展板');
  check('★ PIR 属于 3Pin IO 接口族', Z.WireLib.ifaceOf('pir') === 'io', Z.WireLib.ifaceOf('pir'));
  check('★ PIR 需要 3 根线', Z.WireLib.devicePins('pir') === 3, Z.WireLib.devicePins('pir'));
  const pirPorts = Z.WireLib.portsForDevice('pir').map(p => p.pin);
  check('★ 推荐接口含 P15（并给 P14 / P13 备选）',
    pirPorts.indexOf('P15') >= 0 && pirPorts.indexOf('P14') >= 0 && pirPorts.indexOf('P13') >= 0,
    JSON.stringify(pirPorts));
  check('★ 校验函数不再把 PIR 当免接线设备',
    Z.WireLib.checkMatch('pir', 'P15') === null, Z.WireLib.checkMatch('pir', 'P15'));
  check('★ 接到 I2C / M 口仍给出不匹配提示',
    !!Z.WireLib.checkMatch('pir', 'I2C_5V') && !!Z.WireLib.checkMatch('pir', 'M1'));
  check('★ 接线表源码含 pir 三项定义',
    /pir: 'io'/.test(wireSrc) && /pir: 3/.test(wireSrc) && /pir: \['P15'/.test(wireSrc));
  check('★ 右键菜单把 P15 标为推荐',
    (Z.WireLib.menuPortsFor('pir').filter(x => x.key === 'P15' && x.rec).length === 1),
    JSON.stringify(Z.WireLib.menuPortsFor('pir').slice(0, 4)));
  check('★ 设备清单里 PIR 默认引脚就是 P15',
    /id: 'pir', name: '人体红外'/.test(fs.readFileSync(path.join(ROOT, 'js', 'devices.js'), 'utf8')));

  /* ================= B. 旋钮矢量图 ================= */
  section('B. 旋钮电位器矢量图');
  check('★ board3d 注册了 MODELS.knob', !!(Z.devMeta3D && Z.devMeta3D.knob),
    Object.keys(Z.devMeta3D || {}).slice(0, 5).join(','));
  const knobSvg = Z.devMeta3D && Z.devMeta3D.knob && Z.devMeta3D.knob.thumb ? Z.devMeta3D.knob.thumb() : '';
  check('★ 缩略图是内联 SVG（不是 CSS 拼装）',
    /<svg/.test(knobSvg) && /viewBox="0 0 64 58"/.test(knobSvg), knobSvg.slice(0, 90));
  check('★ 含旋钮刻度 / 指针 / 引脚标注',
    /stroke="#c9d2dc"/.test(knobSvg) && /x2="26\.4"/.test(knobSvg) &&
    /S \/ AO/.test(knobSvg) && />G</.test(knobSvg) && />V</.test(knobSvg));
  check('★ 使用通用矢量容器 .m3d-vec',
    /return vec\(/.test(boardSrc) && /\.m3d-vec/.test(css));
  check('★ 硬件连接面板会优先用 devMeta3D 的矢量图',
    /ZKB\.devMeta3D && ZKB\.devMeta3D\[id\]/.test(wireSrc));
  /* 真正在 jsdom 里渲染一次 */
  click('btn-wire-lib');
  Z.SimBoard.setDevices(['knob']);
  Z.WireLib.render();
  await new Promise(r => setTimeout(r, 250));
  const knobCard = doc.querySelector('.wl-part[data-dev="knob"]');
  check('★ 面板里旋钮卡片渲染出矢量 SVG',
    !!knobCard && !!knobCard.querySelector('svg') &&
    !!knobCard.querySelector('.m3d-vec'),
    knobCard ? knobCard.innerHTML.slice(0, 120) : '无卡片');

  /* ================= C. 掌控IOT 悬浮窗（第八十轮改版） ================= */
  section('C. 掌控IOT：友情链接 / 去掉本地版 / 只填帐号密码');
  /* R80：掌控IOT（在线版）移到窗口最下方，改成友情链接 */
  check('★ 底部友情链接指向掌控IOT 在线版',
    /class="iot-foot"/.test(html) &&
    /href="https:\/\/iot\.mpython\.cn\/"/.test(html) &&
    /掌控IOT（在线版）/.test(html) &&
    html.indexOf('class="iot-foot"') > html.indexOf('class="iot-main"'));
  check('★ 本地版 SIoT_V2_Win_2618 与网盘提取码已移除',
    html.indexOf('SIoT_V2_Win_2618') < 0 &&
    html.indexOf('pan.baidu.com') < 0 &&
    !doc.getElementById('siot-code') && !doc.getElementById('siot-code-copy'));
  check('★ 帮助链接指向 iot.mpython.cn/help?type=2',
    /href="https:\/\/iot\.mpython\.cn\/help\?type=2"/.test(html));
  check('★ 悬浮窗：无模糊背景、默认置顶、可拖动',
    /#siot-mask\{[\s\S]{0,260}?backdrop-filter:none/.test(css) &&
    /#siot-mask\{[\s\S]{0,260}?z-index:2147483000/.test(css) &&
    /\.iot-head\{[\s\S]{0,220}?cursor:move/.test(css));
  click('btn-siot');
  check('★ 弹窗仍能打开且默认显示登陆页',
    !doc.getElementById('siot-mask').classList.contains('hidden') &&
    !doc.querySelector('.iot-view[data-iot-view="login"]').classList.contains('hidden'));
  /* 服务器 IP / 客户端 ID 仍在 DOM（兼容旧工程），但界面不再显示 */
  check('★ 登录只见帐号 + 密码',
    ['siot-user', 'siot-pwd'].every(id => {
      const e = doc.getElementById(id);
      return e && e.type !== 'hidden' && !e.parentElement.classList.contains('hidden');
    }) &&
    ['siot-server', 'siot-client'].every(id => {
      const e = doc.getElementById(id);
      return e && e.parentElement.classList.contains('hidden');
    }));
  click('siot-login');
  check('★ 登陆仍可用', Z.SIoTConfig.get().loggedIn === true,
    JSON.stringify({ loggedIn: Z.SIoTConfig.get().loggedIn }));
  Z.SIoTConfig.close();

  /* ================= D. 控制黄色系 ================= */
  section('D. 控制分类黄色系');
  check('★ 控制 / 事件 / 循环配色为黄色梯度',
    Z.COLORS.control === '#f5ad21' && Z.COLORS.event === '#f5ad21' &&
    Z.COLORS.control_loop === '#f5ad21',
    [Z.COLORS.control, Z.COLORS.event, Z.COLORS.control_loop].join(' '));
  const ws = new B.Workspace();
  const colorOf = (t) => {
    try { const b = ws.newBlock(t); const c = b.getColour(); b.dispose(); return c; }
    catch (e) { return 'ERR:' + e.message; }
  };
  const yellows = ['controls_if', 'controls_ifelse', 'controls_flow_statements'];
  const amber = ['controls_repeat_ext', 'controls_repeat', 'controls_whileUntil', 'controls_for', 'controls_forEach'];
  check('★ 内置「如果 / 否则 / 跳出循环」改为金黄',
    yellows.every(t => colorOf(t) === '#f5ad21'),
    yellows.map(t => t + '=' + colorOf(t)).join(' '));
  check('★ 内置循环改为琥珀黄',
    amber.every(t => colorOf(t) === '#f5ad21'),
    amber.map(t => t + '=' + colorOf(t)).join(' '));
  check('★ 自建控制积木同为黄色系',
    colorOf('zk_wait_sec') === '#f5ad21' && colorOf('zk_when_run') === '#f5ad21' &&
    colorOf('controls_forever') === '#f5ad21',
    ['zk_wait_sec', 'zk_when_run', 'controls_forever'].map(t => t + '=' + colorOf(t)).join(' '));
  check('★ 控制分类标签颜色取自 C.control',
    /cat\('控制', C\.control,/.test(fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8')));

  /* ================= E. 回归 ================= */
  section('E. 前几轮功能未受影响');
  check('★ R74 MQTT 订阅 5 主题与打印积木仍在',
    /MQTT_SUB_MAX = 5/.test(fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8')) &&
    !!B.Blocks.zk_mqtt_print);
  check('★ R74 SIoT 消息监控仍在', !!doc.getElementById('siot-mon-rows') && !!doc.getElementById('siot-mon-export'));
  check('★ R73 ML5 / R72 摄像头积木仍在',
    !!B.Blocks.zk_ml5_cam_show && !!B.Blocks.zk_when_run);
  check('★ R74 六款矢量图仍在',
    ['rain', 'water', 'tds', 'oxygen', 'activeBuzzer', 'ml5'].every(k => !!(Z.devMeta3D && Z.devMeta3D[k])));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
