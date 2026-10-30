# -*- coding: utf-8 -*-
"""
pe-info.py —— 零依赖读取 Windows PE 文件头，判断"最低能跑在哪个 Windows 上"

    python tools/pe-info.py <文件.exe|dll>

为什么要看这些字段：
    Windows 加载器会检查 PE 头里的 **子系统版本（Subsystem Version）**。
    写 6.02 就意味着"至少 Windows 8"，Win7 会直接拒绝加载，
    报"不是有效的 Win32 应用程序"——这类问题不看 PE 头是查不出来的。

    打包 exe 想兼容 Win7，需要：
      · Machine 是 0x014c（32 位）或 0x8664（64 位）
      · 子系统版本 <= 6.01（Windows 7）
      · 不在 Win7 上缺少的 DLL / API

只依赖标准库 struct，任何 Python 都能跑。
"""

import struct
import sys

MACHINE = {
    0x014c: "i386（32 位，Win7/Win10/Win11 都能跑）",
    0x8664: "AMD64（64 位，只能在 64 位 Windows 上跑）",
    0x01c0: "ARM",
    0xaa64: "ARM64",
    0x0200: "IA64",
}

SUBSYSTEM = {
    1: "native", 2: "GUI 图形界面", 3: "CUI 控制台",
    5: "OS/2 CUI", 7: "POSIX CUI", 9: "Windows CE",
    10: "EFI 应用程序", 14: "EFI 引导服务驱动",
}

# 子系统版本号 → Windows 版本
WINVER = {
    (4, 0): "Windows 95 / NT4",
    (5, 0): "Windows 2000",
    (5, 1): "Windows XP",
    (5, 2): "Windows Server 2003",
    (6, 0): "Windows Vista",
    (6, 1): "Windows 7",
    (6, 2): "Windows 8",
    (6, 3): "Windows 8.1",
    (10, 0): "Windows 10 / 11",
}


def describe(major, minor):
    """把子系统版本号翻译成"最低需要哪个 Windows"，并给出 Win7 是否可运行"""
    key = None
    for k in sorted(WINVER):
        if (major, minor) >= k:
            key = k
    name = WINVER.get(key, "未知版本")
    ok7 = (major, minor) <= (6, 1)
    return "%d.%02d（最低 %s）　Win7 可运行：%s" % (major, minor, name, "是 ✅" if ok7 else "否 ❌")


def win7_verdict(dlls):
    """按导入的 API Set 判断 Win7 上的实际可行性

    api-ms-win-* 是 Windows 的"API Set"虚拟 DLL，不同套装对应不同门槛：
      · api-ms-win-core-path-l1-1-0  → Windows 10 才引入，Win7 上根本没有，
                                       依赖它的 DLL 在 Win7 上直接加载失败。
                                       （Python 3.9+ 就是栽在这上面）
      · api-ms-win-crt-*             → 通用 C 运行库（UCRT），Win7 装
                                       KB2999226 就有，Python 3.5~3.8 都靠它
      · 其它 api-ms-win-core-*       → Win7 SP1 装 KB2533623 就有
    """
    low = [x.lower() for x in dlls]
    out = []
    if any(x.startswith("api-ms-win-core-path") for x in low):
        out.append("❌ 依赖 api-ms-win-core-path（Windows 10 才有）"
                   " → Win7 上加载即失败，无解，只能换更老的运行时")
    ucrt = [x for x in low if x.startswith("api-ms-win-crt-")]
    if ucrt:
        out.append("⚠ 依赖 UCRT（api-ms-win-crt-* ×%d）"
                   " → Win7 需装 KB2999226（通用 C 运行库）" % len(ucrt))
    core = [x for x in low
            if x.startswith("api-ms-win-core-") and not x.startswith("api-ms-win-core-path")]
    if core:
        out.append("⚠ 依赖 api-ms-win-core-* ×%d → Win7 SP1 需装 KB2533623" % len(core))
    if not out:
        out.append("✅ 没有 api-ms-win-* 依赖，Win7 无需额外补丁")
    return out


def parse(path):
    d = open(path, "rb").read()
    if d[:2] != b"MZ":
        raise SystemExit("不是 PE 文件（缺少 MZ 标志）：%s" % path)
    pe = struct.unpack_from("<I", d, 0x3C)[0]
    if d[pe:pe + 4] != b"PE\0\0":
        raise SystemExit("不是 PE 文件（缺少 PE 签名）：%s" % path)

    coff = pe + 4
    machine, nsec, _, _, _, size_opt, _ = struct.unpack_from("<HHIIIHH", d, coff)
    opt = coff + 20
    magic = struct.unpack_from("<H", d, opt)[0]

    if magic == 0x10B:                      # PE32
        dir_off, cls = opt + 96, "PE32（32 位）"
    elif magic == 0x20B:                    # PE32+
        dir_off, cls = opt + 112, "PE32+（64 位）"
    else:
        raise SystemExit("未知的 Optional Header Magic：0x%x" % magic)

    (maj_os, min_os, maj_img, min_img, maj_sub, min_sub) = struct.unpack_from(
        "<HHHHHH", d, opt + 40)
    subsystem = struct.unpack_from("<H", d, opt + 68)[0]

    # ---- 数据目录第 1 项：导入表，用来看依赖哪些 DLL ----
    imp_rva, imp_size = struct.unpack_from("<II", d, dir_off + 8)
    sec_off = opt + size_opt
    sections = []
    for i in range(nsec):
        o = sec_off + i * 40
        name = d[o:o + 8].rstrip(b"\0").decode("ascii", "replace")
        vsize, vaddr, rawsize, rawptr = struct.unpack_from("<IIII", d, o + 8)
        sections.append((vaddr, vsize, rawptr, rawsize, name))

    def rva2off(rva):
        for vaddr, vsize, rawptr, rawsize, _ in sections:
            if vaddr <= rva < vaddr + max(vsize, rawsize):
                return rawptr + (rva - vaddr)
        return None

    dlls = []
    if imp_rva:
        off = rva2off(imp_rva)
        if off is not None:
            while True:
                entry = d[off:off + 20]
                if len(entry) < 20:
                    break
                name_rva = struct.unpack_from("<I", entry, 12)[0]
                if name_rva == 0:
                    break
                n_off = rva2off(name_rva)
                if n_off is None:
                    break
                end = d.index(b"\0", n_off)
                dlls.append(d[n_off:end].decode("ascii", "replace"))
                off += 20

    return {
        "machine": machine, "class": cls, "subsystem": subsystem,
        "os": (maj_os, min_os), "sub": (maj_sub, min_sub),
        "linker": (struct.unpack_from("<BB", d, opt + 2)),
        "dlls": dlls,
    }


def main():
    for path in sys.argv[1:]:
        r = parse(path)
        print("─" * 60)
        print("文件     : %s" % path)
        print("CPU 架构 : 0x%04x  %s" % (r["machine"], MACHINE.get(r["machine"], "?")))
        print("PE 类型  : %s" % r["class"])
        print("子系统   : %d  %s" % (r["subsystem"], SUBSYSTEM.get(r["subsystem"], "?")))
        print("链接器   : %d.%d" % r["linker"])
        print("OS 版本  : %d.%02d" % r["os"])
        print("子系统版本: %s" % describe(*r["sub"]))
        print("导入 DLL : %s" % ", ".join(sorted(r["dlls"])[:12]) +
              (" …" if len(r["dlls"]) > 12 else ""))
        for line in win7_verdict(r["dlls"]):
            print(line)
    print("─" * 60)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    main()
