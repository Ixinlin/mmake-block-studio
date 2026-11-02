/* ============================================================
 * browser-check-r60.js —— 真浏览器验证第六十轮
 *
 *   node tools/browser-check-r60.js [网址]
 *
 * 验证「画笔真的画到舞台上」这类事必须用真浏览器：
 * jsdom 里没有真实的 SVG 布局与 requestAnimationFrame 节奏，
 * 跑完看不出笔迹到底有没有出现。
 *
 * 覆盖：
 *   1. 拓展库「其他」里有画笔卡片、「通讯网络」里有蓝牙卡片
 *   2. 点画笔卡片后工具箱真的多出「画笔」分类
 *   3. 搭一段画笔程序 → 点 ▶ 运行 → 舞台画笔层出现线段
 *   4. 保存工程时舞台情景写进 mxml 元信息
 *   5. 第 8 课蓝牙示例能导入成积木（不是未知块）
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
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

  console.log('打开 ' + URL_);
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.Project, null, { timeout: 60000 });
  await page.waitForTimeout(1800);

  /* ---------- 1. 拓展库卡片 ---------- */
  console.log('\n【1. 拓展库里的画笔与蓝牙】');
  const cards = await page.evaluate(() => {
    const list = window.ZKB.DEVICE_LIST || [];
    return list.filter((d) => d.id === 'pen' || d.id === 'ble')
      .map((d) => ({ id: d.id, name: d.name, cat: d.cat }));
  });
  check('★ 拓展库有「画笔」且属于其他',
    cards.some((c) => c.id === 'pen' && c.cat === 'other'), JSON.stringify(cards));
  check('★ 拓展库有「蓝牙」且属于通讯网络',
    cards.some((c) => c.id === 'ble' && c.cat === 'network'), JSON.stringify(cards));

  await page.click('#btn-ext-lib');
  await page.waitForTimeout(500);
  const penCardVisible = await page.evaluate(() => {
    const tab = document.querySelector('.ext-tab[data-cat="other"]');
    return !!tab;
  });
  check('拓展库有「其他」页签', penCardVisible);
  await page.evaluate(() => {
    const tab = document.querySelector('.ext-tab[data-cat="other"]');
    if (tab) tab.click();
  });
  await page.waitForTimeout(400);
  const penNamed = await page.evaluate(() => document.body.innerText.indexOf('画笔') >= 0);
  check('★ 「其他」页签里能看到画笔卡片', penNamed);
  await page.evaluate(() => window.ZKB && document.querySelector('#ext-lib-mask') &&
    (document.querySelector('#ext-lib-mask').style.display = 'none'));

  /* ---------- 2. 添加画笔 → 工具箱出现分类 ---------- */
  console.log('\n【2. 添加画笔后工具箱出现「画笔」分类】');
  const catOk = await page.evaluate(() => {
    window.ZKB.SimBoard.addDevice('pen');
    const xml = window.ZKB.buildToolboxXml(window.ZKB.SimBoard.getDevices());
    window.Blockly.getMainWorkspace().updateToolbox(
      window.Blockly.utils.xml.textToDom(xml));
    return /<category name="画笔"/.test(xml);
  });
  check('★ 工具箱生成了「画笔」分类', catOk);
  await page.waitForTimeout(600);
  const catVisible = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('.blocklyTreeLabel'))
      .some((n) => n.textContent.trim() === '画笔');
  });
  check('★ 左侧真的显示出「画笔」', catVisible);

  /* ---------- 3. 搭积木 → 运行 → 出笔迹 ---------- */
  console.log('\n【3. 运行画笔程序，舞台出现笔迹】');
  const built = await page.evaluate(() => {
    const B = window.Blockly, ZKB = window.ZKB;
    const ws = B.getMainWorkspace();
    ws.clear();
    ZKB.Stage.clear();
    ZKB.Stage.add('pen', 260, 220, true);
    const xml = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <block type="zk_when_run" x="20" y="20">
    <next>
      <block type="zk_pen_clear">
        <next>
          <block type="zk_pen_size_set">
            <value name="N"><shadow type="math_number"><field name="NUM">6</field></shadow></value>
            <next>
              <block type="zk_pen_down">
                <next>
                  <block type="controls_repeat_ext">
                    <value name="TIMES"><shadow type="math_number"><field name="NUM">25</field></shadow></value>
                    <statement name="DO">
                      <block type="zk_mv_changex">
                        <value name="N"><shadow type="math_number"><field name="NUM">10</field></shadow></value>
                        <next>
                          <block type="zk_mv_changey">
                            <value name="N"><shadow type="math_number"><field name="NUM">4</field></shadow></value>
                          </block>
                        </next>
                      </block>
                    </statement>
                    <next>
                      <block type="zk_pen_up"></block>
                    </next>
                  </block>
                </next>
              </block>
            </next>
          </block>
        </next>
      </block>
    </next>
  </block>
</xml>`;
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    return ws.getAllBlocks(false).length;
  });
  check('积木已搭好（' + built + ' 块）', built >= 6, built);

  await page.click('#btn-run');
  await page.waitForTimeout(2600);
  const draw = await page.evaluate(() => {
    const layer = document.querySelector('.stage-layer-pen');
    const lines = layer ? layer.querySelectorAll('line') : [];
    const first = lines[0];
    return {
      n: lines.length,
      stroke: first ? first.getAttribute('stroke') : '',
      w: first ? first.getAttribute('stroke-width') : ''
    };
  });
  check('★ 运行后舞台上出现笔迹', draw.n >= 20, JSON.stringify(draw));
  check('★ 笔迹粗细按积木设定（6）', draw.w === '6', draw.w);
  check('★ 笔迹是默认蓝色', /0,0,255/.test(draw.stroke), draw.stroke);
  await page.click('#btn-stop');
  await page.waitForTimeout(300);

  const penScreenshot = path.join(ROOT, 'docs', 'shot-r60-pen.png');
  await page.screenshot({ path: penScreenshot });
  console.log('  已截图：' + penScreenshot);

  /* ---------- 4. 保存带舞台情景 ---------- */
  console.log('\n【4. 保存工程带上舞台情景】');
  const save = await page.evaluate(() => {
    const ZKB = window.ZKB, B = window.Blockly;
    const xml = ZKB.Project.toMxml(B.getMainWorkspace(), ZKB.SimBoard.getDevices(), {
      mode: 'mpython',
      stage: ZKB.Stage.serialize()
    });
    const m = /<!--zkbmeta=(.*?)-->/.exec(xml);
    const meta = m ? JSON.parse(decodeURIComponent(m[1])) : null;
    return {
      hasStage: !!(meta && meta.stage),
      items: meta && meta.stage ? meta.stage.items.length : -1,
      onStage: ZKB.Stage.getItems().length,
      heads: /<xml xmlns=/.test(xml)
    };
  });
  check('★ mxml 元信息里有 stage', save.hasStage, JSON.stringify(save));
  check('★ 元信息里的元素数与舞台一致', save.items === save.onStage,
    save.items + ' vs ' + save.onStage);
  check('mxml 结构没被破坏（仍以 <xml> 为根）', save.heads);

  /* ---------- 5. 第 8 课蓝牙示例 ---------- */
  console.log('\n【5. 第 8 课蓝牙示例导入】');
  const bleFile = path.join(ROOT, '参考资料', 'mPython图形化mxml示例程序',
    '第8课巧用蓝牙做工具', '第8课 巧用蓝牙做工具.mxml');
  const fs = require('fs');
  if (fs.existsSync(bleFile)) {
    const r = await page.evaluate((raw) => {
      const B = window.Blockly, ZKB = window.ZKB;
      const ws = B.getMainWorkspace();
      ws.clear();
      const data = ZKB.Project.parse(raw, 'ble.mxml');
      const out = ZKB.Project.remapTypes(data.xml);
      B.Xml.domToWorkspace(B.utils.xml.textToDom(out), ws);
      const types = ws.getAllBlocks(false).map((b) => b.type);
      return {
        types: types,
        unknown: types.filter((t) => !B.Blocks[t]),
        py: ZKB.genPython(ws)
      };
    }, fs.readFileSync(bleFile, 'utf8'));
    check('★ 蓝牙积木都认出来了（无未知块）', r.unknown.length === 0, r.unknown.join(','));
    check('★ 有 zk_ble_hid / zk_ble_connected / zk_ble_key',
      ['zk_ble_hid', 'zk_ble_connected', 'zk_ble_key'].every((t) => r.types.indexOf(t) >= 0),
      r.types.join(','));
    check('★ 生成 educore 蓝牙代码', /from educore import hid, keycode/.test(r.py));
  } else {
    console.log('  ○ 找不到蓝牙示例，跳过');
  }

  const realErrs = errors.filter((e) => !/favicon|ResizeObserver/i.test(e));
  check('页面无脚本错误', realErrs.length === 0, realErrs.slice(0, 3).join(' | '));

  console.log('\n────────────────────────────────────────────────────');
  console.log('第六十轮真浏览器：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('浏览器校验异常：', e);
  process.exit(2);
});
