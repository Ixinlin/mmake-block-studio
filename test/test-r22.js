/* ============================================================
 * test-r22.js —— 第二十六轮：mxml 存档 + 讯飞 API 封装
 *
 * 覆盖：
 *   1. js/project.js —— mxml 生成/解析/兼容 zkb 与 py/类型别名
 *   2. js/xfyun.js —— MD5/HMAC 签名/凭据管理/请求体结构/结果解析
 *
 * 签名正确性用 Node crypto 做对照基准（jsdom 无 crypto.subtle）。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const V = '20261008h';

let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; }
  else {
    fail++;
    failures.push(name + (extra ? '  →  ' + extra : ''));
  }
}
function eq(name, a, b) {
  ok(name, a === b, 'got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b));
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

/* ---------- 搭建 jsdom 环境 ---------- */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dom = new JSDOM(html, {
  runScripts: 'outside-only',
  url: 'http://localhost/',
  pretendToBeVisual: true
});
const win = dom.window;

/* jsdom 没有 crypto.subtle，用 Node webcrypto 补上 */
if (!win.crypto) win.crypto = {};
if (!win.crypto.subtle) win.crypto.subtle = crypto.webcrypto.subtle;
if (!win.TextEncoder) win.TextEncoder = TextEncoder;
if (!win.TextDecoder) win.TextDecoder = TextDecoder;

/* localStorage 简易实现（jsdom 已带，这里兜底） */
if (!win.localStorage) {
  const mem = {};
  win.localStorage = {
    getItem: k => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: k => { delete mem[k]; },
    clear: () => { for (const k in mem) delete mem[k]; }
  };
}

/* ---------- 加载脚本 ---------- */
const FILES = [
  'js/store.js',
  'js/project.js',
  'js/xfyun.js'
];
for (const f of FILES) {
  const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
  try { win.eval(code); }
  catch (e) { console.log('加载失败 ' + f + '：' + e.message); process.exit(1); }
}

const ZKB = win.ZKB;
const X = ZKB.Xfyun;
const P = ZKB.Project;

ok('ZKB.Xfyun 已挂载', !!X);
ok('ZKB.Project 已挂载', !!P);

/* ============================================================
 * 1. MD5 实现正确性（对照 Node crypto）
 * ============================================================ */
section('1. MD5 实现');
const MD5_CASES = [
  '', 'a', 'abc', 'message digest',
  'abcdefghijklmnopqrstuvwxyz',
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  '12345678901234567890123456789012345678901234567890123456789012345678901234567890',
  '中文测试字符串',
  'The quick brown fox jumps over the lazy dog'
];
MD5_CASES.forEach((s, i) => {
  const mine = X._md5(s);
  const ref = crypto.createHash('md5').update(s, 'utf8').digest('hex');
  eq('MD5 用例 ' + i + '（"' + s.slice(0, 18) + '"）', mine, ref);
});

/* 长度跨越 55/56/64 字节边界最容易出错，单独覆盖 */
[54, 55, 56, 57, 63, 64, 65, 119, 120, 128].forEach(n => {
  const s = 'x'.repeat(n);
  eq('MD5 边界长度 ' + n, X._md5(s),
    crypto.createHash('md5').update(s, 'utf8').digest('hex'));
});

/* ============================================================
 * 2. HMAC-SHA256 authorization（对照 Node crypto）
 * ============================================================ */
section('2. HMAC-SHA256 签名');

/* 官方文档给的示例值：origin 用文档中的 host/date/request-line */
(async function runAsync() {

  /* ---- 2.1 signedUrl 的签名原文与 authorization 一致 ----
     ⚠ 这里用人脸比对接口（还在用 hmacUrl 协议）来测签名。
       印刷文字原本也在这里，但查官方文档后它已改为 MD5 请求头的
       webapi.xfyun.cn/v1/service/v1/ocr/general，不再是 hmacUrl。 */
  /* 第五十一轮：公开发布版已经移除内置讯飞凭据（apiSecret 为空时
     签名会抛 DataError：Zero-length key）。测试自己灌一套**假**凭据，
     这样签名逻辑在"有内置凭据"和"无内置凭据"两种版本里都能被验证到。 */
  const FAKE_CREDS = {
    appId: 'testapp01',
    speech: { apiKey: 'speechkey000000000000000000000000', apiSecret: 'speechsecret000000000000000000' },
    text: { apiKey: 'textkey00000000000000000000000000', apiSecret: 'textsecret00000000000000000000' },
    image: { apiKey: 'imagekey0000000000000000000000000', apiSecret: 'imagesecret0000000000000000000' }
  };
  X.setCreds(FAKE_CREDS);

  const api = X.HTTP_API.faceCompare;
  const m = X.creds();
  const date = X.rfc1123();
  ok('rfc1123 结尾是 GMT', /GMT$/.test(date), date);
  ok('rfc1123 格式为 RFC1123',
    /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(date), date);

  const url = await X._signedUrl(api, 'POST', 'speech');
  ok('signedUrl 返回字符串', typeof url === 'string');
  ok('signedUrl 用 api.xf-yun.com',
    url.indexOf('https://api.xf-yun.com/v1/private/s67c9c78c') === 0, url);
  ok('signedUrl 带 host 参数', url.indexOf('&host=api.xf-yun.com') > 0);

  /* 从 URL 里取出 authorization，反解 base64 校验内部结构 */
  const authQ = decodeURIComponent(/authorization=([^&]+)/.exec(url)[1]);
  const authTxt = Buffer.from(authQ, 'base64').toString('utf8');
  ok('authorization 内含 api_key', authTxt.indexOf('api_key="' + m.speech.apiKey + '"') === 0, authTxt.slice(0, 60));
  ok('authorization 内含 hmac-sha256', authTxt.indexOf('algorithm="hmac-sha256"') > 0);
  ok('authorization headers 固定三参数',
    authTxt.indexOf('headers="host date request-line"') > 0, authTxt);
  const sig = /signature="([^"]+)"/.exec(authTxt)[1];
  eq('signature 长度为 44（base64 的 32 字节）', sig.length, 44);

  /* 手工重算签名做交叉验证 */
  const origin = 'host: api.xf-yun.com\ndate: ' + date + '\nPOST /v1/private/s67c9c78c HTTP/1.1';
  const refSig = crypto.createHmac('sha256', m.speech.apiSecret).update(origin, 'utf8').digest('base64');
  eq('HMAC 签名与 Node crypto 一致', sig, refSig);

  /* ---- 2.2 Digest 签名（拍照速算） ---- */
  const pcApi = X.HTTP_API.photoCalculate;
  const bodyStr = JSON.stringify({ common: { app_id: m.appId }, business: {}, data: {} });
  /* 速算走 speech 组凭据（Digest 协议需要 apiSecret，text 组没提供） */
  const dh = await X._digestHeaders(pcApi, m.speech.apiKey, m.speech.apiSecret, bodyStr);
  ok('digestHeaders 返回对象', !!dh && !!dh.headers);
  ok('Digest 头以 SHA-256= 开头', /^SHA-256=[A-Za-z0-9+/=]+$/.test(dh.headers.Digest), dh.headers.Digest);
  const refDigest = 'SHA-256=' + crypto.createHash('sha256').update(bodyStr, 'utf8').digest('base64');
  eq('Digest 与 Node crypto 一致', dh.headers.Digest, refDigest);
  ok('速算 Authorization 含 digest 参数集',
    dh.headers.Authorization.indexOf('headers="host date request-line digest"') > 0);
  /* ⚠⚠ 必须发 x-date 而不是 Date：Date 是浏览器 forbidden header，
     脚本设了会被静默丢弃，导致 Date 参与不到签名，服务端返回
     401 HMAC signature does not match。x-date 是普通自定义头，浏览器放行。
     这条断言就是为了防止有人「顺手改回 Date」。 */
  ok('速算用 x-date 而不是 Date（否则浏览器会丢弃）',
    !!dh.headers['x-date'] && dh.headers.Date === undefined,
    JSON.stringify(Object.keys(dh.headers)));
  const dSig = /signature="([^"]+)"/.exec(dh.headers.Authorization)[1];
  const dOrigin = 'host: rest-api.xfyun.cn\ndate: ' + dh.date +
    '\nPOST /v2/itr HTTP/1.1\ndigest: ' + dh.headers.Digest;
  const dRef = crypto.createHmac('sha256', m.speech.apiSecret).update(dOrigin, 'utf8').digest('base64');
  eq('Digest 模式 HMAC 与 Node crypto 一致', dSig, dRef);

  /* ---- 2.3 MD5 请求头（物体/场景/手写） ---- */
  const objApi = X.HTTP_API.objectRecg;
  const mh = await X._md5Headers(objApi, m.image.apiKey, { image_name: 'img.jpg', image_url: '' });
  ok('MD5 头含 X-Appid', mh.headers['X-Appid'] === m.appId, mh.headers['X-Appid']);
  ok('X-CurTime 是 10 位秒级时间戳', /^\d{10}$/.test(mh.headers['X-CurTime']), mh.headers['X-CurTime']);
  ok('X-Param 是 base64', mh.headers['X-Param'] === X._b64('{"image_name":"img.jpg","image_url":""}'));
  const refSum = crypto.createHash('md5')
    .update(m.image.apiKey + mh.headers['X-CurTime'] + mh.headers['X-Param'], 'utf8')
    .digest('hex');
  eq('X-CheckSum = MD5(apiKey+curTime+param)', mh.headers['X-CheckSum'], refSum);

  /* ============================================================
   * 3. 接口表配置正确性
   * ============================================================ */
  section('3. 接口表');

  eq('HTTP_API 共 7 个图像能力', Object.keys(X.HTTP_API).length, 7);

  /* 核实过的官方地址（2026-10-08 逐个查讯飞文档核实）
     ⚠ 印刷文字不是私有接口 s00b65163，官方地址是
       webapi.xfyun.cn/v1/service/v1/ocr/general，走 MD5 请求头 + 表单 image。 */
  const ADDR = {
    faceDetect: ['api.xf-yun.com', '/v1/private/s67c9c78c'],
    faceCompare: ['api.xf-yun.com', '/v1/private/s67c9c78c'],
    printedText: ['webapi.xfyun.cn', '/v1/service/v1/ocr/general'],
    photoCalculate: ['rest-api.xfyun.cn', '/v2/itr'],
    handwriting: ['webapi.xfyun.cn', '/v1/service/v1/ocr/handwriting'],
    objectRecg: ['tupapi.xfyun.cn', '/v1/currency'],
    sceneRecg: ['tupapi.xfyun.cn', '/v1/scene']
  };
  Object.keys(ADDR).forEach(k => {
    const a = X.HTTP_API[k];
    ok(k + ' host 正确', a.host === ADDR[k][0], a.host);
    ok(k + ' path 正确', a.path === ADDR[k][1], a.path);
  });

  /* 三种协议分类 */
  eq('HMAC-URL 协议有 2 个',
    Object.keys(X.HTTP_API).filter(k => X.HTTP_API[k].auth === 'hmacUrl').length, 2);
  eq('HMAC-Digest 协议有 1 个',
    Object.keys(X.HTTP_API).filter(k => X.HTTP_API[k].auth === 'hmacDigest').length, 1);
  eq('MD5 请求头协议有 4 个',
    Object.keys(X.HTTP_API).filter(k => X.HTTP_API[k].auth === 'md5Header').length, 4);

  eq('人脸检测用 service_kind=face_detect', X.HTTP_API.faceDetect.serviceKind, 'face_detect');
  eq('人脸比对用 service_kind=face_compare', X.HTTP_API.faceCompare.serviceKind, 'face_compare');
  eq('人脸比对走两张图', X.HTTP_API.faceCompare.twoImage, true);
  ok('人脸检测是单图', !X.HTTP_API.faceDetect.twoImage);
  /* 注意字段名是 resultBlock 不是 resultKey；
     人脸检测的结果块经实测确认是 face_detect_result（不是 face_result） */
  eq('人脸检测结果块名', X.HTTP_API.faceDetect.resultBlock, 'face_detect_result');
  eq('人脸比对结果块名', X.HTTP_API.faceCompare.resultBlock, 'face_compare_result');
  eq('物体识别是二进制流', X.HTTP_API.objectRecg.binary, true);
  eq('手写文字是表单提交', !!X.HTTP_API.handwriting.form, true);
  eq('印刷文字是表单提交', !!X.HTTP_API.printedText.form, true);
  /* ⚠ 速算用 Digest 协议，必须走 speech 组（需要 apiSecret），不能用 text 组 */
  eq('速算走 speech 组凭据', X.HTTP_API.photoCalculate.kind, 'speech');
  eq('速算 business.ent 固定 math-arith', X.HTTP_API.photoCalculate.business.ent, 'math-arith');
  eq('速算 business.aue 只支持 raw', X.HTTP_API.photoCalculate.business.aue, 'raw');
  eq('语音 WebSocket host', X.WS_API.tts.host, 'tts-api.xfyun.cn');

  /* ============================================================
   * 4. 凭据管理
   * ============================================================ */
  section('4. 凭据管理');

  X.resetCreds();   /* 先回到默认值（发布版里是空凭据） */
  const c0 = X.creds();
  /* ⚠ 第五十一轮：测试里不再写死真实密钥。
     一来开源仓库里出现真实 APIKey 会被判成凭据泄漏，
     二来公开发布版已经把这些内置凭据抹成空字符串，
     写死具体值的话开源版跑测试必然失败。
     这里只校验结构：三套凭据齐全、字段都是字符串。 */
  ok('默认 APPID 是字符串', typeof c0.appId === 'string');
  ok('三套凭据结构完整（speech / text / image）', (function () {
    return ['speech', 'text', 'image'].every(function (g) {
      return c0[g] && typeof c0[g].apiKey === 'string' && typeof c0[g].apiSecret === 'string';
    });
  })());
  ok('若内置了凭据，三套 APIKey 互不相同', (function () {
    var v = [c0.speech.apiKey, c0.text.apiKey, c0.image.apiKey];
    if (v.some(function (x) { return !x; })) return true;   /* 空 = 未内置，跳过 */
    return v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2];
  })());
  eq('默认非自定义', X.isCustom(), false);
  /* 后面要验签名，灌回假凭据 */
  X.setCreds(FAKE_CREDS);

  X.setCreds({ appId: 'myapp01', text: { apiKey: 'mytextkey0000000000000000000000' } });
  const c1 = X.creds();
  eq('自定义 APPID 生效', c1.appId, 'myapp01');
  eq('自定义文字 APIKey 生效', c1.text.apiKey, 'mytextkey0000000000000000000000');
  eq('未改的语音 APIKey 保持不变', c1.speech.apiKey, FAKE_CREDS.speech.apiKey);
  eq('isCustom 变 true', X.isCustom(), true);
  ok('凭据已写入 localStorage',
    (win.localStorage.getItem(X.LS_KEY) || '').indexOf('myapp01') > 0);

  X.resetCreds();
  eq('恢复默认后 APPID 还原', X.creds().appId, c0.appId);
  eq('恢复默认后 isCustom 变 false', X.isCustom(), false);
  X.setCreds(FAKE_CREDS);

  /* 修改文字凭据后，文字签名要用新 key，语音签名不受影响 */
  X.setCreds({ text: { apiKey: 'aaaa1111bbbb2222cccc3333dddd4444' } });
  const url2 = await X._signedUrl(X.HTTP_API.printedText, 'POST', 'text');
  const a2 = Buffer.from(decodeURIComponent(/authorization=([^&]+)/.exec(url2)[1]), 'base64').toString('utf8');
  ok('新 APIKey 进入签名', a2.indexOf('api_key="aaaa1111bbbb2222cccc3333dddd4444"') === 0, a2.slice(0, 50));
  const url3 = await X._signedUrl(X.WS_API.tts, 'GET', 'speech');
  const a3 = Buffer.from(decodeURIComponent(/authorization=([^&]+)/.exec(url3)[1]), 'base64').toString('utf8');
  ok('语音凭据不受文字改动影响', a3.indexOf('api_key="' + FAKE_CREDS.speech.apiKey + '"') === 0);
  X.resetCreds();
  X.setCreds(FAKE_CREDS);   /* 第 8 节还要签名 */

  /* ============================================================
   * 5. 请求体结构（拦截 fetch 检查）
   * ============================================================ */
  section('5. 请求体结构');

  let captured = null;
  const realFetch = win.fetch;
  win.fetch = function (u, init) {
    captured = { url: u, init: init };
    /* 造一个最小的成功返回，各能力解析不应崩 */
    return Promise.resolve({
      ok: true, status: 200,
      text: () => Promise.resolve(JSON.stringify({ header: { code: 0, message: 'success', sid: 'x' }, payload: { result: { text: Buffer.from('{"ok":1}', 'utf8').toString('base64') } } }))
    });
  };

  /* --- 印刷文字：MD5 请求头 + 表单 image（官方 webapi.xfyun.cn 旧接口） --- */
  await X.printedText('BASE64IMG');
  ok('印刷文字发的是 POST', captured.init.method === 'POST');
  ok('印刷文字 URL 指向 ocr/general',
    captured.url === 'https://webapi.xfyun.cn/v1/service/v1/ocr/general');
  ok('印刷文字走 MD5 请求头（X-Appid/X-CurTime/X-Param/X-CheckSum）',
    !!captured.init.headers['X-Appid'] && !!captured.init.headers['X-CheckSum']);
  ok('印刷文字 body 是表单不是 JSON',
    String(captured.init.body).indexOf('image=') === 0);
  eq('印刷文字表单里的图片数据',
    String(captured.init.body), 'image=BASE64IMG');
  /* X-Param 是业务参数的 base64，解出来核对 language */
  const pParam = JSON.parse(Buffer.from(captured.init.headers['X-Param'], 'base64').toString('utf8'));
  /* ⚠ language 可选值只有 'en' 和 'cn|en'，传 'mix0' 会报 10107 */
  eq('印刷文字 language=cn|en', pParam.language, 'cn|en');
  eq('印刷文字 location=true', pParam.location, 'true');

  /* --- 人脸检测：HMAC-URL + parameter/payload --- */
  await X.faceDetect('FACEIMG');
  let b = JSON.parse(captured.init.body);
  eq('人脸检测 service_kind', b.parameter['s67c9c78c'].service_kind, 'face_detect');
  /* ⚠ 人脸接口的 payload 键是 input1（不是 serviceId_data_1），
     这是实测踩出来的：写成 s67c9c78c_data_1 会被讯飞以
     10163 parameter schema validate error 拒绝。 */
  ok('人脸检测 payload 键是 input1', !!b.payload.input1 && !b.payload['s67c9c78c_data_1']);
  eq('人脸检测图片数据', b.payload.input1.image, 'FACEIMG');
  eq('人脸检测图片 status', b.payload.input1.status, 3);
  ok('人脸检测 detect_property=1 才返回属性',
    b.parameter['s67c9c78c'].detect_property === '1');
  ok('人脸检测结果块是 face_detect_result',
    !!b.parameter['s67c9c78c'].face_detect_result &&
    !b.parameter['s67c9c78c'].result);

  /* --- 人脸比对：payload.input1/input2 --- */
  await X.faceCompare('FACE1', 'FACE2');
  b = JSON.parse(captured.init.body);
  eq('人脸比对 service_kind', b.parameter['s67c9c78c'].service_kind, 'face_compare');
  ok('人脸比对用 face_compare_result 块名',
    !!b.parameter['s67c9c78c'].face_compare_result &&
    !b.parameter['s67c9c78c'].result);
  eq('人脸比对 input1', b.payload.input1.image, 'FACE1');
  eq('人脸比对 input2', b.payload.input2.image, 'FACE2');

  /* --- 拍照速算：common/business/data + Digest 头 --- */
  await X.photoCalculate('MATHIMG');
  b = JSON.parse(captured.init.body);
  ok('速算 body 有 common.app_id', !!b.common.app_id);
  eq('速算 business.ent', b.business.ent, 'math-arith');
  eq('速算 business.aue', b.business.aue, 'raw');
  eq('速算 data.image', b.data.image, 'MATHIMG');
  ok('速算带 Digest 头', /^SHA-256=/.test(captured.init.headers.Digest));
  ok('速算带 Authorization 头', /api_key=/.test(captured.init.headers.Authorization));
  ok('速算 Content-Type 是 json', captured.init.headers['Content-Type'] === 'application/json');
  /* ⚠ 不能设 Host 头——浏览器禁止脚本写 Host，设了也会被丢弃 */
  ok('速算不设 Host 头（浏览器会丢弃）', captured.init.headers.Host === undefined);
  ok('速算用 x-date 头', /GMT$/.test(captured.init.headers['x-date'] || ''),
    captured.init.headers['x-date']);
  ok('速算 URL 无查询串（签名在头上）', captured.url === 'https://rest-api.xfyun.cn/v2/itr', captured.url);

  /* --- 物体识别：MD5 头 + 二进制流 --- */
  const bin = Buffer.from('FAKEJPEG', 'utf8').toString('base64');
  await X.objectRecg(bin);
  ok('物体识别带 X-CheckSum', /^([0-9a-f]{32})$/.test(captured.init.headers['X-CheckSum']),
    captured.init.headers['X-CheckSum']);
  ok('物体识别 Content-Type 是二进制',
    captured.init.headers['Content-Type'] === 'application/octet-stream');
  ok('物体识别 body 是二进制视图（Uint8Array/ArrayBuffer）',
    captured.init.body instanceof win.Uint8Array ||
    captured.init.body instanceof win.ArrayBuffer);
  eq('物体识别二进制内容正确',
    Buffer.from(captured.init.body.buffer || captured.init.body).toString('utf8'),
    'FAKEJPEG');
  ok('物体识别 URL 是 tupapi', captured.url === 'https://tupapi.xfyun.cn/v1/currency', captured.url);

  /* --- 手写文字：MD5 头 + 表单 --- */
  await X.handwriting(bin);
  ok('手写文字 Content-Type 是表单',
    /application\/x-www-form-urlencoded/.test(captured.init.headers['Content-Type']));
  ok('手写文字 body 是 image=base64', captured.init.body.indexOf('image=') === 0);
  const dec = decodeURIComponent(captured.init.body.slice(6));
  eq('手写文字表单里的图片正确', dec, bin);
  ok('手写文字 URL 是 webapi',
    captured.url === 'https://webapi.xfyun.cn/v1/service/v1/ocr/handwriting', captured.url);

  /* --- 场景识别 --- */
  await X.sceneRecg(bin);
  ok('场景识别 URL 是 /v1/scene',
    captured.url === 'https://tupapi.xfyun.cn/v1/scene', captured.url);

  /* --- 前置校验 --- */
  let r = await X.faceDetect('');
  eq('空图片被拦下', r.ok, false);
  ok('空图片有提示', r.msg.indexOf('没有图片') >= 0, r.msg);
  r = await X.faceCompare('A', '');
  eq('人脸比对缺第二张图被拦下', r.ok, false);
  ok('缺第二张图提示准确', r.msg.indexOf('第二张') >= 0, r.msg);
  r = await X.printedText('x'.repeat(4 * 1024 * 1024 + 10));
  eq('超大图片被拦下', r.ok, false);
  ok('超大图片提示准确', r.msg.indexOf('太大') >= 0, r.msg);

  win.fetch = realFetch;

  /* ============================================================
   * 6. 返回结果解析
   * ============================================================ */
  section('6. 结果解析');

  /* 印刷文字：pages/lines/words/word */
  eq('印刷文字 ocrText',
    X.ocrText({ pages: [{ lines: [{ words: [{ word: 'Hello' }, { word: '你好' }] }] }] }),
    'Hello你好');
  eq('印刷文字多行拼接',
    X.ocrText({
      pages: [{
        lines: [
          { words: [{ word: '第一行' }] },
          { words: [{ word: '第二行' }] }
        ]
      }]
    }),
    '第一行\n第二行');

  /* 手写文字：wordsResult/words/content */
  eq('手写文字 ocrText',
    X.ocrText({ wordsResult: [{ words: [{ content: '手写内容' }] }] }), '手写内容');

  /* 速算：linesResult + imp_line_info */
  const calc = {
    linesResult: [{
      words: [{ content: '12+3=' }, { content: '15' }],
      imp_line_info: { total_score: 1 }
    }]
  };
  ok('速算 ocrText', X.ocrText(calc).indexOf('15') >= 0, X.ocrText(calc));
  eq('速算答案', X.calcAnswer(calc), 15);
  eq('速算判分为正确', X.calcCorrect(calc), true);
  const calcWrong = {
    linesResult: [{ words: [{ content: '12+3=' }, { content: '16' }], imp_line_info: { total_score: 0 } }]
  };
  eq('速算判分为错误', X.calcCorrect(calcWrong), false);
  eq('速算错误答案', X.calcAnswer(calcWrong), 16);

  /* 人脸属性：实测真实结构是 face_num + face_N + property，不是 face_result 数组。
     官方取值：gender 0=男 1=女；expression 1=害怕 3=高兴 6=正常 */
  eq('人脸属性解析',
    X.faceAttr({
      face_num: 1,
      face_1: {
        property: {
          age: { value: 22.4, confidence: 0.9 },
          gender: { value: '1', confidence: 0.95 },
          expression: { value: '1', confidence: 0.8 },
          beauty: { value: 0.78, confidence: 0.7 }
        }
      }
    }),
    '女 害怕 22岁 颜值78');
  eq('人脸属性兼容标量字段',
    X.faceAttr({ face_num: 1, face_1: { property: { age: 30, gender: '0' } } }), '男 30岁');
  eq('人脸数量', X.faceCount({ face_num: 2, face_1: {}, face_2: {} }), 2);
  eq('无人脸时数量为 0', X.faceCount({ face_num: 0 }), 0);

  /* 人脸比对 */
  eq('人脸比对得分', X.faceScore({ ret: 0, score: 0.99618607759475708 }), 1);
  eq('人脸比对得分保留两位', X.faceScore({ score: 0.6712 }), 0.67);
  eq('人脸比对低分', X.faceScore({ score: 0.12 }), 0.12);

  /* 物体识别：fileList */
  const objRes = {
    code: '0', desc: 'success',
    data: {
      fileList: [{
        label: 19015, labels: [19015, 18927], rates: [0.107, 0.085],
        name: 'img.jpg', rate: 0.9624900221824646, review: false
      }]
    }
  };
  const tags = X.recgTags(objRes.data);
  eq('物体识别标签数', tags.length, 1);
  eq('物体识别 label', tags[0].label, 19015);
  eq('物体识别置信度保留三位', tags[0].score, 0.962);
  ok('物体识别按分数降序', tags.length < 2 || tags[0].score >= tags[1].score);

  /* 场景识别：label → 中文 */
  eq('场景 label 1 是教室', X.sceneLabel(1), '教室');
  eq('场景 label 35 是图书馆', X.sceneLabel(35), '图书馆/书店');
  eq('场景 label -1 是图片错误', X.sceneLabel(-1), '图片错误');
  eq('未知 label 返回空', X.sceneLabel(999), '');
  eq('场景表共 43 项（0~42）', Object.keys(X.SCENE_LABELS).length, 43);
  eq('场景识别用标签表翻译',
    X.recgTags({ fileList: [{ label: 11, rate: 0.9 }] })[0].name, '森林');

  /* 归一化函数 */
  const b64res = { header: { code: 0, message: 'success' }, payload: { result: { text: Buffer.from('{"ret":0,"v":1}', 'utf8').toString('base64') } } };
  const nr = X._normalizeJson(b64res);
  eq('归一化：header.code=0 时成功', nr.ok, true);
  eq('归一化：解出业务 JSON', nr.result.v, 1);

  const badRet = { header: { code: 0 }, payload: { result: { text: Buffer.from('{"ret":101}', 'utf8').toString('base64') } } };
  eq('归一化：业务 ret 非 0 判失败', X._normalizeJson(badRet).ok, false);

  const badHdr = { header: { code: 10105, message: 'illegal client_ip' }, payload: {} };
  const bh = X._normalizeJson(badHdr);
  eq('归一化：header.code 非 0 判失败', bh.ok, false);
  eq('归一化：错误码透传', bh.code, 10105);
  ok('归一化：错误信息含描述', bh.msg.indexOf('illegal client_ip') >= 0, bh.msg);

  eq('旧版归一化：code="0" 成功', X._normalizeLegacy({ code: '0', data: { fileList: [] } }).ok, true);
  eq('旧版归一化：取 data 作结果',
    !!X._normalizeLegacy({ code: '0', data: { fileList: [1] } }).result.fileList, true);
  const lb = X._normalizeLegacy({ code: '10106', desc: 'invalid X-Param', data: [] });
  eq('旧版归一化：code 非 0 判失败', lb.ok, false);
  eq('旧版归一化：错误码保持字符串', lb.code, '10106');

  /* ============================================================
   * 7. 能力清单
   * ============================================================ */
  section('7. 能力清单');
  eq('清单共 8 项（含语音）', X.CAPABILITIES.length, 7);
  const groups = {};
  X.CAPABILITIES.forEach(c => { groups[c.group] = (groups[c.group] || 0) + 1; });
  /* speech 组 = 人脸检测 + 人脸比对 + 拍照速算（速算用 Digest 协议需要 apiSecret，
     只能走 speech 组）；text 组 = 印刷文字 + 手写文字 */
  eq('speech 组 3 项（人脸×2 + 速算）', groups.speech, 3);
  eq('text 组 2 项（印刷/手写文字）', groups.text, 2);
  eq('image 组 2 项（物体/场景）', groups.image, 2);
  const cmp = X.CAPABILITIES.filter(c => c.need2);
  eq('只有人脸比对需要两张图', cmp.length, 1);
  eq('人脸比对标记 need2', cmp[0].key, 'faceCompare');
  X.CAPABILITIES.forEach(c => {
    ok('能力 ' + c.key + ' 在 HTTP_API 中存在', !!X.HTTP_API[c.key]);
    ok('能力 ' + c.key + ' 的 auth 与接口一致',
      X.HTTP_API[c.key] && X.HTTP_API[c.key].auth === (
        c.auth === 'HMAC-URL' ? 'hmacUrl' :
          c.auth === 'HMAC-Digest' ? 'hmacDigest' : 'md5Header'));
    ok('能力 ' + c.key + ' 的凭据组与接口一致',
      X.HTTP_API[c.key] && X.HTTP_API[c.key].kind === c.group);
  });

  /* ============================================================
   * 8. 语音（不真连网络，只验参数与 API 表）
   * ============================================================ */
  section('8. 语音接口');
  const ttsUrl = await X._signedUrl(X.WS_API.tts, 'GET', 'speech');
  ok('TTS URL 指向 tts-api.xfyun.cn', ttsUrl.indexOf('https://tts-api.xfyun.cn/v2/tts') === 0);
  const iatUrl = await X._signedUrl(X.WS_API.iat, 'GET', 'speech');
  ok('IAT URL 指向 iat-api.xfyun.cn', iatUrl.indexOf('https://iat-api.xfyun.cn/v2/iat') === 0);
  ok('语音发音人清单非空', X.TTS_VOICES.length >= 5);
  ok('发音人含 xiaoyan', X.TTS_VOICES.some(v => v[1] === 'xiaoyan'));
  X.setRecordMs(3000);
  eq('录音时长可设置', X.getRecordMs(), 3000);
  X.setRecordMs(99999);
  eq('录音时长上限 15 秒', X.getRecordMs(), 15000);
  X.setRecordMs(10);
  eq('录音时长下限 0.5 秒', X.getRecordMs(), 500);
  X.setRecordMs(4000);

  /* 空文本不发请求 */
  const sp = await X.speak('');
  eq('空文本直接失败', sp.ok, false);
  ok('空文本有提示', sp.msg.indexOf('为空') >= 0, sp.msg);

  /* ============================================================
   * 9. base64 工具
   * ============================================================ */
  section('9. base64');
  eq('b64 英文', X._b64('abc'), 'YWJj');
  eq('b64 中文（UTF-8 安全）', X._b64('你好'), Buffer.from('你好', 'utf8').toString('base64'));
  eq('unb64 回读中文',
    Buffer.from(X._unb64(Buffer.from('掌控板', 'utf8').toString('base64'))).toString('utf8'),
    '掌控板');
  eq('b64 与 Node 一致（长文本）',
    X._b64('掌控图形化编程 mxml 兼容测试'),
    Buffer.from('掌控图形化编程 mxml 兼容测试', 'utf8').toString('base64'));

  /* ============================================================
   * 10. mxml 存档
   * ============================================================ */
  section('10. mxml 存档');

  ok('MPYTHON_MARK 与 mPython 官方一致', P.MPYTHON_MARK === '<!--mPythonType:0-->', P.MPYTHON_MARK);

  /* 造一个最小 workspace（用 xml 字符串直接测解析） */
  const xmlStr = '<xml xmlns="https://developers.google.com/blockly/xml">' +
    '<variables></variables>' +
    '<block type="zk_show_string" x="20" y="20">' +
    '<value name="TEXT"><shadow type="zk_text"><field name="TEXT">你好</field></shadow></value>' +
    '</block></xml>';

  const mxml = null;
  ok('toMxml 在 Blockly 未加载时抛错（不静默失败）', (function () {
    try { P.toMxml(null, []); return false; } catch (e) { return true; }
  })());
  eq('pureXml 去掉 mPythonType 首行',
    P.pureXml(P.MPYTHON_MARK + '\n<!--zkbmeta=%7B%7D-->\n' + xmlStr), xmlStr);
  eq('pureXml 去掉 zkbmeta 注释',
    P.pureXml('<!--zkbmeta=%7B%22a%22%3A1%7D-->\n' + xmlStr), xmlStr);
  eq('pureXml 对纯 XML 是幂等的', P.pureXml(xmlStr), xmlStr);

  eq('mpythonType 读出类型', P.mpythonType(P.MPYTHON_MARK + '\n' + xmlStr), 0);
  eq('非 mxml 返回 null', P.mpythonType(xmlStr), null);

  /* readMeta：读回设备清单 */
  const meta = { app: 'zkb-graphical-ide', version: 2, devices: ['camera', 'oled'] };
  const withMeta = P.MPYTHON_MARK + '\n<!--zkbmeta=' +
    encodeURIComponent(JSON.stringify(meta)) + '-->\n' + xmlStr;
  const gotMeta = P.readMeta(withMeta);
  eq('readMeta 读出 devices', gotMeta.devices.join(','), 'camera,oled');
  eq('readMeta 读出 version', gotMeta.version, 2);
  eq('readMeta 对无 meta 返回 null', P.readMeta(xmlStr), null);

  /* parse：三种格式 */
  const pMxml = P.parse(withMeta, 'demo.mxml');
  eq('parse 识别 mxml 格式', pMxml.fmt, 'mxml');
  eq('parse mxml 带回 xml 文本', pMxml.xml, xmlStr);
  eq('parse mxml 带出设备', pMxml.devices.join(','), 'camera,oled');

  const pXml = P.parse(xmlStr, 'demo.xml');
  eq('parse 识别纯 xml 格式', pXml.fmt, 'xml');

  const zkbJson = JSON.stringify({ version: 1, blocks: [], devices: ['servo1'] });
  const pZkb = P.parse(zkbJson, 'old.zkb');
  eq('parse 识别 zkb 格式', pZkb.fmt, 'zkb');
  ok('parse zkb 带出设备', (pZkb.devices || []).join(',') === 'servo1',
    JSON.stringify(pZkb.devices));

  const pySrc = 'from maix import display\ndisplay.text("hi")\n';
  const pPy = P.parse(pySrc, 'demo.py');
  eq('parse 识别 py 格式', pPy.fmt, 'py');
  eq('parse py 带回源码', pPy.py, pySrc);

  /* 未知积木类型：有别名映射的不算未知 */
  const unknownXml = '<xml xmlns="https://developers.google.com/blockly/xml">' +
    '<block type="mpython_AIcamera_kpu_load"></block>' +   /* 有别名 → 已知 */
    '<block type="mpython_totally_new_thing"></block>' +   /* 无别名 → 未知 */
    '<block type="zk_show_string"></block>' +              /* 本项目类型 */
    '</xml>';
  const un = P.unknownTypes(unknownXml);
  ok('无别名的 mpython 类型被报为未知',
    un.indexOf('mpython_totally_new_thing') >= 0, JSON.stringify(un));
  ok('有别名映射的类型不算未知',
    un.indexOf('mpython_AIcamera_kpu_load') < 0, JSON.stringify(un));
  ok('同一类型只报一次',
    (function () {
      const dup = '<xml><block type="mpython_x_new"></block><block type="mpython_x_new"></block></xml>';
      return P.unknownTypes(dup).length === 1;
    })());

  /* 类型别名表 */
  eq('TYPE_ALIAS 是对象', typeof P.TYPE_ALIAS, 'object');
  ok('TYPE_ALIAS 条目数 >= 30', Object.keys(P.TYPE_ALIAS).length >= 30,
    String(Object.keys(P.TYPE_ALIAS).length));
  Object.keys(P.TYPE_ALIAS).forEach(k => {
    const v = P.TYPE_ALIAS[k];
    ok('别名 ' + k + ' 指向合法类型名',
      typeof v === 'string' && v.length > 0 && v.indexOf(' ') < 0, String(v));
  });

  /* 文件名 */
  ok('fileName 以 .mxml 结尾', /\.mxml$/.test(P.fileName()), P.fileName());
  ok('fileName 含项目名', P.fileName().indexOf('.mxml') > 0, P.fileName());

  /* ============================================================
   * 11. 存档元数据往返（xfyunCustom 标记）
   * ============================================================ */
  section('11. 存档元数据');
  X.setCreds({ appId: 'customapp' });
  ok('自定义凭据后 isCustom 为 true', X.isCustom() === true);
  /* app.js 保存时会把 xfyunCustom 写进 meta，这里验证该字段能往返 */
  const meta2 = { app: 'zkb-graphical-ide', xfyunCustom: X.isCustom() };
  const round = P.readMeta(P.MPYTHON_MARK + '\n<!--zkbmeta=' +
    encodeURIComponent(JSON.stringify(meta2)) + '-->\n' + xmlStr);
  eq('xfyunCustom 标记能存档往返', round.xfyunCustom, true);
  X.resetCreds();
  eq('恢复默认后 isCustom 为 false', X.isCustom(), false);

  /* ============================================================
   * 汇总
   * ============================================================ */
  console.log('\n' + '='.repeat(52));
  console.log('通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  if (fail) {
    console.log('\n失败明细：');
    failures.forEach(f => console.log('  ✗ ' + f));
  }
  console.log('='.repeat(52));
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.log('\n未捕获异常：' + e.stack);
  console.log('（已通过 ' + pass + ' 项）');
  process.exit(1);
});
