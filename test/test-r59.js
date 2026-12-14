/* ============================================================
 * 第五十九轮测试：一个官方类型被两种本项目积木共用，导入时分不清
 *
 * 用户报障：「温湿度传感器的 温度（℃）」打开变成了「温湿度传感器：测量一次」。
 *
 * 根因：mPython 官方有些积木「身兼两职」，靠参数区分：
 *   hunan_mpython_dh11_hum_tem
 *     · 不带 hum_tem 字段 → 测量一次（语句）
 *     · 带 hum_tem=t/h   → 温度 / 湿度值（取值）
 *   而 TYPE_ALIAS 一张表只能映到一个，于是全变成「测量一次」。
 *
 *   更麻烦的是**它连带把判断也改错了**：
 *       if (温湿度传感器的温度 < 38)
 *   取值块变成语句块后没有返回值，仿真里就成了
 *       if (0 < 38)   ← 恒成立，加热元件一直开
 *   所以这不只是"显示不对"，逻辑也跟着错。
 *
 * 同类隐患（本轮一并修）：hunan_mpython_set_rgb_list_number
 *   · 有 R/G/B 三个数值口 → 彩灯 0 红 .. 绿 .. 蓝 ..
 *   · 只有字段 N        → 设置彩灯 0 为 [取色器]
 *   以前一律变成取色器版，R/G/B 被当多余口删掉、颜色回退默认红。
 *
 * 修法：SPLIT_TYPES 按元素实际带了什么来分流，比查表准。
 *       另外给取色器加导出钩子，把 COLOR 拆成官方要的 R/G/B。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MX_BOX = 'D:/Downloads/自动孵蛋箱2.mxml';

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
  console.log('第五十九轮：温湿度取值 / 彩灯 RGB 的导入分流');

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
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
  });
  const win = dom.window;
  await new Promise((r) => setTimeout(r, 2500));
  const B = win.Blockly, ZKB = win.ZKB, P = ZKB.Project;

  const HEAD = '<!--mPythonType:0--><xml xmlns="https://developers.google.com/blockly/xml">';
  const TAIL = '</xml>';

  function dump(xml) {
    const ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    const list = ws.getAllBlocks(false).map((b) => {
      const f = {};
      (b.inputList || []).forEach((inp) => (inp.fieldRow || []).forEach((fl) => {
        if (fl.name) f[fl.name] = fl.getValue && fl.getValue();
      }));
      return { type: b.type, fields: f };
    });
    return { ws, list, types: list.map((x) => x.type) };
  }
  const one = (xml, type) => dump(xml).list.filter((x) => x.type === type)[0];

  /* ================= A. 温湿度 ================= */
  section('A. 温湿度传感器：测量一次 vs 温度/湿度值');

  const measureXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_mpython_dh11_hum_tem"></block>' +
    '</next></block>' + TAIL;
  const mOut = P.remapTypes(measureXml);
  check('无 hum_tem 字段 → zk_dht_measure（测量一次）',
    /type="zk_dht_measure"/.test(mOut), mOut.slice(0, 200));

  const tXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="zk_print"><value name="V">' +
    '<block type="hunan_mpython_dh11_hum_tem"><field name="hum_tem">t</field></block>' +
    '</value></block></next></block>' + TAIL;
  const tOut = P.remapTypes(tXml);
  const tBlock = one(tOut, 'zk_dht_val');
  check('★ hum_tem=t → zk_dht_val（温度取值块）', !!tBlock, tOut.slice(0, 200));
  check('★ 温度这一项被正确带过来（K=t）', tBlock && String(tBlock.fields.K) === 't',
    tBlock && JSON.stringify(tBlock.fields));
  check('取值块不会同时冒出一个测量块',
    dump(tOut).types.indexOf('zk_dht_measure') < 0, dump(tOut).types.join(','));

  const hXml = tXml.replace('>t<', '>h<');
  const hBlock = one(P.remapTypes(hXml), 'zk_dht_val');
  check('hum_tem=h → 湿度取值块（K=h）', hBlock && String(hBlock.fields.K) === 'h',
    hBlock && JSON.stringify(hBlock.fields));

  /* 取值块导出应能回到官方带 hum_tem 的形态 */
  const sws = new B.Workspace();
  const sroot = sws.newBlock('zk_when_start');
  const pr = sws.newBlock('zk_print');
  const dv = sws.newBlock('zk_dht_val');
  dv.setFieldValue('t', 'K');
  pr.getInput('V').connection.connect(dv.outputConnection);
  sroot.nextConnection.connect(pr.previousConnection);
  const outMxml = P.toMxml(sws, [], { mode: 'mpython' });
  check('取值块导出为官方 hunan_mpython_dh11_hum_tem + hum_tem 字段',
    /hunan_mpython_dh11_hum_tem/.test(outMxml) && /<field name="hum_tem">t<\/field>/.test(outMxml),
    outMxml.replace(/\s+/g, ' ').slice(0, 240));
  const back = one(P.remapTypes(outMxml), 'zk_dht_val');
  check('导出→导入往返仍是温度取值块',
    !!back && String(back.fields.K) === 't', back && JSON.stringify(back.fields));

  /* ================= B. 真实文件 ================= */
  section('B. 自动孵蛋箱2：温度块与判断逻辑');

  if (!fs.existsSync(MX_BOX)) {
    skip('自动孵蛋箱2', '找不到 ' + MX_BOX);
  } else {
    const data = P.parse(fs.readFileSync(MX_BOX, 'utf8'), '自动孵蛋箱2.mxml');
    const d = dump(P.remapTypes(data.xml));
    const dht = d.list.filter((x) => x.type === 'zk_dht_val');
    check('★ 载入后出现温度取值块（zk_dht_val K=t）',
      dht.length === 1 && String(dht[0].fields.K) === 't',
      JSON.stringify(d.list.filter((x) => /dht/.test(x.type)).map((x) => x.type + JSON.stringify(x.fields))));
    /* 文件里一共 3 个温湿度积木：循环里 1 个「测量一次」、条件里 1 个「温度」、
       末尾还挂着一个游离的「测量一次」。所以是 2 测量 + 1 取值。 */
    check('三个温湿度积木都还在（2 个测量 + 1 个取值）',
      d.types.filter((x) => x === 'zk_dht_measure').length === 2 && dht.length === 1,
      '测量 ' + d.types.filter((x) => x === 'zk_dht_measure').length + ' 个，取值 ' + dht.length + ' 个');
    check('r58 修的 else 分支没回归（加热元件 关 还在）',
      d.list.some((x) => x.type === 'zk_heat' && String(x.fields.V) === '0'));

    const code = ZKB.genSim(d.ws);
    check('★ 仿真代码里读的是真实温度', /S\.dht\(1,\s*["']t["']\)/.test(code),
      code.split('\n').filter((l) => /dht|38/.test(l)).join(' / '));
    check('★ 不再是恒真的 0 < 38（修复前就是这个错）',
      !/if \(0 < 38\)/.test(code), code.split('\n').filter((l) => /38/.test(l)).join(' / '));
    check('先测量再比较（测量语句仍在判断之前）',
      /S\.dhtMeasure\(1\)/.test(code));
  }

  /* ================= C. 彩灯 ================= */
  section('C. 彩灯：取色器 vs RGB 三数值');

  const rgbXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_mpython_set_rgb_list_number">' +
    '<field name="N">0</field>' +
    '<value name="R"><shadow type="math_number"><field name="NUM">255</field></shadow></value>' +
    '<value name="G"><shadow type="math_number"><field name="NUM">128</field></shadow></value>' +
    '<value name="B"><shadow type="math_number"><field name="NUM">0</field></shadow></value>' +
    '</block></next></block>' + TAIL;
  const rgbOut = P.remapTypes(rgbXml);
  check('★ 带 R/G/B 的官方积木 → zk_rgb_rgb（不再被吞成取色器版）',
    /type="zk_rgb_rgb"/.test(rgbOut), rgbOut.slice(0, 240));
  const rgbDump = dump(rgbOut);
  const nums = rgbDump.list.filter((x) => x.type === 'math_number').map((x) => String(x.fields.NUM));
  check('★ 三个数都保住了（255 / 128 / 0）',
    nums.length === 3 && nums.indexOf('255') >= 0 && nums.indexOf('128') >= 0 && nums.indexOf('0') >= 0,
    nums.join(','));

  /* 没有 R 的应该是取色器版 */
  const oneXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_mpython_set_rgb_list_number"><field name="N">1</field></block>' +
    '</next></block>' + TAIL;
  check('没有 R/G/B 的 → zk_rgb_one（取色器版）',
    /type="zk_rgb_one"/.test(P.remapTypes(oneXml)), P.remapTypes(oneXml).slice(0, 200));

  /* 取色器导出要补出 R/G/B，否则颜色丢失 */
  const cws = new B.Workspace();
  const croot = cws.newBlock('zk_when_start');
  const co = cws.newBlock('zk_rgb_one');
  co.setFieldValue('1', 'N');
  co.setFieldValue('#3366cc', 'COLOR');     // 51 / 102 / 204
  croot.nextConnection.connect(co.previousConnection);
  const cMxml = P.toMxml(cws, [], { mode: 'mpython' });
  check('★ 取色器导出让官方能读懂（补出 R/G/B 三个口）',
    /<value name="R">/.test(cMxml) && /<value name="G">/.test(cMxml) && /<value name="B">/.test(cMxml),
    cMxml.replace(/\s+/g, ' ').slice(0, 300));
  check('★ 颜色拆对了：#3366cc → 51 / 102 / 204',
    /<field name="NUM">51<\/field>/.test(cMxml)
    && /<field name="NUM">102<\/field>/.test(cMxml)
    && /<field name="NUM">204<\/field>/.test(cMxml),
    cMxml.replace(/\s+/g, ' ').slice(0, 300));
  /* 往返后颜色依然对 */
  const cBack = dump(P.remapTypes(cMxml));
  const cNums = cBack.list.filter((x) => x.type === 'math_number').map((x) => String(x.fields.NUM));
  check('★ 往返后颜色仍是 51/102/204（以前会退回默认红）',
    cNums.join(',') === '51,102,204', cNums.join(','));

  /* ================= D. 不误伤 ================= */
  section('D. 其它官方积木不受影响');

  /* 官方示例分支数不变（r58 的保护，确认这轮没碰坏） */
  const REF = path.join(ROOT, '参考资料/mPythonSoftware-docs-master（mPython图形化API)/examples');
  const refXml = (function () {
    if (!fs.existsSync(REF)) return null;
    const walk = (d, depth) => {
      if (depth > 3) return null;
      for (const n of fs.readdirSync(d)) {
        const p = path.join(d, n);
        const st = fs.statSync(p);
        if (st.isDirectory()) { const r = walk(p, depth + 1); if (r) return r; }
        else if (/\.xml$/i.test(n) && st.size > 2000) return p;
      }
      return null;
    };
    return walk(REF, 0);
  })();
  if (!refXml) {
    skip('官方示例回归', '参考资料目录不在（开源仓库里没有）');
  } else {
    const rd = P.parse(fs.readFileSync(refXml, 'utf8'), path.basename(refXml));
    const before = (rd.xml.match(/<statement\s/g) || []).length;
    const after = (P.remapTypes(rd.xml).match(/<statement\s/g) || []).length;
    check('官方示例 ' + path.basename(refXml) + ' 分支数不变', before > 0 && before === after,
      before + ' → ' + after);
  }

  /* 测量块往返仍是测量块 */
  const mwsBack = P.remapTypes(HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="zk_dht_measure"></block></next></block>' + TAIL);
  check('测量块自己不会变成取值块',
    /zk_dht_measure/.test(mwsBack) && !/zk_dht_val/.test(mwsBack), mwsBack.slice(0, 160));

  win.close();
  await new Promise((r) => server.close(r));

  console.log('\n' + '─'.repeat(52));
  console.log('第五十九轮：通过 ' + pass + ' 项，失败 ' + fail + ' 项'
    + (skipped ? '，跳过 ' + skipped + ' 项' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
