/* ============================================================
 * 第一百零一轮测试：旧版 Chrome 新建变量 / 列表弹窗不显示
 * 根因：CSS inset 简写（Chrome 87+）不受旧版支持，遮罩停留在文档流末尾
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
  console.log('第一百零一轮：旧版 Chrome 变量 / 列表弹窗兼容修复');
  const server = http.createServer((rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.join(ROOT, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
    rs.writeHead(200, {
      'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(fp)] || 'text/plain'
    });
    rs.end(fs.readFileSync(fp));
  });
  await new Promise(r => server.listen(0, r));
  const vc = new VirtualConsole(); vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  await new Promise(r => setTimeout(r, 2200));

  const W = dom.window, Z = W.ZKB, doc = W.document;
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const S = {
    css: src('css/style.css'), app: src('js/app.js'), html: src('index.html'),
    repo: src('tools/build-repo.js')
  };
  const has = (s, t) => s.indexOf(t) >= 0;

  /* ============ A. 根因与修复 ============ */
  section('A. inset 简写兼容（Chrome <87）');
  const insetTotal = (S.css.match(/inset\s*:\s*0\s*;/g) || []).length;
  const insetFixed = (S.css.match(/inset\s*:\s*0;\s*top:0;\s*right:0;\s*bottom:0;\s*left:0;/g) || []).length;
  check('★ 所有 inset:0 都补了四向定位长写法',
    insetTotal >= 20 && insetFixed === insetTotal, insetFixed + '/' + insetTotal);
  check('★ 命名弹窗遮罩有四向定位',
    /#name-dialog-mask\{[\s\S]{0,180}?top:0;\s*right:0;\s*bottom:0;\s*left:0;/.test(S.css));
  check('★ 变量管理面板也有四向定位',
    /#varmgr-mask\{[\s\S]{0,180}?top:0;\s*right:0;\s*bottom:0;\s*left:0;/.test(S.css));
  check('★ CSS 里写明了根因说明', has(S.css, 'Chrome 87') && has(S.css, 'inset 简写'));

  /* ============ B. min() / gap 回退 ============ */
  section('B. min() 与 Flex gap 回退');
  check('★ 命名弹窗宽度有 px + max-width 回退',
    has(S.css, 'width:360px; max-width:90vw; width:min(360px,90vw)'));
  check('★ 变量管理面板宽度有回退',
    has(S.css, 'width:440px; max-width:92vw; width:min(440px,92vw)'));
  check('★ 自制积木弹窗宽度有回退',
    has(S.css, 'width:720px; max-width:94vw; width:min(720px,94vw)'));
  check('★ 确认/取消按钮不再依赖 Flex gap',
    /\.nd-actions\{[^}]*\}/.test(S.css) &&
    !/\.nd-actions\{[^}]*gap:/.test(S.css) &&
    has(S.css, '.nd-actions .tb-btn + .tb-btn{margin-left:10px;}'));

  /* ============ C. 弹窗调用链仍在 ============ */
  section('C. 新建变量 / 列表调用链');
  check('★ 两个按钮回调都已注册',
    has(S.app, "registerButtonCallback('ZK_NEW_VAR'") &&
    has(S.app, "registerButtonCallback('ZK_NEW_LIST'"));
  check('★ 变量飞出层带两个按钮',
    has(S.app, 'text="＋ 新建一个变量" callbackKey="ZK_NEW_VAR"') &&
    has(S.app, 'text="＋ 新建一个列表" callbackKey="ZK_NEW_LIST"'));
  check('★ openNameDialog 同时处理 variable / list',
    has(S.app, "function openNameDialog(kind)") &&
    has(S.app, "$('nd-title').textContent = isList ? '新建列表' : '新建变量'"));
  check('★ 弹窗 DOM 与两个按钮都在页面里',
    !!doc.getElementById('name-dialog-mask') && !!doc.getElementById('nd-input') &&
    !!doc.getElementById('nd-ok') && !!doc.getElementById('nd-cancel'));
  check('★ 弹窗初始为隐藏', doc.getElementById('name-dialog-mask').classList.contains('hidden'));

  /* ============ D. 缓存版本与同步登记 ============ */
  section('D. 版本与构建登记');
  check('★ 缓存版本升到 20261220b',
    has(S.html, '?v=20261220b') && !has(S.html, '?v=20261220a') &&
    (S.html.match(/\?v=20261220b/g) || []).length >= 30);
  check('★ 仓库同步脚本登记 R101 浏览器校验', has(S.repo, 'browser-check-r101.js'));
  check('★ 仓库同步脚本登记 R101 截图', has(S.repo, 'shot-r101-old-chrome.png'));

  console.log('\n' + '='.repeat(56));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(56));
  dom.window.close(); server.close();
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
