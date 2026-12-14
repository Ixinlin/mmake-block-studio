/* ============================================================
 * 第五十五轮测试：EXE 资源加密 + 圆角 Logo + 打包产物
 *
 *   A. 圆角 Logo / ICO 图标（去白底、圆角 alpha、多尺寸 ICO 结构）
 *   B. 资源包加解密（pack-web.js 加密 → pakcrypto.py 解密闭环）
 *   C. 启动器行为（--check、pakid 幂等、释放结果与 publish 一致）
 *   D. 构建脚本（密钥注入、图标、版本资源）
 *   E. 打包产物（exe 内无明文源码、图标已嵌入）
 *
 * 注：本机 pip 装不了 Pillow / pycryptodome，所以图像处理走
 *     Playwright + canvas，加解密走标准库 hashlib.shake_256，
 *     全程零第三方依赖，任何一台装了 Python 的机器都能重新打包。
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const EXE_DIR = path.join(ROOT, 'tools', 'exe');
const PAK = path.join(ROOT, 'build', 'web.pak');
const EXE = path.join(ROOT, 'dist', 'Mmake.exe');

let pass = 0, fail = 0, skipped = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else {
    fail++;
    console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + String(detail).slice(0, 300) : ''));
  }
}
/* 打包产物（build/web.pak、dist/Mmake.exe）不在仓库里，
   全新 clone 后这几项没法验，标成跳过而不是失败。 */
function skip(name, why) {
  skipped++;
  console.log('  ○ ' + name + '（跳过：' + why + '）');
}
function section(t) { console.log('\n【' + t + '】'); }

/* ---------------------------------------------------- 小工具 */
function readPng(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('不是 PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), depth: b[24], ctype: b[25] };
}
function py(code, cwd) {
  return execFileSync('python', ['-c', code], {
    cwd: cwd || ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}
function pyOk(code, cwd) {
  try { py(code, cwd); return true; } catch (e) { return false; }
}
function walk(dir, base, out) {
  if (!fs.existsSync(dir)) return out || [];
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    const rel = base ? base + '/' + n : n;
    if (fs.statSync(p).isDirectory()) walk(p, rel, out);
    else out.push(rel);
  }
  return out;
}

/* 用 Python 读 logo 的 alpha（测试里不再引 Playwright，直接解 PNG） */
const ALPHA_PROBE = `
import sys, zlib
def load(p):
    d = open(p,'rb').read()
    pos, idat = 8, bytearray()
    while pos < len(d):
        ln = int.from_bytes(d[pos:pos+4],'big'); typ = d[pos+4:pos+8]
        body = d[pos+8:pos+8+ln]
        if typ == b'IHDR':
            w = int.from_bytes(body[0:4],'big'); h = int.from_bytes(body[4:8],'big')
            depth, ctype = body[8], body[9]
        elif typ == b'IDAT': idat += body
        elif typ == b'IEND': break
        pos += 12+ln
    nch = {0:1,2:3,3:1,4:2,6:4}[ctype]
    raw = zlib.decompress(bytes(idat)); stride = w*nch
    out = bytearray(h*stride); prev = bytearray(stride); p = 0
    for y in range(h):
        f = raw[p]; p += 1
        line = bytearray(raw[p:p+stride]); p += stride
        if f == 1:
            for i in range(nch, stride): line[i] = (line[i]+line[i-nch]) & 255
        elif f == 2:
            for i in range(stride): line[i] = (line[i]+prev[i]) & 255
        elif f == 3:
            for i in range(stride):
                a = line[i-nch] if i >= nch else 0
                line[i] = (line[i]+((a+prev[i])>>1)) & 255
        elif f == 4:
            for i in range(stride):
                a = line[i-nch] if i >= nch else 0
                b = prev[i]; c = prev[i-nch] if i >= nch else 0
                pa, pb, pc = abs(b-c), abs(a-c), abs(a+b-2*c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i]+pr) & 255
        out[y*stride:(y+1)*stride] = line; prev = line
    return w, h, nch, bytes(out)
`;

console.log('第五十五轮：EXE 资源加密 + 圆角 Logo + 打包产物');

/* ================================================== A. Logo / 图标 */
section('A. 圆角 Logo 与 ICO 图标');

check('make-icon.js 存在', fs.existsSync(path.join(ROOT, 'tools/make-icon.js')));
check('原始 logo 素材 docs/logo/Mmake-source.png 在库里',
  fs.existsSync(path.join(ROOT, 'docs', 'logo', 'Mmake-source.png')));
check('圆角 logo docs/logo/Mmake.png 在库里',
  fs.existsSync(path.join(ROOT, 'docs', 'logo', 'Mmake.png')));

if (fs.existsSync(path.join(ROOT, 'docs', 'logo', 'Mmake.png'))) {
  const png = readPng(path.join(ROOT, 'docs', 'logo', 'Mmake.png'));
  check('圆角 logo 尺寸 512×512', png.w === 512 && png.h === 512, png.w + 'x' + png.h);
  check('圆角 logo 是 RGBA（含透明通道）', png.ctype === 6, 'ctype=' + png.ctype);

  const probe = py(ALPHA_PROBE + `
w,h,nch,px = load(r'${path.join(ROOT, 'docs/logo/Mmake.png').replace(/\\/g, '/')}')
def a(x,y): return px[(y*w+x)*nch + nch-1]
print(' '.join(str(v) for v in [
  a(0,0), a(w-1,0), a(0,h-1), a(w-1,h-1), a(w//2,h//2),
  round(100.0*sum(1 for y in range(0,h,4) for x in range(0,w,4) if a(x,y) > 8)
        / (len(range(0,h,4))*len(range(0,w,4))), 1)]))
`).split(/\s+/).map(Number);
  check('四个角 alpha = 0（圆角生效）',
    probe[0] === 0 && probe[1] === 0 && probe[2] === 0 && probe[3] === 0, probe.slice(0, 4).join(','));
  check('中心 alpha = 255（图形主体保留）', probe[4] === 255, probe[4]);
  check('不透明占比 20%~60%（白底已去掉、图形还在）',
    probe[5] > 20 && probe[5] < 60, probe[5] + '%');
}

/* ---- ICO 结构 ---- */
const ICO = path.join(EXE_DIR, 'Mmake.ico');
if (!fs.existsSync(ICO)) skip('ICO 图标结构', '未打包，先跑 node tools/make-icon.js');
if (fs.existsSync(ICO)) {
  const b = fs.readFileSync(ICO);
  const count = b.readUInt16LE(4);
  check('ICO 头：reserved=0 / type=1', b.readUInt16LE(0) === 0 && b.readUInt16LE(2) === 1);
  check('ICO 含 7 个尺寸', count === 7, count);

  const sizes = [];
  let ok = true, offsetOk = true;
  let expectOffset = 6 + 16 * count;
  for (let i = 0; i < count; i++) {
    const o = 6 + 16 * i;
    const w = b[o] === 0 ? 256 : b[o];
    sizes.push(w);
    if (b[o] !== b[o + 1]) ok = false;                       // 宽高一致
    if (b.readUInt16LE(o + 6) !== 32) ok = false;            // 32bpp
    if (b.readUInt32LE(o + 12) !== expectOffset) offsetOk = false;
    const len = b.readUInt32LE(o + 8);
    const png = b.slice(b.readUInt32LE(o + 12), b.readUInt32LE(o + 12) + len);
    if (png.readUInt32BE(0) !== 0x89504e47) ok = false;      // 每项都是 PNG
    if (png.readUInt32BE(16) !== w) ok = false;              // 声明尺寸 = 实际尺寸
    expectOffset += len;
  }
  check('每个目录项：正方形 + 32bpp + PNG 载荷 + 尺寸自洽', ok);
  check('数据偏移连续无重叠', offsetOk);
  check('尺寸覆盖 16/24/32/48/64/128/256',
    sizes.join(',') === '16,24,32,48,64,128,256', sizes.join(','));
}

/* ================================================== B. 资源包加解密 */
section('B. 资源包加解密闭环');

check('tools/pack-web.js 存在', fs.existsSync(path.join(ROOT, 'tools/pack-web.js')));
check('tools/exe/pakcrypto.py 存在', fs.existsSync(path.join(EXE_DIR, 'pakcrypto.py')));

if (!fs.existsSync(PAK)) {
  skip('资源包加解密闭环', '未打包，先跑 node tools/build-exe.js 或 pack-web.js');
}

if (fs.existsSync(PAK)) {
  const raw = fs.readFileSync(PAK);
  check('pak 文件头 magic = MMAKEPAK',
    raw.slice(0, 8).toString('ascii') === 'MMAKEPAK', raw.slice(0, 8).toString('ascii'));
  check('pak 版本号 = 1', raw[8] === 1, raw[8]);
  check('pak nonce 长度 16 字节', raw.length > 25 && raw.slice(9, 25).length === 16);
  check('pak 内检索不到明文 <!DOCTYPE html>', !raw.includes(Buffer.from('<!DOCTYPE html>')));
  check('pak 内检索不到明文 blocks-defs.js', !raw.includes(Buffer.from('blocks-defs.js')));
  check('pak 内检索不到明文 掌控图形化编程',
    !raw.includes(Buffer.from('掌控图形化编程', 'utf8')));

  const pubFiles = walk(path.join(ROOT, 'publish'), '', []);
  const out = py(`
import sys
sys.path.insert(0, r'${EXE_DIR.replace(/\\/g, '/')}')
import pakcrypto
files, data = pakcrypto.decrypt_pak(r'${PAK.replace(/\\/g, '/')}')
print(len(files))

import hashlib, os
src = r'${path.join(ROOT, 'publish').replace(/\\/g, '/')}'
same = True
for e in files:
    p = os.path.join(src, *e['p'].split('/'))
    if open(p,'rb').read() != data[e['o']:e['o']+e['l']]:
        same = False
print('ALL_SAME' if same else 'DIFF')
`);
  const lines = out.split('\n').map(s => s.trim());
  check('Python 解密出的文件数 = publish 文件数',
    Number(lines[0]) === pubFiles.length, lines[0] + ' vs ' + pubFiles.length);
  check('解密后每个文件与 publish/ 逐字节一致', lines[1] === 'ALL_SAME', lines[1]);

  /* 篡改检测：翻掉密文最后一个字节，MAC 应该拦住 */
  const bad = Buffer.from(raw);
  bad[raw.length - 1] ^= 0xff;
  fs.writeFileSync(path.join(ROOT, 'build', '_tampered.pak'), bad);
  check('篡改密文 → 解密报错（完整性校验生效）',
    py(`import sys
sys.path.insert(0, r'${EXE_DIR.replace(/\\/g, '/')}')
import pakcrypto
from pakcrypto import PakError
try:
    pakcrypto.decrypt_pak(r'${path.join(ROOT, 'build/_tampered.pak').replace(/\\/g, '/')}')
    print('NO_ERROR')
except PakError:
    print('PakError')
`).trim() === 'PakError');

  /* 错误密钥：临时目录里放一份返回全零密钥的 _buildkey，应当解不开 */
  check('密钥不匹配 → 解密报错（不会放出乱码资源）',
    py(`import sys, os, shutil, tempfile
d = tempfile.mkdtemp()
shutil.copy(r'${EXE_DIR.replace(/\\/g, '/')}/pakcrypto.py', d)
open(os.path.join(d, '_buildkey.py'), 'w').write(
    'def unwrap_key():\\n    return bytes(32)\\n')
sys.path.insert(0, r'${EXE_DIR.replace(/\\/g, '/')}')
sys.path.insert(0, d)
import pakcrypto
from pakcrypto import PakError
try:
    pakcrypto.decrypt_pak(r'${PAK.replace(/\\/g, '/')}')
    print('NO_ERROR')
except PakError:
    print('PakError')
`).trim() === 'PakError');
  try { fs.unlinkSync(path.join(ROOT, 'build', '_tampered.pak')); } catch (e) { }
}

/* ================================================== C. 启动器 */
section('C. 启动器行为');

const launcher = fs.readFileSync(path.join(EXE_DIR, 'launcher.py'), 'utf8');
check('启动器改为解密资源包（不再直接 copytree 明文目录）',
  launcher.includes('pakcrypto') && launcher.includes('decrypt_pak'));
check('启动器提供 --check 自检模式', launcher.includes('--check'));
check('启动器用 pakid 指纹跳过重复释放',
  launcher.includes('PAKID_PATH') && launcher.includes('pak_fingerprint'));
check('换包时先清空旧目录再释放（clear_web）', launcher.includes('clear_web'));
check('解密失败会弹原生提示框而不是静默退出',
  /except Exception/.test(launcher) && launcher.includes('message_box'));
check('启动器仍保留 --serve HTTP 兜底模式', launcher.includes('--serve'));

/* 幂等 + 释放一致性（跑一次真实的释放，只验证函数行为，不开浏览器） */
if (fs.existsSync(PAK)) {
  /* ⚠ 第六十三轮修竞态：以前直接在真实环境跑 extract_web()，
     它读 build/web.pak、释放到 %LOCALAPPDATA%/Mmake/web ——
     而 build-exe.js 打包时会**重写 web.pak**，两边撞车就偶发失败
     （连续两轮全量回归都碰到）。现在把资源包复制一份，
     并把 launcher 的四个路径常量全部重定向到独立临时目录，
     既不受打包干扰，也不往用户目录里写东西。 */
  check('extract_web 首次释放 + 二次跳过（幂等，隔离临时目录）',
    pyOk(`import os, sys, shutil, tempfile
sys.path.insert(0, r'${EXE_DIR.replace(/\\/g, '/')}')
import launcher
tmp = tempfile.mkdtemp(prefix='zkb_r55_')
pak = os.path.join(tmp, 'web.pak')
shutil.copyfile(r'${PAK.replace(/\\/g, '/')}', pak)
launcher.bundled_pak = lambda: pak
launcher.APP_DIR = tmp
launcher.WEB_DIR = os.path.join(tmp, 'web')
launcher.PAKID_PATH = os.path.join(tmp, 'web.pakid')
launcher.LOG_PATH = os.path.join(tmp, 'launcher.log')
launcher.extract_web()
launcher.extract_web()
assert os.path.isfile(os.path.join(launcher.WEB_DIR, 'index.html'))
shutil.rmtree(tmp, ignore_errors=True)
print('OK')
`));
} else {
  skip('extract_web 释放幂等', '缺少 build/web.pak');
}

/* ================================================== D. 构建脚本 */
section('D. 构建脚本');

const builder = fs.readFileSync(path.join(ROOT, 'tools', 'build-exe.js'), 'utf8');
check('build-exe.js 会自动生成一次性密钥',
  builder.includes('randomBytes(32)') && builder.includes('_buildkey.py'));
check('build-exe.js 调用 pack-web.js 加密资源', builder.includes('pack-web.js'));
check('build-exe.js 带上了图标 --icon', builder.includes("'--icon'"));
check('build-exe.js 带上了版本资源 --version-file', builder.includes("'--version-file'"));
check('build-exe.js 用 --paths 让 pakcrypto 可被打包进去', builder.includes("'--paths'"));
if (!fs.existsSync(path.join(EXE_DIR, '_buildkey.py'))) {
  skip('密钥分片校验', '_buildkey.py 由打包时生成，不入库');
}

if (fs.existsSync(path.join(EXE_DIR, '_buildkey.py'))) {
  check('_buildkey.py 里是三段分片、没有裸密钥（长度 32 的明文 hex）',
    /_A = "/.test(fs.readFileSync(path.join(EXE_DIR, '_buildkey.py'), 'utf8'))
    && !/[0-9a-f]{64}/i.test(fs.readFileSync(path.join(EXE_DIR, '_buildkey.py'), 'utf8')));
  check('_buildkey.py 可还原出 32 字节密钥',
    py(`import sys; sys.path.insert(0, r'${EXE_DIR.replace(/\\/g, '/')}')
import pakcrypto
print(len(pakcrypto.load_key()))`).trim() === '32');
}

const verTpl = fs.readFileSync(path.join(EXE_DIR, 'version-info.txt'), 'utf8');
check('version-info.txt 用占位符注入版本号',
  verTpl.includes('{{VERSION}}') && verTpl.includes('{{VERSION_TUPLE}}'));
check('版本信息含中文语言与代码页（2052 / 1200）',
  verTpl.includes('2052') && verTpl.includes('1200'));
check('版本信息声明 MIT 版权', verTpl.includes('MIT'));

/* ================================================== E. 打包产物 */
section('E. 打包产物');

if (!fs.existsSync(EXE)) {
  skip('打包产物扫描', '未打包，先跑 node tools/build-exe.js');
}
if (fs.existsSync(EXE)) {
  const b = fs.readFileSync(EXE);
  const mb = b.length / 1048576;
  check('exe 体积合理（5~40 MB）', mb > 5 && mb < 40, mb.toFixed(1) + ' MB');
  check('exe 内检索不到明文 html 源码', !b.includes(Buffer.from('<!DOCTYPE html>')));
  check('exe 内检索不到明文 js 文件名', !b.includes(Buffer.from('blocks-defs.js')));
  check('exe 内检索不到明文 css 类名', !b.includes(Buffer.from('.ctrl-row')));
  check('exe 内检索不到明文产品中文名',
    !b.includes(Buffer.from('掌控图形化编程', 'utf8')));
  check('exe 内含资源包标志 MMAKEPAK', b.includes(Buffer.from('MMAKEPAK')));
  check('exe 内嵌了 PNG 图标（来自 Mmake.ico）',
    b.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47])));
  check('exe 内不含明文密钥分片变量名（_A = "）',
    !b.includes(Buffer.from('_A = "')));
}

/* ================================================== 汇总 */
console.log('\n' + '─'.repeat(52));
console.log('第五十五轮：通过 ' + pass + ' 项，失败 ' + fail + ' 项'
  + (skipped ? '，跳过 ' + skipped + ' 项' : ''));
process.exit(fail ? 1 : 0);
