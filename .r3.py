# ==========================================
#  由「掌控图形化编程」自动生成的 MicroPython 代码
#  硬件：掌控板（mpython 固件）+ 拓展设备
# ==========================================
from mpython import *

def hunan_map_value(x, in_min, in_max, out_min, out_max):
    # 把 x 从 [in_min, in_max] 线性映射到 [out_min, out_max]
    if in_min == in_max:
        return out_min
    mapped = (x - in_min) * (out_max - out_min) / (in_max - in_min) + out_min
    return int(mapped)

# 自制积木：跳绳计数
def _mb_EFmxvoivpu(a0):
    pass

_mb_EFmxvoivpu('')

_mb_EFmxvoivpu('')
