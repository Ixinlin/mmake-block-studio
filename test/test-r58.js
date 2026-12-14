/* ============================================================
 * 第五十八轮测试：mxml 导入的两处丢积木
 *
 * 用户报障：
 *   ①「自动孵蛋箱2」——「加热元件 关闭」和「屏幕显示 关闭加热元件」两块打不开
 *   ②「制作光控灯2」——「刷新屏幕显示」显示成了「屏幕显示（你好，掌控板）X 0 Y 0」
 *
 * 根因 1：knownInputs() 是「新建一个默认块看它有哪些口」，
 *   但 controls_if 的默认块没有「否则」分支 → 只有 IF0 / DO0。
 *   alignInputNames() 的通用兜底发现 ELSE 不在列表里，就把整个
 *   <statement name="ELSE"> 删了 —— 于是 else 分支里的积木全部消失。
 *
 * 根因 2：EXPORT_MAP 把 zk_oled_show（刷新屏幕显示）映射成了
 *   hunan_mpython_display_DispChar（显示文字）。保存时丢掉了积木身份，
 *   再打开就变成没有内容的「屏幕显示」，渲染出默认的「你好，掌控板 / 0 / 0」。
 *
 * 修复：
 *   · 带 <mutation> 的积木按 mutation 算真实口名（controls_if 的
 *     elseif/else、text_join 的 items）；认不出的 mutation 一律不删口。
 *   · zk_oled_show 改映射到官方的 mpython_display_Show（官方示例里的空块）。
 *   · 已经被旧版存坏的空 DispChar 自动救回 zk_oled_show（可计数、会提示）。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MX_BOX = 'D:/Downloads/自动孵蛋箱2.mxml';
const MX_LIGHT = 'D:/Downloads/制作光控灯2.mxml';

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

/* 把 XML 载入无头工作区，返回积木清单 */
function dump(ZKB, B, xml) {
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

(async () => {
  console.log('第五十八轮：mxml 导入丢积木（else 分支 / 刷新屏幕）');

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
  const B = win.Blockly, ZKB = win.ZKB;
  const P = ZKB.Project;

  const HEAD = '<!--mPythonType:0--><xml xmlns="https://developers.google.com/blockly/xml">';
  const TAIL = '</xml>';

  /* ================= A. else 分支 ================= */
  section('A. if / else 分支不再被删');

  /* 先确认「默认块没有 ELSE 口」这个前提（否则这段修复没必要） */
  const defaultIf = new (B.Workspace)().newBlock('controls_if');
  const defaultInputs = (defaultIf.inputList || []).map((i) => i.name).filter(Boolean);
  check('前提：默认 controls_if 只有 IF0 / DO0（没有 ELSE）',
    defaultInputs.indexOf('ELSE') < 0, defaultInputs.join(','));
  defaultIf.dispose();

  const ifXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="controls_if"><mutation else="1"></mutation>' +
    '<value name="IF0"><block type="logic_boolean"><field name="BOOL">TRUE</field></block></value>' +
    '<statement name="DO0"><block type="zk_heat"><field name="V">1</field></block></statement>' +
    '<statement name="ELSE"><block type="zk_heat"><field name="V">0</field></block></statement>' +
    '</block></next></block>' + TAIL;

  const ifOut = P.remapTypes(ifXml);
  check('remapTypes 保留了 <statement name="ELSE">',
    /<statement name="ELSE">/.test(ifOut), ifOut.slice(0, 200));

  const ifDump = dump(ZKB, B, ifOut);
  check('载入后 else 分支的积木还在（zk_heat V=0）',
    ifDump.list.some((x) => x.type === 'zk_heat' && String(x.fields.V) === '0'),
    JSON.stringify(ifDump.list.map((x) => x.type + ':' + JSON.stringify(x.fields))));
  check('do 分支的积木也还在（zk_heat V=1）',
    ifDump.list.some((x) => x.type === 'zk_heat' && String(x.fields.V) === '1'));

  /* elseif 多分支 */
  const eiXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="controls_if"><mutation elseif="2" else="1"></mutation>' +
    '<value name="IF0"><block type="logic_boolean"><field name="BOOL">TRUE</field></block></value>' +
    '<value name="IF1"><block type="logic_boolean"><field name="BOOL">FALSE</field></block></value>' +
    '<value name="IF2"><block type="logic_boolean"><field name="BOOL">TRUE</field></block></value>' +
    '<statement name="DO0"><block type="zk_heat"><field name="V">1</field></block></statement>' +
    '<statement name="DO1"><block type="zk_heat"><field name="V">0</field></block></statement>' +
    '<statement name="DO2"><block type="zk_heat"><field name="V">1</field></block></statement>' +
    '<statement name="ELSE"><block type="zk_heat"><field name="V">0</field></block></statement>' +
    '</block></next></block>' + TAIL;
  const eiDump = dump(ZKB, B, P.remapTypes(eiXml));
  check('elseif="2" 的 4 个分支全都还在（DO0/DO1/DO2/ELSE）',
    eiDump.list.filter((x) => x.type === 'zk_heat').length === 4,
    eiDump.list.filter((x) => x.type === 'zk_heat').length + ' 个 zk_heat');

  /* text_join 的 ADD 口也是 mutation 驱动的 */
  const tjXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="zk_print"><value name="V">' +
    '<block type="text_join"><mutation items="3"></mutation>' +
    '<value name="ADD0"><block type="text"><field name="TEXT">a</field></block></value>' +
    '<value name="ADD1"><block type="text"><field name="TEXT">b</field></block></value>' +
    '<value name="ADD2"><block type="text"><field name="TEXT">c</field></block></value>' +
    '</block></value></block></next></block>' + TAIL;
  const tjOut = P.remapTypes(tjXml);
  check('text_join items="3" 的 ADD0/1/2 都没被删',
    /ADD0/.test(tjOut) && /ADD1/.test(tjOut) && /ADD2/.test(tjOut), tjOut.slice(0, 200));


  /* else="true" 的写法也得认（官方/旧版文件里都有） */
  const trueXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="controls_if"><mutation else="true"></mutation>' +
    '<value name="IF0"><block type="logic_boolean"><field name="BOOL">TRUE</field></block></value>' +
    '<statement name="DO0"><block type="zk_heat"><field name="V">1</field></block></statement>' +
    '<statement name="ELSE"><block type="zk_heat"><field name="V">0</field></block></statement>' +
    '</block></next></block>' + TAIL;
  const tDump = dump(ZKB, B, P.remapTypes(trueXml));
  check('else="true" 的写法 else 分支也不丢',
    tDump.list.filter((x) => x.type === 'zk_heat').length === 2,
    tDump.list.filter((x) => x.type === 'zk_heat').length + ' 个 zk_heat');

  /* ================= B. 真实文件：自动孵蛋箱 ================= */
  section('B. 自动孵蛋箱2：else 里那两块能打开了');

  if (!fs.existsSync(MX_BOX)) {
    skip('自动孵蛋箱2', '找不到 ' + MX_BOX);
  } else {
    const data = P.parse(fs.readFileSync(MX_BOX, 'utf8'), '自动孵蛋箱2.mxml');
    const d = dump(ZKB, B, P.remapTypes(data.xml));
    check('★ 「加热元件 开」(V=1) 载入了',
      d.list.some((x) => x.type === 'zk_heat' && String(x.fields.V) === '1'));
    check('★ 「加热元件 关」(V=0) 载入了', 
      d.list.some((x) => x.type === 'zk_heat' && String(x.fields.V) === '0'),
      JSON.stringify(d.list.filter((x) => x.type === 'zk_heat').map((x) => x.fields)));
    const texts = d.list.filter((x) => x.type === 'text').map((x) => x.fields.TEXT);
    check('★ 「屏幕显示 关闭加热元件」载入了', texts.indexOf('关闭加热元件') >= 0, texts.join('|'));
    check('「屏幕显示 打开加热元件」也还在', texts.indexOf('打开加热元件') >= 0);
    check('没有未定义的积木类型', P.unknownTypes(P.remapTypes(data.xml)).length === 0,
      P.unknownTypes(P.remapTypes(data.xml)).join(','));

    /* 生成代码里 else 分支也要在 */
    const code = ZKB.genSim(d.ws);
    check('仿真代码里有「关闭加热元件」与温度判断',
      /关闭加热元件/.test(code) && /S\.heater\(/.test(code), code.slice(0, 200));
  }

  /* ================= C. 屏幕刷新 ================= */
  section('C. 「刷新屏幕显示」不再被存成「屏幕显示」');

  /* 导出一份带 zk_oled_show 的工程，看写成什么官方类型
     注意必须传 mode:'mpython'，否则 toMxml 不做官方类型转换 */
  const sws = new B.Workspace();
  const sroot = sws.newBlock('zk_when_start');
  const show = sws.newBlock('zk_oled_show');
  sroot.nextConnection.connect(show.previousConnection);
  const mxml = P.toMxml(sws, [], { mode: 'mpython' });
  check('★ zk_oled_show 导出为官方 mpython_display_Show（不是 DispChar）',
    /mpython_display_Show/.test(mxml) && !/hunan_mpython_display_DispChar/.test(mxml),
    mxml.replace(/\s+/g, ' ').slice(0, 240));
  check('导出里没有把它错标成「未映射」',
    (P.unmappedTypes(mxml) || []).indexOf('zk_oled_show') < 0,
    (P.unmappedTypes(mxml) || []).join(','));

  /* 往返：导出 → 导入 → 还是 zk_oled_show */
  const back = dump(ZKB, B, P.remapTypes(mxml));
  check('★ 往返一圈后仍然是 zk_oled_show', back.types.indexOf('zk_oled_show') >= 0,
    back.types.join(','));

  /* 旧版存坏的空 DispChar 要被救回来 */
  const brokenXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_mpython_display_DispChar"><next>' +
    '<block type="zk_wait_sec"><value name="TIME">' +
    '<shadow type="math_number"><field name="NUM">1</field></shadow>' +
    '</value></block></next></block></next></block>' + TAIL;
  const fixedOut = P.remapTypes(brokenXml);
  check('★ 空的无输入 DispChar 自动救回 zk_oled_show',
    /type="zk_oled_show"/.test(fixedOut), fixedOut.slice(0, 200));
  check('修复数量有计数（给用户提示用）', P.lastRepair() === 1, P.lastRepair());

  /* 有内容的 DispChar 绝不能被误判 */
  const okXml = HEAD +
    '<block type="hunan_mpython_main" x="0" y="0"><next>' +
    '<block type="hunan_mpython_display_DispChar">' +
    '<value name="message"><block type="text"><field name="TEXT">hi</field></block></value>' +
    '<value name="x"><shadow type="math_number"><field name="NUM">1</field></shadow></value>' +
    '<value name="y"><shadow type="math_number"><field name="NUM">2</field></shadow></value>' +
    '</block></next></block>' + TAIL;
  const okOut = P.remapTypes(okXml);
  check('有内容的 DispChar 不会被误判成刷新块',
    /type="zk_oled_text"/.test(okOut) && !/type="zk_oled_show"/.test(okOut), okOut.slice(0, 200));
  check('没修复时计数归零', P.lastRepair() === 0, P.lastRepair());

  /* 制作光控灯2 真实文件：不该再有空的屏幕显示块 */
  if (fs.existsSync(MX_LIGHT)) {
    const ld = P.parse(fs.readFileSync(MX_LIGHT, 'utf8'), '制作光控灯2.mxml');
    const lout = P.remapTypes(ld.xml);
    const lDump = dump(ZKB, B, lout);
    check('★ 制作光控灯2 载入后出现 zk_oled_show（刷新屏幕显示）',
      lDump.types.indexOf('zk_oled_show') >= 0, lDump.types.join(','));
    check('制作光控灯2 里没有未定义的积木类型',
      P.unknownTypes(lout).length === 0, P.unknownTypes(lout).join(','));
  } else {
    skip('制作光控灯2', '找不到 ' + MX_LIGHT);
  }

  /* ================= D. 官方示例回归 ================= */
  section('D. 官方示例仍能正常打开（else / 多分支）');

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
    /* 官方示例里常含本项目没收录的积木（Blockly 遇到会抛
       Invalid block definition），所以这里不断言"能整个载入"，
       只断言这轮修复最该保证的事：**分支（statement）一个都不能少**。
       修 ELSE 之前，只要示例里有 if/else，分支数就会掉。 */
    const rd = P.parse(fs.readFileSync(refXml, 'utf8'), path.basename(refXml));
    const before = (rd.xml.match(/<statement\s/g) || []).length;
    const after = (P.remapTypes(rd.xml).match(/<statement\s/g) || []).length;
    check('官方示例 ' + path.basename(refXml) + ' 的分支数不变（' + before + ' 个）',
      before > 0 && before === after, before + ' → ' + after);
  }

  win.close();
  await new Promise((r) => server.close(r));

  console.log('\n' + '─'.repeat(52));
  console.log('第五十八轮：通过 ' + pass + ' 项，失败 ' + fail + ' 项'
    + (skipped ? '，跳过 ' + skipped + ' 项' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
