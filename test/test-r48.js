/* ============================================================
 * 第四十八轮：上传分块语法校验（真机报 SyntaxError 的根因回归）
 *
 * 【背景】真机上传报：
 *   上传出错:Traceback (most recent call last):
 *   File "<stdin>", line 1
 *   SyntaxError: invalid syntax
 *
 * 【根因】上传时先把整个程序转义成 \xNN 序列，再按字符数切块。
 *   切点可能落在 \ + x + NN 之间，切出来的片段以 "\x" 结尾，
 *   Python 解析 b'...\x' 时转义不完整 → SyntaxError。
 *
 * 【本测试】把每一块命令都交给**真实的 Python 解释器**编译，
 *   确保没有残缺的 \x 转义；并验证拼回后的文件内容完全一致。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : '')); }
}

/* ---------- 与产品代码一致的三个函数（同步版，便于离线跑） ---------- */
function toPyBytesContent(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var c = bytes[i];
    if (c >= 0x20 && c <= 0x7e && c !== 0x27 && c !== 0x5c) {
      out += String.fromCharCode(c);
    } else {
      out += '\\x' + ('0' + c.toString(16)).slice(-2);
    }
  }
  return out;
}
function splitBytes(bytes, chunkSize) {
  var res = [];
  for (var i = 0; i < bytes.length; i += chunkSize) {
    res.push(bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
  }
  return res;
}

/* 用真实的 Python 编译一批命令，返回每条的结果 */
function pythonCompile(cmds) {
  const py = `
import ast, sys, json
src = open(sys.argv[1], 'rb').read().decode('latin1')
out = []
for line in src.split('\\n'):
    if not line.strip():
        out.append('OK'); continue
    try:
        compile(line, '<stdin>', 'exec')
        out.append('OK')
    except SyntaxError as e:
        out.append('ERR ' + str(e))
print(json.dumps(out))
`;
  const tmpPy = path.join(ROOT, 'tools', '_compile_helper.py');
  const tmpCmds = path.join(ROOT, 'tools', '_cmds_to_check.txt');
  fs.writeFileSync(tmpPy, py, 'utf8');
  fs.writeFileSync(tmpCmds, cmds.join('\n'), 'latin1');
  try {
    const r = execFileSync('python3', [tmpPy, tmpCmds], { encoding: 'utf8' });
    return JSON.parse(r.trim().split('\n').pop());
  } catch (e) {
    return null;
  } finally {
    try { fs.unlinkSync(tmpPy); } catch (e) { }
    try { fs.unlinkSync(tmpCmds); } catch (e) { }
  }
}

console.log('\n=== 1. 各块命令都能被真实 Python 编译 ===');

/* 造一批容易触发边界问题的程序 */
const PROGRAMS = {
  '短程序': 'print(1)\n',
  '含中文': '# 由「掌控图形化编程」自动生成的 MicroPython 代码\nprint("你好，掌控板")\n',
  '含单引号': "print('a')\nprint(\"b\")\n",
  '含反斜杠': 'a = "x\\\\y"\nprint(a)\n',
  '含百分号': 'print("%d items" % 5)\n',
  '长中文程序': (() => {
    let s = '';
    for (let i = 0; i < 80; i++) s += '# 中文注释测试字符串 ' + i + '\n';
    return s + 'while True:\n    print("运行中")\n';
  })(),
  '空程序': ''
};

for (const [name, py] of Object.entries(PROGRAMS)) {
  const bytes = Buffer.from(py, 'utf8');
  const chunks = splitBytes(bytes, 256);
  const cmds = ['f = open("main.py", "wb")'];
  chunks.forEach(c => cmds.push("f.write(b'" + toPyBytesContent(c) + "')"));
  cmds.push('f.close()');

  const res = pythonCompile(cmds);
  if (!res) {
    check(name + '：有 Python 可用', false, 'python3 不可用，跳过');
    continue;
  }
  const bad = res.filter(x => x !== 'OK');
  check(name + '：' + cmds.length + ' 条命令全部语法正确', bad.length === 0,
    bad.slice(0, 2).join(' | '));

  /* 校验没有任何残缺的 \x 转义 */
  let incomplete = 0;
  cmds.forEach(c => {
    if (/\\x(?!([0-9a-fA-F]{2}))/.test(c)) incomplete++;
  });
  check(name + '：没有残缺的 \\x 转义', incomplete === 0, incomplete + ' 条');
}

console.log('\n=== 2. 旧的（错误的）切法确实会出错 —— 证明回归有效 ===');
{
  /* 复现旧 bug：先整体转义再按字符切 */
  const bytes = Buffer.from(PROGRAMS['长中文程序'], 'utf8');
  const lit = toPyBytesContent(bytes);
  const oldCmds = [];
  for (let i = 0; i < lit.length; i += 512) {
    oldCmds.push("f.write(b'" + lit.slice(i, i + 512) + "')");
  }
  const oldRes = pythonCompile(oldCmds);
  const oldBad = oldRes ? oldRes.filter(x => x !== 'OK').length : -1;
  check('旧切法会产生语法错误（说明这个 bug 真实存在）', oldBad > 0,
    '旧切法坏块数: ' + oldBad);
}

console.log('\n=== 3. 内容完整性（拼回后与原文一致）===');
{
  /* 模拟设备端：逐块 f.write，拼接起来 */
  const py = PROGRAMS['长中文程序'];
  const bytes = Buffer.from(py, 'utf8');
  const chunks = splitBytes(bytes, 256);
  let fileBytes = [];
  chunks.forEach(c => {
    /* 设备端把 b'...' 里的转义还原成**字节**（不是字符串）。
       ⚠ 还原必须在字节层面做：
       \xNN 换回字节，其余可打印字符本身就是单字节。
       ⚠ 跨块的多字节 UTF-8 字符（一个汉字 3 字节）
         可能被切到两块之间 —— 这是**正常的**，
         因为设备端 f.write(b'..') 是按字节追加的，
         字节流拼起来才完整。
         所以这里要把所有块的字节**连起来**再整体解码。 */
    const content = toPyBytesContent(c);
    for (let i = 0; i < content.length; i++) {
      if (content[i] === '\\' && content[i + 1] === 'x') {
        const h = content.substr(i + 2, 2);
        fileBytes.push(parseInt(h, 16));
        i += 3;
      } else {
        fileBytes.push(content.charCodeAt(i) & 0xff);
      }
    }
  });
  const file = Buffer.from(fileBytes).toString('utf8');
  check('分块写入后内容与原文完全一致', file === py,
    'len ' + file.length + ' vs ' + py.length);
}

console.log('\n=== 4. 产品源码静态检查 ===');
{
  const sl = fs.readFileSync(path.join(ROOT, 'js/serial-link.js'), 'utf8');
  check('有按字节切分的 splitBytes 函数', /function splitBytes\(bytes, chunkSize\)/.test(sl));
  check('上传用的是逐块独立转义', /toPyBytesContent\(chunks\[i\]\)/.test(sl));
  check('不再有「先整体转义再切」的写法',
    !/toPyBytesLiteral\(pyCode\)/.test(sl) && !/lit\.slice\(i \* CHUNK/.test(sl));
  check('分块大小为 256 字节', /var CHUNK = 256/.test(sl));
}

console.log('\n==============================================');
console.log('  第四十八轮测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
console.log('==============================================');
process.exit(fail ? 1 : 0);
