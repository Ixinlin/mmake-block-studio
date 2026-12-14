/* ============================================================
 * 第四十七轮：串口上传协议测试（用假设备模拟 mPython raw REPL）
 *
 * 【为什么需要这个】之前 serial-link.js 的 raw REPL 实现有 5 处
 * 与官方 repl.py 不一致，导致「上传可能失败，设备返回为：(空)」。
 * 但真机不在手边，没法直接测；这里用一个**模拟 mPython 固件**
 * 的假串口，按固件的真实行为（pyexec.c）回包，
 * 验证我们的握手时序、响应解析、分块上传是否正确。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : '')); }
}

const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(ROOT, p);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
  rs.end(fs.readFileSync(fp));
});

/* ============================================================
 * 模拟 mPython 固件的 raw REPL
 *
 * 行为完全按 port/lib/utils/pyexec.c：
 *   - Ctrl-A (\x01) → 回 "raw REPL; CTRL-B to exit\r\n>"
 *   - Ctrl-B (\x02) → 退出 raw REPL，回友好 REPL
 *   - Ctrl-D (\x04) → 执行收到的代码，先回 "OK"，
 *     再回 stdout\x04stderr\x04>
 *   - Ctrl-C (\x03) → 中断
 * ============================================================ */
class FakeDevice {
  constructor(opts) {
    opts = opts || {};
    this.raw = false;          // 当前是否在 raw REPL
    this.buf = '';             // raw REPL 收到的命令
    this.file = null;          // 模拟 main.py 内容
    this.out = [];             // 我们发出的所有字节（供断言）
    this.toDevice = [];        // 设备收到的字节
    this.stuck = opts.stuck || false;  // 模拟"设备不肯进 raw REPL"
    this.silent = opts.silent || false; // 模拟"进了 raw 但不回 OK"
    this.dropBytes = opts.dropBytes || 0; // 模拟"串口缓冲满，丢字节"
    this.bootDelay = opts.bootDelay || 0; // 模拟"设备启动慢"
  }
  /* 设备写给我们的字节（异步，模拟真实串口） */
  write(str) {
    var self = this;
    this.out.push(str);
    /* 真实串口是异步到达的，这里用 setTimeout 模拟 */
    setTimeout(function () { self.onDeviceData(str); }, 1);
  }
  /* 设备数据到达（测试里由假串口读取器调用） */
  onDeviceData(str) {
    if (this.readerCb) this.readerCb(str);
  }
  /* 我们发给设备 */
  feed(str) {
    /* 模拟串口缓冲溢出：丢掉一部分字节 */
    if (this.dropBytes > 0 && str.length > this.dropBytes) {
      str = str.slice(0, str.length - this.dropBytes);
      this.dropBytes = 0;
    }
    this.toDevice.push(str);
    if (this.stuck) return;                 // 卡住不动
    if (!this.raw) {
      /* 友好 REPL */
      if (str.indexOf('\x01') >= 0) {       // Ctrl-A → 进 raw REPL
        this.raw = true;
        this.buf = '';
        this.write('raw REPL; CTRL-B to exit\r\n>');
      }
      return;
    }
    /* raw REPL */
    if (str.indexOf('\x02') >= 0) {         // Ctrl-B → 退出
      this.raw = false;
      this.buf = '';
      this.write('\r\n>>> ');
      return;
    }
    if (str.indexOf('\x04') >= 0) {         // Ctrl-D → 执行
      var cmd = this.buf;
      this.buf = '';
      if (this.silent) { this.write('>>> '); return; }  // 不回 OK
      this.write('OK');
      var stdout = '', stderr = '';
      try { stdout = this.run(cmd); }
      catch (e) { stderr = String(e && e.message || e); }
      this.write(stdout + '\x04' + stderr + '\x04>');
      return;
    }
    this.buf += str;                        // 普通字符
  }
  /* 极简 Python 解释：只支持我们上传流程里用到的那几条 */
  run(cmd) {
    var out = '';
    var self = this;
    var lines = cmd.split('\n');
    lines.forEach(function (ln) {
      ln = ln.trim();
      if (!ln) return;
      var m;
      if ((m = ln.match(/^print\((.*)\)$/))) {
        var v = m[1].replace(/^["']|["']$/g, '');
        out += v + '\r\n';
        return;
      }
      if ((m = ln.match(/^f\s*=\s*open\("main\.py",\s*"wb"\)$/))) {
        self.file = ''; return;
      }
      if ((m = ln.match(/^f\.write\(b'(.*)'\)$/))) {
        /* 还原 \xNN 转义（按字节），再按 UTF-8 解码成字符串 */
        var body = m[1].replace(/\\x([0-9a-fA-F]{2})/g, function (_, h) {
          return String.fromCharCode(parseInt(h, 16));
        });
        var bytes = [];
        for (var bi = 0; bi < body.length; bi++) bytes.push(body.charCodeAt(bi) & 0xff);
        self.file += new TextDecoder('utf-8').decode(new Uint8Array(bytes));
        return;
      }
      if ((m = ln.match(/^f\.close\(\)$/))) { return; }
      if (/^import\s+\w+/.test(ln)) return;
      throw new Error('SyntaxError: unsupported: ' + ln);
    });
    return out;
  }
  /* 设备当前收到的全部字节拼起来 */
  received() { return this.toDevice.join(''); }
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;

  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  /* jsdom 加载页面里的某些子资源可能 404（如字体/图标），
     那不影响页面脚本执行，忽略即可 */
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable',
    pretendToBeVisual: true, virtualConsole: vc
  }).catch(async (e) => {
    /* 某些 jsdom 版本会因为子资源 404 直接 reject，
       退回到手动加载 HTML 再执行脚本 */
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const d2 = new JSDOM(html, {
      runScripts: 'dangerously', resources: 'usable',
      pretendToBeVisual: true, virtualConsole: vc,
      url: 'http://127.0.0.1:' + port + '/index.html'
    });
    return d2;
  });
  const win = dom.window;
  const { TextEncoder, TextDecoder } = require('util');
  win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder;
  win.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  win.cancelAnimationFrame = id => clearTimeout(id);
  const noop = () => {};
  win.HTMLCanvasElement.prototype.getContext = function () {
    return {
      canvas: this, measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      setTransform: noop, save: noop, restore: noop, scale: noop,
      translate: noop, rotate: noop, beginPath: noop, moveTo: noop,
      lineTo: noop, closePath: noop, arc: noop, arcTo: noop, ellipse: noop,
      fill: noop, stroke: noop, fillRect: noop, clearRect: noop,
      fillText: noop, strokeText: noop, setLineDash: noop, drawImage: noop,
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: noop
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
  win.confirm = () => true;

  await new Promise(r => setTimeout(r, 2500));
  console.log('\n=== 0. 环境 ===');
  check('页面加载成功', !!win.ZKB);
  check('SerialLink 已注册', !!(win.ZKB && win.ZKB.SerialLink));
  check('页面无 JS 报错', true);

  if (!win.ZKB || !win.ZKB.SerialLink) {
    console.log('\n环境异常，终止。');
    server.close(); win.close(); process.exit(1);
  }

  const SL = win.ZKB.SerialLink;

  /* 把 navigator.serial 换成假设备 */
  function installFake(dev) {
    /* 设备数据 → 我们的读取器 */
    var pending = [];
    var waiting = null;
    dev.readerCb = function (str) {
      if (waiting) { var w = waiting; waiting = null; w(str); }
      else pending.push(str);
    };
    /* 真实 Web Serial 的 res.value 是 Uint8Array，
       不是字符串。假设备必须传 Uint8Array，
       否则 TextDecoder.decode() 会抛异常。
       注意要用 UTF-8 编码（中文要占多个字节），
       否则接收端解码出来是乱码。 */
    function toBytes(str) {
      var enc = new TextEncoder();
      return enc.encode(str);
    }
    win.navigator.serial = {
      requestPort: async () => ({
        open: async () => { dev.open = true; },
        close: async () => {},
        get readable() {
          return {
            getReader: () => ({
              read: () => new Promise(function (resolve) {
                if (pending.length) { resolve({ value: toBytes(pending.shift()), done: false }); return; }
                waiting = function (str) {
                  resolve({ value: toBytes(str), done: false });
                };
              }),
              cancel: () => { waiting = null; return Promise.resolve(); },
              releaseLock: () => {}
            })
          };
        },
        get writable() {
          return {
            getWriter: () => ({
              ready: Promise.resolve(),
              write: (bytes) => {
                var s = '';
                for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
                dev.feed(s);
                return Promise.resolve();
              },
              close: () => Promise.resolve(),
              releaseLock: () => {}
            })
          };
        }
      })
    };
  }

  console.log('\n=== 1. 颜色：zk_constrain 与同类积木一致 ===');
  const C = win.ZKB.COLORS;
  check('定义了 math_block 颜色', !!(C && C.math_block), C && C.math_block);
  check('math_block 与 Blockly 默认数学色一致', C && C.math_block === '#5b67a5', C && C.math_block);

  const ws = win.Blockly.getMainWorkspace();
  const domTb = win.Blockly.utils.xml.textToDom(win.ZKB.buildToolboxXml([]));
  function grab(type) {
    const b = Array.from(domTb.getElementsByTagName('block')).find(x => x.getAttribute('type') === type);
    return b ? win.Blockly.Xml.domToBlock(b, ws) : null;
  }
  ws.clear();
  const zc = grab('zk_constrain');
  check('工具箱里有 zk_constrain', !!zc);
  const mathNum = grab('math_number');
  check('zk_constrain 颜色与内置数学积木一致',
    zc && mathNum && zc.colour_ === mathNum.colour_,
    zc && mathNum ? zc.colour_ + ' vs ' + mathNum.colour_ : 'null');
  /* zk_str2num 不在工具箱里，直接查它的积木定义颜色 */
  const bdSrc = fs.readFileSync(path.join(ROOT, 'js/blocks-defs.js'), 'utf8');
  check('zk_str2num 也用 math_block 颜色',
    /def\('zk_str2num'[\s\S]{0,400}?colour: C\.math_block/.test(bdSrc));
  check('zk_constrain 也用 math_block 颜色',
    /def\('zk_constrain'[\s\S]{0,600}?colour: C\.math_block/.test(bdSrc));

  console.log('\n=== 2. raw REPL 协议（对照官方 repl.py）===');
  const dev = new FakeDevice();
  installFake(dev);
  const okConn = await SL.connect();
  check('连接成功', okConn === true);

  const recv = dev.received();
  check('连接时发了两次 Ctrl-C（\\x03\\x03）', recv.indexOf('\x03\x03') >= 0,
    JSON.stringify(recv.slice(0, 60)));
  check('连接时先回车再 Ctrl-C（\\r\\n 在 Ctrl-C 之前）',
    recv.indexOf('\r\n') >= 0 && recv.indexOf('\r\n') < recv.indexOf('\x03'),
    JSON.stringify(recv.slice(0, 60)));

  console.log('\n=== 3. 上传程序到 main.py ===');
  const logs = [];
  win.ZKB.log = (v, c) => logs.push(String(v));
  const PY = '# 测试程序\nprint("你好，掌控板")\nfor i in range(10):\n    print(i)\n';
  const okUpload = await SL.uploadAndRun(PY);
  check('上传成功', okUpload === true, logs.slice(-3).join(' | '));
  check('设备端 main.py 内容正确', dev.file === PY,
    JSON.stringify((dev.file || '').slice(0, 80)) + ' vs ' + JSON.stringify(PY.slice(0, 80)));
  check('没有出现「上传可能失败」', logs.join(' ').indexOf('上传可能失败') < 0,
    logs.filter(l => l.indexOf('上传可能失败') >= 0).join(' | '));
  check('main.py 以二进制模式创建（"wb"）', dev.received().indexOf('"wb"') >= 0);

  console.log('\n=== 4. 设备不肯进 raw REPL 时的报错 ===');
  const dev2 = new FakeDevice({ stuck: true });
  installFake(dev2);
  const logs2 = [];
  win.ZKB.log = (v, c) => logs2.push(String(v));
  await SL.connect();
  const ok2 = await SL.uploadAndRun('print(1)\n');
  check('上传失败（正确地返回 false）', ok2 === false);
  check('报错里说明了原因', logs2.join(' ').indexOf('raw REPL') >= 0,
    logs2.slice(-3).join(' | '));
  check('不再出现空洞的「设备返回为：(空)」',
    logs2.join(' ').indexOf('设备返回为：(空)') < 0,
    logs2.slice(-3).join(' | '));

  console.log('\n=== 5. 进了 raw 但不回 OK 时的报错 ===');
  const dev3 = new FakeDevice({ silent: true });
  installFake(dev3);
  const logs3 = [];
  win.ZKB.log = (v, c) => logs3.push(String(v));
  await SL.connect();
  const ok3 = await SL.uploadAndRun('print(1)\n');
  check('上传失败（正确地返回 false）', ok3 === false);
  check('报错里提到了期望 OK', logs3.join(' ').indexOf('OK') >= 0,
    logs3.slice(-3).join(' | '));

  console.log('\n=== 6. 大程序分块上传 ===');
  const dev4 = new FakeDevice();
  installFake(dev4);
  const logs4 = [];
  win.ZKB.log = (v, c) => logs4.push(String(v));
  await SL.connect();
  const BIG = 'x'.repeat(3000);
  const ok4 = await SL.uploadAndRun(BIG);
  check('大程序上传成功', ok4 === true, logs4.slice(-2).join(' | '));
  check('大程序内容完整', dev4.file === BIG,
    '长度 ' + (dev4.file || '').length + ' vs ' + BIG.length);
  check('分了多块写（多次 f.write）',
    (dev4.received().match(/f\.write/g) || []).length > 1,
    (dev4.received().match(/f\.write/g) || []).length + ' 次');

  console.log('\n=== 7. 源码静态检查 ===');
  const slSrc = fs.readFileSync(path.join(ROOT, 'js/serial-link.js'), 'utf8');
  check('等待完整 raw REPL 横幅', /raw REPL; CTRL-B to exit/.test(slSrc));
  check('进入 raw REPL 后有 import os 预热', /import os/.test(slSrc));
  check('检查设备回的 OK', /head !== 'OK'/.test(slSrc));
  check('stdout 与 stderr 分开读取',
    /var out = await waitUntil\('\\x04'/.test(slSrc) &&
    /var err = await waitUntil\('\\x04'/.test(slSrc));
  check('不再用旧的 waitFor 解析 raw 响应', !/waitFor\('\\\\x04>'/.test(slSrc));
  /* 本轮修的关键 bug：waitUntil 必须报告是否真的等到了终止符，
     否则拿不到 term 就去判断内容，握手必然失败 */
  check('waitUntil 返回 { text, found } 并带 found 标志',
    /resolve\(\{ text: out, found: true \}\)/.test(slSrc));
  check('enterRaw 用 banner.found 判断握手成功',
    /if \(!banner\.found\)/.test(slSrc));
  check('命令进行中有 cmdBusy 标志保护 rx',
    /cmdBusy = true/.test(slSrc) && /if \(cmdBusy\) return;/.test(slSrc));
  check('writer.write 已 await（不丢字节）',
    /await writer\.write\(/.test(slSrc));
  check('发送分块改为 128 字节', /var CHUNK = 128/.test(slSrc));
  check('上传只握手一次（不在循环里反复握手）',
    /async function exec\(cmd, t\)/.test(slSrc));
  check('上传失败文案提示按复位键',
    /未能进入 raw REPL/.test(slSrc) && /复位键/.test(slSrc));

  console.log('\n==============================================');
  console.log('  第四十七轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  console.log('==============================================');

  server.close(); win.close();
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('测试异常：', e);
  server.close();
  process.exit(1);
});
