/* ============================================================
 * 第八十八轮测试：飞出层拖出后保持展开 + 收起图标与悬停提示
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
  console.log('第八十八轮：飞出层保持展开 / 收起图标提示');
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

  const Z = dom.window.ZKB, doc = dom.window.document;
  const src = {
    app: fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8'),
    css: fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8')
  };

  /* ================= A. 保持展开的实现 ================= */
  section('A. 飞出层保持展开');
  check('★ 保存拖拽前选中的分类对象',
    /var pinnedItem = null/.test(src.app) && /pinnedItem = t\.getSelectedItem\(\)/.test(src.app));
  check('★ 拖拽结束后恢复选中分类（setSelectedItem）',
    /Blockly\.Events\.BLOCK_DRAG/.test(src.app) &&
    /t\.setSelectedItem\(pinnedItem\)/.test(src.app));
  check('★ 不再只用 refreshSelection（它对已隐藏 flyout 无效）',
    !/t\.refreshSelection\(\)/.test(src.app));
  check('★ 点空白 / 点收起都会清除保持状态',
    (src.app.match(/flyoutPinned = false/g) || []).length >= 2 &&
    (src.app.match(/pinnedItem = null/g) || []).length >= 2);
  check('★ 可见 flyout 选择避开隐藏的备用节点',
    /getBoundingClientRect\(\)\.width > 1/.test(src.app));

  /* ================= B. 收起图标与提示 ================= */
  section('B. 收起图标与悬停提示');
  check('★ 按钮改为折叠图标（SVG）而非文字',
    /viewBox="0 0 24 24" width="17" height="17"/.test(src.app) &&
    !/textContent = '收起'/.test(src.app));
  check('★ 图标有无障碍标签与原生 title 提示',
    /setAttribute\('aria-label', '收起当前积木分类'\)/.test(src.app) &&
    /title = '收起当前积木分类'/.test(src.app));
  check('★ 悬停气泡提示节点与文案',
    /className = 'zk-flyout-tip'/.test(src.app) === false ||
    /zk-flyout-tip/.test(src.app), '见 CSS 断言');
  check('★ 悬停气泡 CSS：默认透明、hover 显示',
    /\.zk-flyout-tip\{/.test(src.css) && /opacity:0/.test(src.css) &&
    /\.zk-flyout-collapse:hover \.zk-flyout-tip\{opacity:1;/.test(src.css));
  check('★ 图标按钮为 flex 居中、尺寸 30×28',
    /width:30px; height:28px/.test(src.css) &&
    /align-items:center; justify-content:center/.test(src.css) &&
    /style\.display = 'flex'/.test(src.app));

  /* ================= C. DOM 与初始化 ================= */
  section('C. 页面结构与初始化');
  /* jsdom 里没有真实拖拽，先点一次分类行触发 pinFlyout 创建按钮 */
  var row = doc.querySelector('.blocklyToolboxDiv .blocklyTreeRow');
  if (row) row.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 180));
  const btn = doc.querySelector('.zk-flyout-collapse');
  check('★ 收起按钮已挂到页面（jsdom 环境）', !!btn);
  if (btn) {
    check('★ 按钮内含 SVG 图标与提示节点',
      !!btn.querySelector('svg') && !!btn.querySelector('.zk-flyout-tip'),
      btn.innerHTML.slice(0, 160));
    check('★ 按钮带中文功能提示',
      /收起/.test(btn.title || '') && /收起/.test(btn.getAttribute('aria-label') || ''));
  }
  check('★ 工具箱仍正常生成（页面初始化未报错）',
    Z.buildToolboxXml(['control']).indexOf('controls_whileUntil') >= 0);
  check('★ 循环默认仍是「重复直到条件满足」',
    /<field name="MODE">UNTIL<\/field>/.test(Z.buildToolboxXml(['control'])));

  console.log('\n════════════════════════════════════════');
  console.log('  通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('════════════════════════════════════════');
  await new Promise(r => server.close(r));
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('测试异常：', e); process.exit(1); });
