/* 第十九轮测试：AI 摄像头两格大卡 + 三大识别能力（文字 / 人脸 / 物体）
 *
 * 需求来源：
 *   1. 虚拟仿真「拓展设备」里，AI 摄像头采用两格大卡（跨两列、图标 88px）。
 *   2. 完善 AI 摄像头相关积木：
 *      · 文字识别 —— 启动[印刷文字|印刷数字]识别 + 印刷文字识别结果 + 印刷数字识别结果
 *      · 人脸识别 —— 先录入人脸信息（上传图片/摄像头拍照、姓名、性别、简介），
 *                    再启动人脸验证，显示姓名/性别/简介；另设人脸情绪识别积木
 *      · 物体识别 —— 启动[车型|动物|植物|菜品|果蔬]识别 + 五个结果积木 + 识别置信度
 *
 * 测试分六组：
 *   1. CSS 约束（宽卡片规则不被破坏、新增大卡布局样式）
 *   2. 积木定义完整性（17 个 zk_vision_* 全部注册，字段与类型正确）
 *   3. 工具箱子分类（文字识别 / 人脸识别 / 物体识别 三个子分类）
 *   4. 视觉服务逻辑（OCR / 人脸库 / 情绪 / 物体识别 + 置信度）
 *   5. 代码生成（仿真 JS 与 MicroPython Python 双份）
 *   6. 卡片 DOM 结构（两格大卡 + 取景框 + 三大面板 + 人脸库）
 */
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
  rs.end(fs.readFileSync(fp));
});

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
}

function cssRules(text) {
  const out = {};
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(clean))) {
    m[1].split(',').forEach(selRaw => {
      const sel = selRaw.trim().replace(/\s+/g, ' ');
      if (!sel) return;
      (out[sel] = out[sel] || []).push(m[2]);
    });
  }
  return out;
}

const VISION_TYPES = [
  'zk_vision_ocr_start', 'zk_vision_ocr_text', 'zk_vision_ocr_number',
  'zk_vision_face_register', 'zk_vision_face_verify', 'zk_vision_face_name',
  'zk_vision_face_gender', 'zk_vision_face_bio', 'zk_vision_face_emotion',
  'zk_vision_face_emotion_text',
  'zk_vision_obj_start', 'zk_vision_obj_car', 'zk_vision_obj_animal',
  'zk_vision_obj_plant', 'zk_vision_obj_dish', 'zk_vision_obj_fruit',
  'zk_vision_confidence'
];

server.listen(0, async () => {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => { });
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + server.address().port + '/index.html',
    { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc });
  const win = dom.window, doc = win.document;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  const noop = () => { };
  win.HTMLCanvasElement.prototype.getContext = function () {
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: () => ({ data: new Uint8ClampedArray(4) }), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop, drawImage: noop, save: noop, restore: noop, scale: noop, translate: noop,
      rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, arcTo: noop,
      ellipse: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
      fillText: noop, strokeText: noop, setLineDash: noop, setTransform: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;

  await new Promise(r => setTimeout(r, 2500));
  const ZKB = win.ZKB;
  const V = ZKB.Vision;
  const SB = ZKB.SimBoard;
  const SimEngine = ZKB.SimEngine;

  /* ========== 1. CSS 约束 ========== */
  console.log('\n=== 1. CSS 布局约束 ===');
  const cssText = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const R = cssRules(cssText);
  const rule = sel => (R[sel] || []).join('|');
  const has = (sel, decl) => rule(sel).indexOf(decl) >= 0;

  check('.dev-card.wide 仍为 grid-column:span 2（两格大卡基础规则未被破坏）',
    has('.dev-card.wide', 'grid-column:span 2'));
  check('宽卡片图标 88px 未被改动',
    has('.dev-card.wide .card-icon', 'flex:0 0 88px'));
  check('.cam-wrap 纵向三段（画面 / 按钮 / 三面板）',
    has('.cam-wrap', 'flex-direction:column'));
  check('.cam-top 为第一层（左图标 + 右画面）',
    has('.cam-top', 'display:flex') && has('.cam-top', 'align-items:flex-start'));
  check('.cam-logo 固定 60px 见方（左上角图标位）',
    has('.cam-logo', 'width:60px') && has('.cam-logo', 'flex:0 0 auto'));
  check('.cam-logo svg 固定 56px',
    has('.cam-logo svg', 'width:56px') && has('.cam-logo svg', 'height:56px'));
  check('.cam-viewbox 弹性占满剩余宽度（右侧画面）',
    has('.cam-viewbox', 'flex:1 1 auto') && has('.cam-viewbox', 'min-width:0'));
  check('画面 16:9 且有最小高度（比例由 .cam-viewbox 承担，兜位隐藏后不塌陷）',
    has('.cam-viewbox', 'aspect-ratio:16/9') && has('.cam-viewbox', 'min-height:') &&
    has('.cam-screen', 'position:absolute'));
  check('.cam-viewbox 内的 img/video 绝对定位铺满',
    has('.cam-viewbox img', 'position:absolute') && has('.cam-viewbox img', 'object-fit:cover'));
  check('.cam-btns 为第二层按钮行且可换行',
    has('.cam-btns', 'flex-wrap:wrap') && has('.cam-btns', '.chip-btn') ||
    (has('.cam-btns', 'flex-wrap:wrap') && has('.cam-btns .chip-btn', 'white-space:nowrap')));
  check('.cam-panels 为第三层三面板网格',
    has('.cam-panels', 'grid-template-columns') && has('.cam-panels', 'gap:'));
  check('外层占位图标已隐藏（图标移入 .cam-logo）',
    has('#card-camera .card-icon', 'display:none'));
  check('.cam-panel 内 chip 行可换行且按钮不压扁',
    has('.cam-panel .chip-row', 'flex-wrap:wrap') &&
    has('.cam-panel .chip-btn', 'white-space:nowrap'));
  check('.cam-panel 虚线分隔（三大识别面板视觉分组）',
    has('.cam-panel', 'border:1px dashed'));
  check('.cam-sub 为面板标题样式', has('.cam-sub', 'font-weight:700'));
  check('.face-list 人脸库可换行', has('.face-list', 'flex-wrap:wrap'));
  check('.face-chip 人脸标签样式', has('.face-chip', 'border-radius:10px'));
  check('.face-dlg 人脸录入对话框遮罩',
    has('.face-dlg', 'position:fixed') && has('.face-dlg', 'inset:0'));
  check('.face-dlg-box 对话框宽度自适应',
    has('.face-dlg-box', 'width:min(') && has('.face-dlg-box', 'padding:'));
  check('.fd-row 表单行布局', has('.fd-row', 'display:flex'));
  check('人脸预览区为 4:3 比例',
    has('.face-dlg-shot', 'aspect-ratio:4/3'));

  /* ========== 2. 积木定义完整性 ========== */
  console.log('\n=== 2. AI 视觉积木定义 ===');
  const ws = new win.Blockly.Workspace();
  const defOK = t => { try { ws.newBlock(t); return true; } catch (e) { return false; } };
  VISION_TYPES.forEach(t => {
    check('积木已注册：' + t, defOK(t));
  });

  function blk(t) { return ws.newBlock(t); }
  /* Blockly 10 中 hat:'cap' 只是 JSON 备注，真正的帽子语义是「无 previousConnection」 */
  const isHat = b => !b.previousConnection;
  /* 文字识别 */
  let b = blk('zk_vision_ocr_start');
  check('文字识别：启动积木为帽子块（无 previousConnection）', isHat(b));
  check('文字识别：启动积木可接下一块（nextConnection 存在）', !!b.nextConnection);
  check('文字识别：模式字段含 印刷文字 / 印刷数字',
    /印刷文字/.test(JSON.stringify(b.getField('MODE').getOptions())) &&
    /印刷数字/.test(JSON.stringify(b.getField('MODE').getOptions())),
    JSON.stringify(b.getField('MODE').getOptions()));
  check('文字识别：默认模式为印刷文字', b.getFieldValue('MODE') === 'text');
  b.dispose();
  b = blk('zk_vision_ocr_text');
  check('印刷文字识别结果：String 输出', !!b.outputConnection);
  check('印刷文字识别结果：无输入槽', b.inputConnection == null);
  b.dispose();
  b = blk('zk_vision_ocr_number');
  check('印刷数字识别结果：Number 输出', !!b.outputConnection);
  b.dispose();

  /* 人脸识别 */
  b = blk('zk_vision_face_register');
  check('注册人脸：帽子块（无 previousConnection）', isHat(b));
  check('注册人脸：姓名输入槽 NAME 存在', !!b.getInput('NAME'));
  check('注册人脸：简介输入槽 BIO 存在', !!b.getInput('BIO'));
  check('注册人脸：性别下拉含 男 / 女',
    /男/.test(JSON.stringify(b.getField('GENDER').getOptions())) &&
    /女/.test(JSON.stringify(b.getField('GENDER').getOptions())),
    JSON.stringify(b.getField('GENDER').getOptions()));
  b.dispose();
  b = blk('zk_vision_face_verify');
  check('启动人脸验证：帽子块（无 previousConnection）', isHat(b));
  check('启动人脸验证：空人脸库时下拉显示占位项（不崩溃）',
    !!b.getField('NAME') && b.getField('NAME').getOptions().length === 1 &&
    /尚未录入人脸/.test(b.getField('NAME').getOptions()[0][0]),
    JSON.stringify(b.getField('NAME').getOptions()));
  b.dispose();
  ['zk_vision_face_name', 'zk_vision_face_gender', 'zk_vision_face_bio'].forEach(t => {
    b = blk(t);
    check(t + '：String 输出且无输入槽', !!b.outputConnection && b.inputConnection == null);
    b.dispose();
  });
  b = blk('zk_vision_face_emotion');
  check('人脸情绪识别结果：Boolean 输出', !!b.outputConnection);
  check('人脸情绪识别结果：情绪下拉含 高兴/平静/惊讶/生气/难过',
    ['高兴', '平静', '惊讶', '生气', '难过'].every(k =>
      JSON.stringify(b.getField('EM').getOptions()).indexOf(k) >= 0),
    JSON.stringify(b.getField('EM').getOptions()));
  b.dispose();
  b = blk('zk_vision_face_emotion_text');
  check('人脸情绪：String 输出', !!b.outputConnection);
  b.dispose();

  /* 物体识别 */
  b = blk('zk_vision_obj_start');
  check('物体识别：启动积木为帽子块（无 previousConnection）', isHat(b));
  check('物体识别：类别下拉含 车型/动物/植物/菜品/果蔬',
    ['车型', '动物', '植物', '菜品', '果蔬'].every(k =>
      JSON.stringify(b.getField('CAT').getOptions()).indexOf(k) >= 0),
    JSON.stringify(b.getField('CAT').getOptions()));
  b.dispose();
  ['car', 'animal', 'plant', 'dish', 'fruit'].forEach(k => {
    b = blk('zk_vision_obj_' + k);
    check('zk_vision_obj_' + k + '：String 输出', !!b.outputConnection);
    b.dispose();
  });
  b = blk('zk_vision_confidence');
  check('识别置信度：Number 输出', !!b.outputConnection);
  b.dispose();

  /* 设备积木清单登记 */
  const bdSrc = fs.readFileSync(path.join(ROOT, 'js', 'blocks-defs.js'), 'utf8');
  check('camera 设备清单登记全部 17 个视觉积木',
    VISION_TYPES.every(t => bdSrc.indexOf("'" + t + "'") >= 0));

  /* ========== 3. 工具箱子分类 ========== */
  console.log('\n=== 3. 工具箱子分类 ===');
  const tbSrc = fs.readFileSync(path.join(ROOT, 'js', 'toolbox.js'), 'utf8');
  check('AI 摄像头分类下设「文字识别」子分类', /文字识别/.test(tbSrc));
  check('AI 摄像头分类下设「人脸识别」子分类', /人脸识别/.test(tbSrc));
  check('AI 摄像头分类下设「物体识别」子分类', /物体识别/.test(tbSrc));

  /* 设备分类只在已添加该设备时才进入工具箱，故传入 ['camera'] */
  const tbXml = ZKB.buildToolboxXml(['camera']);
  check('工具箱 XML 含三个子分类分类项',
    tbXml.indexOf('文字识别') >= 0 && tbXml.indexOf('人脸识别') >= 0 &&
    tbXml.indexOf('物体识别') >= 0);
  check('工具箱 XML 含关键积木类型',
    tbXml.indexOf('zk_vision_ocr_start') >= 0 &&
    tbXml.indexOf('zk_vision_face_verify') >= 0 &&
    tbXml.indexOf('zk_vision_obj_start') >= 0);
  /* 子分类色值需登记到调色板，否则取色兜底失效 */
  check('子分类色值已登记到 CAT_PALETTE',
    ZKB.CAT_PALETTE['文字识别'] === '#37474f' &&
    ZKB.CAT_PALETTE['人脸识别'] === '#5d4037' &&
    ZKB.CAT_PALETTE['物体识别'] === '#33691e',
    [ZKB.CAT_PALETTE['文字识别'], ZKB.CAT_PALETTE['人脸识别'],
    ZKB.CAT_PALETTE['物体识别']].join(' / '));
  check('子分类在 XML 中带上各自颜色',
    /category name="文字识别" colour="#37474f"/.test(tbXml) &&
    /category name="人脸识别" colour="#5d4037"/.test(tbXml) &&
    /category name="物体识别" colour="#33691e"/.test(tbXml));

  /* ========== 4. 视觉服务逻辑 ========== */
  console.log('\n=== 4. AI 视觉服务逻辑 ===');
  check('ZKB.Vision 已挂载', !!V);
  check('样本库 OCR_TEXTS 含中文词与英文词',
    V.OCR_TEXTS.some(t => /[一-龥]/.test(t)) && V.OCR_TEXTS.some(t => /^[A-Z]+$/.test(t)));
  check('样本库 OCR_NUMBERS 全部为数字串',
    V.OCR_NUMBERS.length > 0 && V.OCR_NUMBERS.every(t => /^\d+$/.test(t)));
  check('物体库覆盖五类',
    ['car', 'animal', 'plant', 'dish', 'fruit'].every(k =>
      Array.isArray(V.OBJ_LIB[k]) && V.OBJ_LIB[k].length > 0));
  check('五类均有可读标签（含中文，允许 SUV 等英文缩写）',
    ['car', 'animal', 'plant', 'dish', 'fruit'].every(k =>
      V.OBJ_LIB[k].every(t => t && t.length > 0 && /[一-龥A-Za-z]/.test(t))));

  /* 文字识别（第三十五轮起识别是异步的：优先走讯飞真实 AI，回落离线模拟） */
  let r = await ZKB.Vision.ocrStart(1, 'text');
  check('启动印刷文字识别：返回非空文本', typeof r === 'string' && r.length > 0, r);
  check('印刷文字识别结果与启动一致', ZKB.Vision.ocrText(1) === r, ZKB.Vision.ocrText(1));
  await ZKB.Vision.ocrStart(1, 'number');
  check('印刷数字识别结果在数字模式下为数字',
    /^\d+$/.test(ZKB.Vision.ocrText(1)),
    ZKB.Vision.ocrText(1));
  check('印刷数字结果为 Number 类型',
    typeof ZKB.Vision.ocrNumber(1) === 'number' &&
    V.OCR_NUMBERS.indexOf(String(ZKB.Vision.ocrNumber(1))) >= 0,
    ZKB.Vision.ocrNumber(1));
  check('文字识别结果必在样本库内',
    V.OCR_TEXTS.indexOf(ZKB.Vision.ocrText(1)) >= 0 || /^\d+$/.test(ZKB.Vision.ocrText(1)));

  /* 人脸库 */
  V.faceList().forEach(f => V.removeFace(f.name));
  check('初始人脸库为空', V.faceList().length === 0);
  let reg = V.registerFace('张小明', 'male', '三年级二班班长', 'data:image/png;base64,AAA');
  check('注册人脸成功', reg.ok === true, reg.msg);
  check('注册后姓名正确', reg.face.name === '张小明');
  check('性别归一为 male', reg.face.gender === 'male');
  check('简介保存正确', reg.face.bio === '三年级二班班长');
  check('人脸照片已保存', /^data:image\//.test(reg.face.img));
  check('人脸库持久化到 localStorage',
    !!win.localStorage.getItem('zkb_faces_v1'));
  check('同名再次注册为更新而非新增',
    (V.registerFace('张小明', 'female', '数学课代表'), V.faceList().length === 1));
  check('更新后性别变为 female', V.findFace('张小明').gender === 'female');
  check('空姓名注册被拒绝', V.registerFace('', 'male', 'x').ok === false);
  reg = V.registerFace('李小红', 'female', '音乐委员');
  check('可注册第二张人脸', V.faceList().length === 2);

  /* 人脸验证 */
  let vf = await ZKB.Vision.verify(1, '张小明');
  check('验证已登记的人脸成功', vf.ok === true, vf.msg);
  check('姓名结果正确', ZKB.Vision.name(1) === '张小明', ZKB.Vision.name(1));
  check('性别结果为中文（女）', ZKB.Vision.gender(1) === '女', ZKB.Vision.gender(1));
  check('简介结果正确', ZKB.Vision.bio(1) === '数学课代表', ZKB.Vision.bio(1));
  vf = await ZKB.Vision.verify(1, '不存在的人');
  check('验证未登记人脸失败', vf.ok === false);
  check('失败时姓名结果为「未识别」', ZKB.Vision.name(1) === '未识别', ZKB.Vision.name(1));
  check('失败时性别结果为「未知」', ZKB.Vision.gender(1) === '未知');

  /* 情绪识别 */
  const emo = ZKB.Vision.emotion(1);
  check('情绪值在五类之内', V.EMOTIONS.indexOf(emo) >= 0, emo);
  check('情绪文本为中文', V.EMOTION_CN[emo] && ZKB.Vision.emotionText(1) === V.EMOTION_CN[emo],
    ZKB.Vision.emotionText(1));
  check('情绪判断积木逻辑一致',
    ZKB.Vision.emotionIs(1, emo) === true &&
    ZKB.Vision.emotionIs(1, emo === 'happy' ? 'sad' : 'happy') === false);
  /* 亮度越极端 → 情绪越可能落到"难过/生气" */
  const dark = V.guessEmotion(0.05), bright = V.guessEmotion(0.95), mid = V.guessEmotion(0.55);
  check('过暗画面情绪不判为平静', dark === 'sad' || dark === 'angry', dark);
  check('过亮画面情绪不判为平静', bright === 'surprise' || bright === 'happy', bright);
  check('适中亮度可判为平静', ['calm', 'happy', 'surprise'].indexOf(mid) >= 0, mid);

  /* 物体识别 */
  r = await ZKB.Vision.objStart(1, 'car');
  check('启动车型识别：返回标签', typeof r === 'string' && r.length > 0, r);
  check('车型识别结果与启动一致', ZKB.Vision.objResult(1, 'car') === r);
  check('置信度为 0~100 数字',
    typeof ZKB.Vision.confidence(1) === 'number' &&
    ZKB.Vision.confidence(1) >= 0 && ZKB.Vision.confidence(1) <= 100,
    ZKB.Vision.confidence(1));
  check('类别不匹配时结果为空（不串味）',
    ZKB.Vision.objResult(1, 'animal') === '', ZKB.Vision.objResult(1, 'animal'));
  for (const k of ['animal', 'plant', 'dish', 'fruit']) {
    const x = await ZKB.Vision.objStart(1, k);
    check('五类均可识别：' + k, V.OBJ_LIB[k].indexOf(x) >= 0, x);
  }
  await ZKB.Vision.objStart(1, 'plant');
  check('物体识别写入通用结果（旧积木 zk_camera_result 可用）',
    ZKB.Vision.objResult(1, 'plant') !== '');

  /* ========== 5. 代码生成 ========== */
  console.log('\n=== 5. 代码生成 ===');
  /* 用项目真实的编译入口 ZKB.genSim / ZKB.genPython（它们自行处理帽子块顶层逻辑） */
  /* 值积木代码用 valueToCode 从宿主积木读取（blockToCode 对孤立值积木返回空）。
   注意：需先清掉 zk_print 的 shadow 占位块，否则 connect 会被 shadow 顶掉。 */
  function attachValue(host, valBl) {
    const inp = host.getInput('V');
    if (!inp) return false;
    try { if (inp.connection.shadowDom) inp.connection.setShadowDom(null); } catch (e) { }
    try { inp.connection.connect(valBl.outputConnection); } catch (e) { return false; }
    return inp.connection.targetConnection === valBl.outputConnection;
  }
  function compileJS(types) {
    const w = new win.Blockly.Workspace();
    const hats = [], vals = [];
    types.forEach(t => {
      const bl = w.newBlock(t);
      /* 值积木的判据是「有 outputConnection」——它同样没有 previousConnection */
      if (bl.outputConnection) vals.push(bl); else hats.push(bl);
    });
    for (let i = 0; i < hats.length - 1; i++) {
      if (hats[i].nextConnection && hats[i + 1].previousConnection) {
        hats[i].nextConnection.connect(hats[i + 1].previousConnection);
      }
    }
    const holders = vals.map(bl => {
      const h = w.newBlock('zk_print');
      attachValue(h, bl);
      return h;
    });
    const code = ZKB.genSim(w);
    const valueCodes = holders.map(h => {
      try { return win.Blockly.JavaScript.valueToCode(h, 'V', win.Blockly.JavaScript.ORDER_NONE); }
      catch (e) { return ''; }
    });
    try { w.clear(); } catch (e) { }
    return { code: code, values: valueCodes, linked: holders.length };
  }
  function compilePY(types) {
    const w = new win.Blockly.Workspace();
    const hats = [], vals = [];
    types.forEach(t => {
      const bl = w.newBlock(t);
      /* 值积木的判据是「有 outputConnection」——它同样没有 previousConnection */
      if (bl.outputConnection) vals.push(bl); else hats.push(bl);
    });
    for (let i = 0; i < hats.length - 1; i++) {
      if (hats[i].nextConnection && hats[i + 1].previousConnection) {
        hats[i].nextConnection.connect(hats[i + 1].previousConnection);
      }
    }
    const holders = vals.map(bl => {
      const h = w.newBlock('zk_print');
      attachValue(h, bl);
      return h;
    });
    const code = ZKB.genPython(w);
    const valueCodes = holders.map(h => {
      try { return win.Blockly.Python.valueToCode(h, 'V', win.Blockly.Python.ORDER_NONE); }
      catch (e) { return ''; }
    });
    try { w.clear(); } catch (e) { }
    return { code: code, values: valueCodes };
  }

  const simJS = compileJS(VISION_TYPES);
  check('仿真 JS：全部 17 个积木均有生成器（无 [undefined] 残留）',
    simJS.code.indexOf('undefined') < 0 &&
    simJS.values.every(c => c && c.indexOf('undefined') < 0), simJS.code);
  check('仿真 JS：调用 S.visionOcrStart', /S\.visionOcrStart\(/.test(simJS.code), simJS.code);
  check('仿真 JS：调用 S.visionFaceVerify', /S\.visionFaceVerify\(/.test(simJS.code));
  check('仿真 JS：调用 S.visionObjStart', /S\.visionObjStart\(/.test(simJS.code));
  check('仿真 JS：调用 S.visionFaceRegister', /S\.visionFaceRegister\(/.test(simJS.code));
  check('仿真 JS：值积木被 zk_print 正确内联（不是 undefined）',
    simJS.values.every(c => /^S\.vision/.test(c)), simJS.values.join(' | '));
  check('仿真 JS：文字结果读 S.visionOcrText',
    simJS.values.some(c => /S\.visionOcrText\(/.test(c)), simJS.values.join(' | '));
  check('仿真 JS：数字结果读 S.visionOcrNumber',
    simJS.values.some(c => /S\.visionOcrNumber\(/.test(c)));
  check('仿真 JS：姓名读 S.visionFaceName',
    simJS.values.some(c => /S\.visionFaceName\(/.test(c)));
  check('仿真 JS：性别读 S.visionFaceGender',
    simJS.values.some(c => /S\.visionFaceGender\(/.test(c)));
  check('仿真 JS：简介读 S.visionFaceBio',
    simJS.values.some(c => /S\.visionFaceBio\(/.test(c)));
  check('仿真 JS：置信度读 S.visionConfidence',
    simJS.values.some(c => /S\.visionConfidence\(/.test(c)));
  check('仿真 JS：车型结果读 S.visionObjResult(...,"car")',
    simJS.values.some(c => /S\.visionObjResult\(1, "car"\)/.test(c)),
    simJS.values.join(' | '));

  const simPY = compilePY(VISION_TYPES);
  check('MicroPython：全部积木均有生成器（无 [undefined] 残留）',
    simPY.code.indexOf('undefined') < 0 &&
    simPY.values.every(c => c && c.indexOf('undefined') < 0), simPY.code);
  check('MicroPython：注入 UART 初始化', /from machine import UART/.test(simPY.code));
  check('MicroPython：注入 _vision_ocr_start 函数', /def _vision_ocr_start/.test(simPY.code));
  check('MicroPython：注入 _vision_face_register 函数', /def _vision_face_register/.test(simPY.code));
  check('MicroPython：注入 _vision_face_verify 函数', /def _vision_face_verify/.test(simPY.code));
  check('MicroPython：注入 _vision_obj_start 函数', /def _vision_obj_start/.test(simPY.code));
  check('MicroPython：注入 _vision_confidence 函数', /def _vision_confidence/.test(simPY.code));
  check('MicroPython：调用 _vision_ocr_start("text")',
    /_vision_ocr_start\('text'\)/.test(simPY.code), simPY.code);
  check('MicroPython：调用 _vision_obj_start("car")',
    /_vision_obj_start\('car'\)/.test(simPY.code));
  check('MicroPython：值积木被正确内联',
    simPY.values.every(c => /^_vision/.test(c)), simPY.values.join(' | '));
  check('MicroPython：姓名读 _vision_face_name()',
    simPY.values.some(c => /_vision_face_name\(\)/.test(c)));
  check('MicroPython：置信度读 _vision_confidence()',
    simPY.values.some(c => /_vision_confidence\(\)/.test(c)));
  check('MicroPython：车型结果读 _vision_obj_result("car")',
    simPY.values.some(c => /_vision_obj_result\("car"\)/.test(c)),
    simPY.values.join(' | '));

  /* ========== 6. 卡片 DOM 结构 ========== */
  console.log('\n=== 6. 两格大卡 DOM 结构 ===');
  SB.setDevices(['camera']);
  await new Promise(r => setTimeout(r, 300));
  const card = doc.querySelector('#card-camera');
  check('AI 摄像头卡片已渲染', !!card);
  check('卡片带 wide 类（跨两列大卡）', card && card.classList.contains('wide'),
    card ? card.className : 'N/A');
  check('卡片 data-dev= camera', card && card.getAttribute('data-dev') === 'camera');
  check('存在纵向三段容器 .cam-wrap', !!card.querySelector('.cam-wrap'));
  check('第一层 .cam-top：左上角图标 + 右侧画面',
    !!card.querySelector('.cam-top') && !!card.querySelector('.cam-logo') &&
    !!card.querySelector('.cam-viewbox'));
  check('第二层 .cam-btns：摄像头按钮行', !!card.querySelector('.cam-btns'));
  check('第三层 .cam-panels：三大识别面板区', !!card.querySelector('.cam-panels'));
  check('外层 .card-icon 已隐藏（图标移到左上角 .cam-logo）',
    card.querySelector('.card-icon') === null || !card.querySelector('.card-icon').offsetParent,
    card.querySelector('.card-icon') ? card.querySelector('.card-icon').className : 'none');
  check('三个识别面板齐全',
    card.querySelectorAll('.cam-panel').length === 3,
    card.querySelectorAll('.cam-panel').length);
  check('文字识别面板含 印刷文字/印刷数字 按钮',
    card.querySelector('[data-vmode="text"]') && card.querySelector('[data-vmode="number"]'));
  check('人脸面板含录入 / 验证按钮',
    card.querySelector('#face-add') && card.querySelector('#face-verify'));
  check('人脸面板含姓名/性别/简介/情绪结果位',
    card.querySelector('#v-face-name') && card.querySelector('#v-face-gender') &&
    card.querySelector('#v-face-bio') && card.querySelector('#v-face-emo'));
  check('物体面板含五类按钮',
    ['car', 'animal', 'plant', 'dish', 'fruit'].every(k => card.querySelector('[data-vcat="' + k + '"]')));
  check('物体面板含结果位与置信度位',
    card.querySelector('#v-vis-obj') && card.querySelector('#v-vis-conf'));
  check('存在「拍照识别」按钮', !!card.querySelector('#cam-shot'));
  check('存在「调用电脑摄像头」按钮', !!card.querySelector('#cam-real'));
  check('存在「上传图片」按钮（模拟摄像头）', !!card.querySelector('#cam-upload'));
  check('存在「清除画面」按钮', !!card.querySelector('#cam-clear'));

  /* 点击交互 */
  card.querySelector('[data-vcat="animal"]').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true }));
  card.querySelector('#cam-shot').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 120));
  check('点击「动物」+ 拍照后，结果位已填充',
    card.querySelector('#v-vis-obj').textContent !== '—',
    card.querySelector('#v-vis-obj').textContent);
  check('置信度位显示 0~100 数值',
    /^\d+$/.test(card.querySelector('#v-vis-conf').textContent),
    card.querySelector('#v-vis-conf').textContent);

  card.querySelector('[data-vmode="number"]').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true }));
  card.querySelector('#cam-shot').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 120));
  check('切换「印刷数字」+ 拍照后，结果位显示数字',
    /^\d+$/.test(card.querySelector('#v-vis-ocr').textContent),
    card.querySelector('#v-vis-ocr').textContent);

  card.querySelector('#face-verify').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 120));
  check('点击人脸验证后，姓名位显示已登记人脸',
    card.querySelector('#v-face-name').textContent === '张小明',
    card.querySelector('#v-face-name').textContent);
  check('人脸库区域列出已登记人脸',
    card.querySelector('#face-list').textContent.indexOf('张小明') >= 0,
    card.querySelector('#face-list').textContent.trim().slice(0, 40));
  check('人脸库列出第二个人脸',
    card.querySelector('#face-list').textContent.indexOf('李小红') >= 0);

  /* 录入对话框 */
  card.querySelector('#face-add').dispatchEvent(
    new win.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 150));
  const dlg = doc.querySelector('#face-dlg');
  check('点击「录入人脸」弹出对话框', !!dlg);
  check('对话框含姓名/性别/简介三个输入',
    dlg && dlg.querySelector('#fd-name') && dlg.querySelector('#fd-gender') &&
    dlg.querySelector('#fd-bio'));
  check('对话框含「上传人脸图片」入口',
    dlg && dlg.querySelector('#fd-file') &&
    dlg.querySelector('#fd-file').getAttribute('accept') === 'image/*');
  check('对话框含「摄像头拍照」入口', dlg && dlg.querySelector('#fd-shoot'));
  if (dlg) {
    dlg.querySelector('#fd-name').value = '王老师';
    dlg.querySelector('#fd-gender').value = 'female';
    dlg.querySelector('#fd-bio').value = '信息科技老师';
    dlg.querySelector('#fd-ok').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 150));
  }
  check('保存后对话框关闭', !doc.querySelector('#face-dlg'));
  check('人脸库新增王老师', V.findFace('王老师') && V.findFace('王老师').bio === '信息科技老师');
  check('新增后人脸库共 3 人', V.faceList().length === 3, V.faceList().length);
  check('新增后卡片人脸列表已刷新',
    card.querySelector('#face-list').textContent.indexOf('王老师') >= 0);

  /* refreshFaceBlocks：工作区内人脸验证积木的姓名下拉应被刷新 */
  const w2 = new win.Blockly.Workspace();
  const vb = w2.newBlock('zk_vision_face_verify');
  ZKB.refreshFaceBlocks();
  const opts = vb.getField('NAME').getOptions().map(o => o[0]);
  check('refreshFaceBlocks 刷新后下拉含已登记人脸',
    opts.indexOf('张小明') >= 0 && opts.indexOf('李小红') >= 0 &&
    opts.indexOf('王老师') >= 0, opts.join('/'));

  /* ========== 7. 清理 ========== */
  console.log('\n=== 7. 清理 ===');
  SB.setDevices([]);
  await new Promise(r => setTimeout(r, 100));
  check('设备可全部清空', doc.querySelectorAll('#sim-devices .dev-card').length === 0);
  V.faceList().forEach(f => V.removeFace(f.name));
  check('人脸库可清空', V.faceList().length === 0);

  console.log('\n' + '='.repeat(62));
  console.log('第十九轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('='.repeat(62));
  server.close();
  process.exit(fail ? 1 : 0);
});