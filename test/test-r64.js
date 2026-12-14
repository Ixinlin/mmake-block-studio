/* ============================================================
 * 第六十四轮测试：去掉舞台模式「旗杆」元素
 *
 * 需求：舞台模式里不再出现旗杆（素材库 / 校园情景 / 老存档都要干净），
 *       同时不能把存过旗杆的老工程打开崩掉。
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
  console.log('第六十四轮：下架舞台「旗杆」元素');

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
  const SL = ZKB.SceneLib, Stage = ZKB.Stage, P = ZKB.Project;

  /* ================= A. 下架标记 ================= */
  section('A. 旗杆被标记为下架，定义保留以兼容旧工程');
  check('★ LIB 里仍保留 flagpole 定义（老存档不崩）', !!SL.LIB.flagpole);
  check('★ flagpole 带 hidden 下架标记', SL.LIB.flagpole.hidden === true,
    JSON.stringify({ hidden: SL.LIB.flagpole.hidden, name: SL.LIB.flagpole.name }));

  /* ================= B. 素材库 / 情景 / 下拉 ================= */
  section('B. 素材库、下拉、默认情景都不再出现旗杆');
  check('★ SceneLib.keys() 不含 flagpole', SL.keys().indexOf('flagpole') < 0);
  check('★ 校园分类里不含 flagpole', SL.byCat('校园').indexOf('flagpole') < 0,
    SL.byCat('校园').join(','));
  check('★ 「校园」分类本身仍存在（其它元素没被误删）',
    SL.cats().indexOf('校园') >= 0 && SL.byCat('校园').length >= 8,
    SL.byCat('校园').length);
  check('★ 校园情景预置里没有旗杆',
    !(SL.SCENES.campus.items || []).some((i) => i.k === 'flagpole'),
    (SL.SCENES.campus.items || []).map((i) => i.k).join(','));
  check('★ 其它情景也没有引用旗杆',
    !Object.keys(SL.SCENES).some((k) =>
      (SL.SCENES[k].items || []).some((i) => i.k === 'flagpole')));

  /* 素材库面板真实渲染出来的 HTML */
  try { ZKB.MatLib.show(); } catch (e) { /* 无 OledImage 时忽略 */ }
  await new Promise((r) => setTimeout(r, 250));
  const matHtml = (doc.getElementById('mat-ele-builtin') || {}).innerHTML || '';
  check('★ 素材库「元素素材」面板里没有旗杆项',
    matHtml.indexOf('data-kind="flagpole"') < 0 && matHtml.indexOf('旗杆') < 0,
    matHtml.slice(0, 200));
  try { ZKB.MatLib.hide(); } catch (e) { }

  /* 舞台积木的元素下拉（app.js 的 optgroup 用 byCat 生成） */
  const ws = new B.Workspace();
  const look = ws.newBlock('zk_look_show');
  const elOpts = (look.getField('EL') && look.getField('EL').getOptions) ?
    look.getField('EL').getOptions() : [];
  check('★ 外观积木的元素下拉不含旗杆',
    !elOpts.some((o) => String(o[0]).indexOf('旗杆') >= 0), elOpts.length + ' 项');

  /* ================= C. 舞台添加 / 老存档 ================= */
  section('C. 舞台创建与存档恢复都不再产生旗杆');
  Stage.clear();
  const added = Stage.add('flagpole', 300, 200, true);
  check('★ 直接调 Stage.add("flagpole") 被拒绝', added === null, String(added));
  check('★ 舞台元素列表为空', Stage.getItems().length === 0, Stage.getItems().length);
  check('★ 舞台上没有国旗图形（flag-cloth）',
    !doc.querySelector('#stage-svg .flag-cloth'));

  Stage.applyScene('campus', true);
  await new Promise((r) => setTimeout(r, 200));
  const campusKinds = Stage.getItems().map((i) => i.k);
  check('★ 切到「校园」情景后没有旗杆', campusKinds.indexOf('flagpole') < 0,
    campusKinds.join(','));
  check('★ 校园情景其它元素仍完整（≥10 个）', campusKinds.length >= 10, campusKinds.length);

  /* 老存档里存着旗杆 → 打开时自动跳过，不报错 */
  let restoreOk = true, restoreErr = '';
  try {
    Stage.restore({
      v: 1, sceneKey: 'campus',
      items: [
        { k: 'flagpole', x: 100, y: 100 },
        { k: 'plant', x: 200, y: 200 },
        { k: 'bench', x: 300, y: 300 }
      ]
    });
  } catch (e) { restoreOk = false; restoreErr = e.message; }
  check('★ 含旗杆的老存档能正常打开（不抛异常）', restoreOk, restoreErr);
  const oldKinds = Stage.getItems().map((i) => i.k);
  check('★ 老存档里的旗杆被自动跳过，其余元素保留',
    oldKinds.indexOf('flagpole') < 0 && oldKinds.indexOf('plant') >= 0 &&
    oldKinds.indexOf('bench') >= 0 && oldKinds.length === 2, oldKinds.join(','));

  /* ================= D. 工程文件全链路 ================= */
  section('D. 保存 / 打开 .mxml 的完整链路');
  const snap = Stage.serialize();
  check('★ 序列化结果里不再写进旗杆',
    !(snap.items || []).some((i) => i.k === 'flagpole'));
  const mxml = P.toMxml(new B.Workspace(), [], { mode: 'mpython', stage: snap });
  const parsed = P.parse(mxml, '无旗杆工程.mxml');
  check('★ parse 后 extra.stage 正常', !!(parsed.extra && parsed.extra.stage));
  Stage.clear();
  Stage.restore(parsed.extra.stage);
  check('★ 用文件数据还原舞台也没有旗杆',
    !Stage.getItems().some((i) => i.k === 'flagpole'),
    Stage.getItems().map((i) => i.k).join(','));

  /* 顺带确认没有误伤其它校园元素 */
  check('★ 教学楼 / 操场 / 校门 等元素仍在',
    ['schoolBuilding', 'playground', 'schoolGate', 'basketballHoop']
      .every((k) => !!SL.LIB[k] && !SL.LIB[k].hidden));
  check('页面无脚本错误', errs.filter((e) => !/getContext|canvas/i.test(e)).length === 0,
    errs.slice(0, 2).join(' | '));

  console.log('\n────────────────────────────────');
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  server.close(); dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
