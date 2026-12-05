/* ============================================================
 * browser-check-r58.js —— 真浏览器验证两个报障工程能正确载入
 *
 *   node tools/browser-check-r58.js [网址]
 *
 * 验的是「积木真的在画布上、内容对不对」，所以必须用真浏览器
 * （jsdom 没有 canvas，渲染态工作区建块会报错）。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const URL_ = process.argv[2] || 'https://hupeng.kicp.fun/index.html?bc=' + Date.now();
const FILES = [
  { name: '自动孵蛋箱2', path: 'D:/Downloads/自动孵蛋箱2.mxml' },
  { name: '制作光控灯2', path: 'D:/Downloads/制作光控灯2.mxml' },
];

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : '')); }
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

  console.log('打开 ' + URL_);
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.ZKB && window.ZKB.Project, null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  const ver = await page.evaluate(() => {
    const l = document.querySelector('link[href*="style.css"]');
    return l ? l.getAttribute('href') : '';
  });
  console.log('线上资源版本：' + ver + '\n');

  for (const f of FILES) {
    if (!fs.existsSync(f.path)) {
      console.log('○ ' + f.name + '：找不到文件，跳过');
      continue;
    }
    console.log('【' + f.name + '】');
    const r = await page.evaluate(async (xml) => {
      const B = window.Blockly, ZKB = window.ZKB;
      const data = ZKB.Project.parse(xml, 'x.mxml');
      const outXml = ZKB.Project.remapTypes(data.xml);
      const repaired = ZKB.Project.lastRepair ? ZKB.Project.lastRepair() : 0;
      const ws = B.getMainWorkspace();
      ws.clear();
      B.Xml.domToWorkspace(B.utils.xml.textToDom(outXml), ws);
      const blocks = ws.getAllBlocks(false);
      const texts = [];
      const heat = [];
      const dht = [];
      blocks.forEach((b) => {
        if (b.type === 'text') texts.push(b.getFieldValue('TEXT'));
        if (b.type === 'zk_heat') heat.push(String(b.getFieldValue('V')));
        if (b.type === 'zk_dht_val') dht.push(String(b.getFieldValue('K')));
      });
      return {
        types: blocks.map((b) => b.type),
        texts: texts,
        heat: heat,
        dht: dht,
        repaired: repaired,
        unknown: ZKB.Project.unknownTypes(outXml),
      };
    }, fs.readFileSync(f.path, 'utf8'));

    if (f.name === '自动孵蛋箱2') {
      check('★ else 分支的「加热元件 关」在画布上（V=0）',
        r.heat.indexOf('0') >= 0, r.heat.join(','));
      check('「加热元件 开」也在（V=1）', r.heat.indexOf('1') >= 0, r.heat.join(','));
      check('★「屏幕显示 关闭加热元件」在画布上',
        r.texts.indexOf('关闭加热元件') >= 0, r.texts.join('|'));
      check('★ 温度取值块在画布上（zk_dht_val K=t）', r.dht.indexOf('t') >= 0, r.dht.join(','));
      check('没有未知积木类型', r.unknown.length === 0, r.unknown.join(','));
    } else {
      check('★ 「刷新屏幕显示」块在画布上（zk_oled_show）',
        r.types.indexOf('zk_oled_show') >= 0,
        r.types.filter((t) => /oled/.test(t)).join(','));
      check('★ 没有变成默认的「屏幕显示」空块',
        r.types.filter((t) => t === 'zk_oled_text').length === 2,
        'zk_oled_text ×' + r.types.filter((t) => t === 'zk_oled_text').length);
      check('自动修复提示有计数（' + r.repaired + ' 个）', r.repaired === 2, r.repaired);
      check('没有未知积木类型', r.unknown.length === 0, r.unknown.join(','));
    }
    console.log('    积木 ' + r.types.length + ' 块：' + r.types.join(', ') + '\n');
  }

  const realErrors = errors.filter((e) => !/favicon|404/i.test(e));
  check('页面没有 JS 报错', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

  await browser.close();
  console.log('─'.repeat(52));
  console.log('真浏览器检查：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
