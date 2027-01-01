/* ============================================================
 * board3d.js —— 虚拟仿真：掌控板 3D 模型 + 拓展硬件 3D 模型库
 *
 * 实现方式：CSS 3D transform（perspective + rotateX/rotateY），
 * 元件全部由 SVG 构成 —— 矢量、可缩放不失真、无需 WebGL。
 * 板子可翻转查看正面 / 背面（元件标注与官方资料图一致）。
 *
 * 拓展硬件的 3D 模型见下方 MODELS 表；硬件的连接与连线
 * 移至「硬件连接」弹窗（wirelib.js）承载。
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});
  var SVGNS = 'http://www.w3.org/2000/svg';

  var host = null, wireSvg = null, devLayer = null;
  var flip = false;            // false=正面, true=背面
  var flipped = false;         // 是否已翻转
  /* 第九十七轮：3D 模型当前对应哪块主控（mpython2 / mpython3） */
  var mainModel = 'mpython2';

  /* ============================================================
   * 拓展硬件 3D 模型库（依据 DFRobot 资料）
 * 每个模型返回一个 {label, kind, size, thumb}：
 *   thumb —— 用于「硬件连接」弹窗与拓展库的缩略渲染
 *   kind  —— 接口类型（决定连线颜色）
 * 采用纯 CSS 立体造型 + 阴影，矢量缩放不失真。
 * ============================================================ */

  /* 通用外壳：黑色 PCB + 金手指排针 */
  function pcb(w, h, opt) {
    opt = opt || {};
    return '<div class="m3d pcb' + (opt.round ? ' round' : '') + '" style="width:' + w + 'px;height:' + h + 'px' +
      (opt.bg ? ';background:' + opt.bg : '') + '">' +
      (opt.inner || '') +
      (opt.pins === false ? '' :
        '<div class="m3d-pins' + (opt.pinsUp ? ' up' : '') + '">' +
        '<i></i><i></i><i></i>' + (opt.pins4 ? '<i></i>' : '') + '</div>') +
      '</div>';
  }
  function led(cls) { return '<span class="m3d-led ' + (cls || '') + '"></span>'; }
  function hdr(n, cls) {
    var s = '<div class="m3d-hdr ' + (cls || '') + '">';
    for (var i = 0; i < n; i++) s += '<i></i>';
    return s + '</div>';
  }

  var MODELS = {
    /* ---- 传感器 ---- */
    dht: {
      label: '温湿度', kind: 'digital', size: 84,
      thumb: function () {
        return pcb(62, 52, {
          bg: '#3f4a58',
          inner: '<div class="m3d-grid"></div><div class="m3d-dht-face">' +
            '<span class="m3d-dht-lcd">25°C<br>55%</span></div>' + led('on'),
          pins: 3
        });
      }
    },
    ultrasonic: {
      label: '超声波', kind: 'digital', size: 92,
      thumb: function () {
        return pcb(64, 46, {
          bg: '#2f3740', pins: 4,
          inner: '<div class="m3d-us-l"></div><div class="m3d-us-r"></div>' +
            '<div class="m3d-us-wave"></div>'
        });
      }
    },
    servo: {
      label: '9g 舵机', kind: 'pwm', size: 82,
      thumb: function () {
        return pcb(60, 50, {
          bg: '#8a939e', pins: 3,
          inner: '<div class="m3d-servo-body"></div><div class="m3d-servo-horn"></div>'
        });
      }
    },
    ir: {
      label: '红外接收', kind: 'digital', size: 76,
      thumb: function () {
        return pcb(56, 40, {
          bg: '#23282e', pins: 3,
          inner: '<div class="m3d-ir-eye"></div><div class="m3d-ir-eye"></div>' + led()
        });
      }
    },
    irTx: {
      label: '红外发射', kind: 'digital', size: 62,
      thumb: function () {
        return pcb(44, 34, {
          bg: '#1f242a', pins: 3,
          inner: '<div class="m3d-led ir"></div><div class="m3d-ir-eye"></div>'
        });
      }
    },
    irRx: {
      label: '红外接收头', kind: 'digital', size: 62,
      thumb: function () {
        return pcb(44, 34, {
          bg: '#2b3038', pins: 3,
          inner: '<div class="m3d-ir-dom"></div>'
        });
      }
    },
    lightExt: {
      label: '光线传感器', kind: 'analog', size: 72,
      thumb: function () {
        return pcb(52, 44, {
          bg: '#8a939e', pins: 3,
          inner: '<div class="m3d-photo"></div><div class="m3d-lcd-mini"></div>'
        });
      }
    },
    soil: {
      label: '土壤湿度', kind: 'analog', size: 86,
      thumb: function () {
        return pcb(46, 62, {
          bg: '#3a414c', pins: 3,
          inner: '<div class="m3d-soil-fork"></div><div class="m3d-soil-dirt"></div>'
        });
      }
    },
    tracker: {
      label: '巡线&光感', kind: 'digital', size: 96,
      thumb: function () {
        return pcb(72, 48, {
          bg: '#1f242a', pins: 5,
          inner: '<div class="m3d-trk-line"></div><div class="m3d-trk-line"></div>' +
            '<div class="m3d-trk-led"></div><div class="m3d-photo sm"></div>'
        });
      }
    },
    color: {
      label: '颜色传感器', kind: 'i2c', size: 82,
      thumb: function () {
        return pcb(58, 46, {
          bg: '#2b3038', pins: 4,
          inner: '<div class="m3d-color-lens"></div><div class="m3d-led"></div>'
        });
      }
    },
    gravity: {
      label: 'AS7341 颜色', kind: 'i2c', size: 78,
      thumb: function () {
        return pcb(54, 42, {
          bg: '#3d2f5c', pins: 4,
          inner: '<div class="m3d-color-lens"></div><div class="m3d-lcd-mini"></div>'
        });
      }
    },
    angle: {
      label: '角度传感器', kind: 'analog', size: 76,
      thumb: function () {
        return pcb(52, 52, {
          bg: '#2f3740', round: true, pins: 3,
          inner: '<div class="m3d-angle-dial"><i></i></div>'
        });
      }
    },
    powerMeter: {
      label: '数字功率计', kind: 'i2c', size: 88,
      thumb: function () {
        return pcb(64, 50, {
          bg: '#1b3a52', pins: 4,
          inner: '<div class="m3d-meter-lcd">2.4V<br>0.3A</div>' +
            '<div class="m3d-meter-bar"><i></i></div>'
        });
      }
    },
    pm25: {
      label: 'PM2.5', kind: 'digital', size: 96,
      thumb: function () {
        return pcb(70, 52, {
          bg: '#3a414c', pins: 5,
          inner: '<div class="m3d-slot"></div><div class="m3d-fan-mini"></div>' + led()
        });
      }
    },
    baro: {
      label: '气压传感器', kind: 'i2c', size: 68,
      thumb: function () {
        return pcb(46, 40, {
          bg: '#3a6ea5', pins: 4,
          inner: '<div class="m3d-chip"></div>'
        });
      }
    },
    camera: {
      label: 'AI 摄像头', kind: 'i2c', size: 92,
      thumb: function () {
        return pcb(62, 48, {
          bg: '#20252b', pins: 4,
          inner: '<div class="m3d-cam"><i></i></div><div class="m3d-cam-led"></div>'
        });
      }
    },
    mic: {
      label: '麦克风', kind: 'analog', size: 62,
      thumb: function () {
        return pcb(46, 46, {
          bg: '#37474f', round: true, pins: 3,
          inner: '<div class="m3d-grille"></div>'
        });
      }
    },

    /* ---- 执行器 / 模块 ---- */
    ledModule: {
      label: 'LED 模块', kind: 'digital', size: 74,
      thumb: function () {
        return pcb(52, 44, {
          bg: '#2b3038', pins: 3,
          inner: '<div class="m3d-bulb"></div><div class="m3d-lcd-mini"></div>'
        });
      }
    },
    rgbStrip: {
      label: 'RGB 灯带', kind: 'digital', size: 92,
      thumb: function () {
        return pcb(66, 36, {
          bg: '#1a1d21', pins: 3,
          inner: '<div class="m3d-strip"><i></i><i></i><i></i><i></i><i></i></div>'
        });
      }
    },
    relay: {
      label: '继电器模块', kind: 'digital', size: 88,
      thumb: function () {
        return pcb(66, 54, {
          bg: '#1f3a5c', pins: 4,
          inner: '<div class="m3d-relay"></div>' +
            '<div class="m3d-terminal"><i></i><i></i><i></i></div>' + led('on')
        });
      }
    },
    fan: {
      label: '风扇模块', kind: 'pwm', size: 94,
      thumb: function () {
        return pcb(60, 60, {
          bg: '#5aa8cc', round: true, pins: 3,
          inner: '<div class="m3d-fan-blades"><i></i></div><div class="m3d-fan-hub"></div>'
        });
      }
    },
    heater: {
      label: '加热元件', kind: 'pwm', size: 80,
      thumb: function () {
        return pcb(54, 54, {
          bg: '#e0552c', round: true, pins: false,
          inner: '<div class="m3d-coil"></div>'
        });
      }
    },
    pump: {
      label: '水泵', kind: 'pwm', size: 84,
      thumb: function () {
        return pcb(56, 50, {
          bg: '#2f9e8e', pins: 3,
          inner: '<div class="m3d-pump-in"></div><div class="m3d-drip"></div>'
        });
      }
    },
    motor: {
      label: '减速电机', kind: 'pwm', size: 86,
      thumb: function () {
        return '<div class="m3d pcb" style="width:60px;height:52px;background:#cf7a16;border-radius:8px">' +
          '<div class="m3d-motor"></div>' + hdr(2, 'side') + '</div>';
      }
    },
    car: {
      label: '小车', kind: 'digital', size: 118,
      thumb: function () {
        return '<div class="m3d pcb" style="width:76px;height:44px;background:#3d7ea6;border-radius:6px">' +
          '<div class="m3d-car-win"></div><div class="m3d-wheel"></div><div class="m3d-wheel"></div>' +
          '<div class="m3d-wheel"></div><div class="m3d-wheel"></div></div>';
      }
    },
    robot: {
      label: '机器人', kind: 'motor', size: 110,
      thumb: function () {
        return '<div class="m3d pcb" style="width:64px;height:58px;background:#f2f5f9;' +
          'border:2px solid #b9c2ce;border-radius:12px;position:relative">' +
          /* AI 摄像头双眼 */
          '<div style="position:absolute;left:12px;top:12px;width:12px;height:12px;' +
          'border-radius:50%;background:#1d2530;box-shadow:22px 0 0 #1d2530"></div>' +
          '<div style="position:absolute;left:15px;top:15px;width:6px;height:6px;' +
          'border-radius:50%;background:#4a90d9;box-shadow:22px 0 0 #4a90d9"></div>' +
          /* 地面颜色传感器（巡线探头） */
          '<div style="position:absolute;left:24px;top:32px;width:16px;height:7px;' +
          'border-radius:3px;background:#3a4048"></div>' +
          '<div style="position:absolute;left:29px;top:33px;width:6px;height:5px;' +
          'border-radius:2px;background:#43c46f"></div>' +
          /* 轮子 */
          '<div class="m3d-wheel" style="left:6px;bottom:-7px"></div>' +
          '<div class="m3d-wheel" style="right:6px;bottom:-7px;left:auto"></div></div>';
      }
    },
    button: {
      label: '按钮模块', kind: 'digital', size: 74,
      thumb: function () {
        return pcb(52, 46, {
          bg: '#2f9e8e', pins: 3,
          inner: '<div class="m3d-bigbtn"></div>'
        });
      }
    },
    /* 第三十六轮：人体红外与 MP3 模块的 3D 缩略图 */
    pir: {
      label: '人体红外', kind: 'digital', size: 74,
      thumb: function () {
        return pcb(52, 46, {
          bg: '#2b3038', pins: 3,
          inner: '<div class="m3d-lcd-mini"></div>'
        });
      }
    },
    mp3: {
      label: 'MP3 模块', kind: 'digital', size: 84,
      thumb: function () {
        return pcb(60, 44, {
          bg: '#1f3a5c', pins: 4,
          inner: '<div class="m3d-strip"><i></i><i></i><i></i><i></i></div>'
        });
      }
    },
    remote: {
      label: '红外遥控器', kind: 'digital', size: 92,
      thumb: function () {
        return pcb(58, 54, {
          bg: '#2b3038', pins: 3,
          inner: '<div class="m3d-remote"><i></i><i></i><i></i><i></i></div>'
        });
      }
    },
  };

  /* ============================================================
   * 第三十二轮：补齐剩余 18 个拓展硬件的 3D 模型
   * 设备库有 40 项，MODELS 原来只有 22 个，缺的这批在
   * 「硬件连接」里只能显示一个灰底占位框，看不出设备长什么样。
   * 造型依据 DFRobot 各模块资料页的实物图，全部用 SVG + CSS 拼装。
   * ============================================================ */
  function board(w, h, inner) {
    return '<div class="m3d m3d-board-flat" style="width:' + w + 'px;height:' + h + 'px">' +
      inner + '</div>';
  }

  /* 第七十四轮：纯矢量缩略图（SVG 内联，缩放不失真）。
     雨滴 / 水位 / 水质 / 溶解氧 / 有源蜂鸣器 / ML5 六款硬件用它，
     在「硬件连接」面板与拓展库里都是同一张矢量图。 */
  function vec(inner, vb) {
    return '<div class="m3d m3d-vec"><svg viewBox="' + (vb || '0 0 64 58') +
      '" preserveAspectRatio="xMidYMid meet">' + inner + '</svg></div>';
  }

  MODELS.traceCar = {
    label: '巡线小车', kind: 'pwm', size: 116,
    thumb: function () {
      return board(100, 66,
        /* 底部双驱轮 + 前面两个万向轮 */
        '<div class="m3d-wheel" style="left:10px;top:14px"></div>' +
        '<div class="m3d-wheel" style="left:64px;top:14px"></div>' +
        '<div class="m3d-motor" style="left:12px;top:40px"></div>' +
        '<div class="m3d-motor" style="left:70px;top:40px"></div>' +
        /* 车体 */
        '<div class="m3d-pcb" style="position:absolute;left:8px;top:6px;width:84px;height:22px;' +
        'border-radius:4px;background:#1f6fb2;box-shadow:0 2px 0 rgba(0,0,0,.35)"></div>' +
        /* 底部两路巡线传感器 */
        '<div class="m3d-trk-line" style="left:26px"></div>' +
        '<div class="m3d-trk-line" style="left:46px"></div>' +
        '<div class="m3d-trk-led" style="left:36px"></div>');
    }
  };

  MODELS.radio = {
    label: '无线广播', kind: 'digital', size: 70,
    thumb: function () {
      return board(58, 44,
        '<svg width="30" height="24" viewBox="0 0 30 24" style="position:absolute;left:14px;top:8px">' +
        '<path d="M15,22 a13,13 0 0 1 0,-20 a13,13 0 0 1 0,20z" fill="none" stroke="#7fb3d5" stroke-width="2"/>' +
        '<path d="M15,22 a8,8 0 0 1 0,-13 a8,8 0 0 1 0,13z" fill="none" stroke="#7fb3d5" stroke-width="2"/>' +
        '<circle cx="15" cy="15" r="2.4" fill="#7fb3d5"/></svg>');
    }
  };
  MODELS.wifi = {
    label: 'WiFi', kind: 'digital', size: 74,
    thumb: function () {
      return board(60, 46,
        '<svg width="34" height="24" viewBox="0 0 34 24" style="position:absolute;left:13px;top:6px">' +
        '<path d="M2,18 a24,24 0 0 1 30,0" fill="none" stroke="#3dcf8e" stroke-width="2.4"/>' +
        '<path d="M8,20 a15,15 0 0 1 18,0" fill="none" stroke="#3dcf8e" stroke-width="2.4"/>' +
        '<circle cx="17" cy="21" r="2.6" fill="#3dcf8e"/></svg>');
    }
  };
  MODELS.ntp = {
    label: '网络授时', kind: 'digital', size: 70,
    thumb: function () {
      return board(56, 42,
        '<div class="m3d-lcd-mini">08:30</div>' +
        '<svg width="16" height="16" viewBox="0 0 16 16" style="position:absolute;right:6px;top:5px">' +
        '<circle cx="8" cy="8" r="6.4" fill="none" stroke="#7fb3d5" stroke-width="1.6"/>' +
        '<path d="M8,4.4 V8 L10.6,9.8" stroke="#7fb3d5" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>');
    }
  };
  MODELS.mqtt = {
    label: 'MQTT 物联网', kind: 'digital', size: 84,
    thumb: function () {
      return board(68, 52,
        '<svg width="44" height="22" viewBox="0 0 44 22" style="position:absolute;left:12px;top:8px">' +
        '<path d="M4,18 a15,15 0 0 1 36,0" fill="none" stroke="#7c5cd6" stroke-width="2.2"/>' +
        '<path d="M13,19 a8,8 0 0 1 18,0" fill="none" stroke="#7c5cd6" stroke-width="2.2"/>' +
        '<circle cx="22" cy="19" r="2.6" fill="#7c5cd6"/>' +
        '<rect x="17" y="2" width="10" height="7" rx="1.5" fill="#7c5cd6" opacity=".7"/></svg>');
    }
  };
  MODELS.asr = {
    label: 'WiFi语音识别', kind: 'digital', size: 78,
    thumb: function () {
      return board(62, 48,
        '<div class="m3d-grille" style="left:8px;top:8px;width:24px;height:32px"></div>' +
        '<svg width="22" height="26" viewBox="0 0 22 26" style="position:absolute;right:10px;top:10px">' +
        '<rect x="8" y="3" width="6" height="12" rx="3" fill="#5fb3d4"/>' +
        '<path d="M4,12 a7,7 0 0 0 14,0" fill="none" stroke="#5fb3d4" stroke-width="2"/>' +
        '<path d="M11,19 L11,23 L7,23" stroke="#5fb3d4" stroke-width="2" fill="none" stroke-linecap="round"/></svg>');
    }
  };
  MODELS.weather = {
    label: '天气', kind: 'digital', size: 84,
    thumb: function () {
      return board(68, 52,
        '<svg width="40" height="34" viewBox="0 0 40 34" style="position:absolute;left:14px;top:8px">' +
        '<circle cx="13" cy="13" r="6" fill="#ffd76b"/>' +
        '<path d="M15,29 a6.5,6.5 0 0 1 1,-13 a8.5,8.5 0 0 1 16,3 a6,6 0 0 1 -2,10z" ' +
        'fill="#e8eef5" stroke="#7c8ea3" stroke-width="1.8"/></svg>');
    }
  };
  MODELS.magnetic = {
    label: '磁场传感器', kind: 'i2c', size: 68,
    thumb: function () {
      return pcb(46, 44, {
        bg: '#37474f', pins: 4,
        inner: '<svg width="30" height="26" viewBox="0 0 30 26" style="position:absolute;left:8px;top:9px">' +
          '<path d="M15,24 a9,9 0 0 1 0,-22" fill="none" stroke="#e05a4e" stroke-width="2.4" stroke-linecap="round"/>' +
          '<path d="M15,24 a9,9 0 0 0 0,-22" fill="none" stroke="#5fb3d4" stroke-width="2.4" stroke-linecap="round"/>' +
          '<text x="15" y="6" font-size="8" fill="#cfd8e3" text-anchor="middle" font-family="sans-serif">N</text>' +
          '</svg>'
      });
    }
  };
  MODELS.gps = {
    label: '卫星定位', kind: 'digital', size: 88,
    thumb: function () {
      return board(70, 52,
        '<svg width="34" height="28" viewBox="0 0 34 28" style="position:absolute;left:18px;top:4px">' +
        '<path d="M17,26 L11,10 A9,9 0 0 1 23,10 Z" fill="#5fb3d4" stroke="#3d8ca8" stroke-width="1.8"/>' +
        '<circle cx="17" cy="13" r="4" fill="#e8eef5"/></svg>' +
        '<div class="m3d-hdr m3d-4pin"></div>');
    }
  };
  MODELS.qrcode = {
    label: '二维码', kind: 'digital', size: 70,
    thumb: function () {
      return board(56, 48,
        '<svg width="36" height="36" viewBox="0 0 36 36" style="position:absolute;left:10px;top:6px">' +
        '<rect width="36" height="36" fill="#fff"/>' +
        '<g fill="#1b2028">' +
        '<rect x="3" y="3" width="9" height="9"/><rect x="24" y="3" width="9" height="9"/>' +
        '<rect x="3" y="24" width="9" height="9"/>' +
        '<rect x="15" y="4" width="3" height="3"/><rect x="15" y="10" width="3" height="3"/>' +
        '<rect x="4" y="15" width="3" height="3"/><rect x="10" y="15" width="3" height="3"/>' +
        '<rect x="16" y="15" width="3" height="3"/><rect x="22" y="16" width="3" height="3"/>' +
        '<rect x="29" y="16" width="3" height="3"/><rect x="15" y="21" width="3" height="3"/>' +
        '<rect x="21" y="22" width="3" height="3"/><rect x="27" y="24" width="3" height="3"/>' +
        '<rect x="15" y="29" width="3" height="3"/><rect x="22" y="30" width="3" height="3"/>' +
        '</g></svg>');
    }
  };
  MODELS.rfid = {
    label: 'RFID 射频卡', kind: 'i2c', size: 76,
    thumb: function () {
      return board(60, 46,
        '<div class="m3d-coil"></div>' +
        '<svg width="22" height="26" viewBox="0 0 22 26" style="position:absolute;left:32px;top:10px">' +
        '<rect x="2" y="5" width="18" height="16" rx="2.5" fill="#f6f7f9" stroke="#c2c8d0" stroke-width="1.6"/>' +
        '<rect x="5" y="8" width="6" height="6" rx="1" fill="#8aa0b8"/>' +
        '<rect x="13" y="8" width="4" height="10" rx="1" fill="#c2c8d0"/></svg>');
    }
  };
  MODELS.speech2 = {
    label: '离线语音识别', kind: 'digital', size: 82,
    thumb: function () {
      return board(66, 48,
        '<div class="m3d-grille" style="left:8px;top:10px;width:22px;height:28px"></div>' +
        '<div class="m3d-chip" style="left:34px;top:12px"></div>' +
        '<div class="m3d-led on" style="left:52px;top:14px"></div>' +
        '<div class="m3d-hdr m3d-4pin"></div>');
    }
  };

  /* ---- 第七十五轮：旋钮电位器矢量图 ----
     Bluebit 旋钮模块：红色底板 + 灰色面板 + 带指针的旋钮 + 刻度 + G/V/S 引脚 */
  MODELS.knob = {
    label: '旋钮电位器', kind: 'analog', size: 92,
    thumb: function () {
      var ticks = '';
      for (var i = 0; i < 9; i++) {
        var a = (-140 + i * 35) * Math.PI / 180;
        var x1 = 32 + Math.cos(a) * 12.6, y1 = 33 + Math.sin(a) * 12.6;
        var x2 = 32 + Math.cos(a) * 15.2, y2 = 33 + Math.sin(a) * 15.2;
        ticks += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) +
          '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) +
          '" stroke="#c9d2dc" stroke-width="1.3" stroke-linecap="round"/>';
      }
      return vec(
        '<rect x="6" y="10" width="52" height="36" rx="5" fill="#b52f2a" ' +
        'stroke="#7d1f1b" stroke-width="1.2"/>' +
        '<rect x="6" y="6" width="52" height="36" rx="5" fill="#7e858e" ' +
        'stroke="#4d535a" stroke-width="1.2"/>' +
        '<rect x="9" y="9" width="46" height="30" rx="3" fill="#a9b0b8" opacity=".55"/>' +
        ticks +
        '<circle cx="32" cy="33" r="10.6" fill="#262b31" stroke="#111418" stroke-width="1.3"/>' +
        '<circle cx="32" cy="33" r="8.1" fill="#343b43"/>' +
        '<line x1="32" y1="33" x2="26.4" y2="26.4" stroke="#f2f5f8" ' +
        'stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="32" cy="33" r="2.6" fill="#8d97a2"/>' +
        '<g font-family="Arial,sans-serif" font-size="4.6" fill="#eaf0f6" ' +
        'text-anchor="middle"><text x="15" y="38">G</text>' +
        '<text x="49" y="38">V</text></g>' +
        '<text x="32" y="47" font-family="Arial,sans-serif" font-size="4.6" ' +
        'fill="#eaf0f6" text-anchor="middle">S / AO</text>' +
        '<g fill="#d9a441"><rect x="13" y="44" width="4" height="9" rx="1"/>' +
        '<rect x="30" y="44" width="4" height="9" rx="1"/>' +
        '<rect x="47" y="44" width="4" height="9" rx="1"/></g>' +
        '<circle cx="13" cy="52" r="1.4" fill="#f0d489"/>' +
        '<circle cx="47" cy="52" r="1.4" fill="#f0d489"/>');
    }
  };

  /* ---- 第七十四轮：六款新硬件的矢量模型 ---- */

  /* 雨滴传感器：深蓝感应板 + 梳状电极 + 雨滴 */
  MODELS.rain = {
    label: '雨滴传感器', kind: 'analog', size: 84,
    thumb: function () {
      return vec(
        '<rect x="5" y="7" width="54" height="42" rx="6" fill="#123a5f" stroke="#2f6ea8" stroke-width="1.2"/>' +
        '<g stroke="#79b8ea" stroke-width="2" stroke-linecap="round">' +
        '<path d="M12 14h14M12 20h14M12 26h14M12 32h14"/></g>' +
        '<path d="M45 12c-3.4 5.2-5 7.9-5 10.2a5 5 0 0 0 10 0c0-2.3-1.6-5-5-10.2z" fill="#4aa3e8"/>' +
        '<circle cx="45" cy="22" r="1.4" fill="#cdeaff" opacity=".9"/>' +
        '<rect x="12" y="38" width="40" height="1.6" rx=".8" fill="#2f6ea8" opacity=".7"/>' +
        '<g fill="#c9a23c"><rect x="12" y="49" width="4" height="7" rx="1"/>' +
        '<rect x="24" y="49" width="4" height="7" rx="1"/>' +
        '<rect x="36" y="49" width="4" height="7" rx="1"/></g>' +
        '<circle cx="14" cy="12" r="1.6" fill="#4aa3e8" opacity=".8"/>');
    }
  };

  /* 水位传感器：白色长条板 + 水位面 + 梳齿电极 */
  MODELS.water = {
    label: '水位传感器', kind: 'analog', size: 88,
    thumb: function () {
      return vec(
        '<rect x="8" y="5" width="48" height="38" rx="4" fill="#f4f8f2" stroke="#b6cfae" stroke-width="1.2"/>' +
        '<path d="M8 24h48v15a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" fill="#5cc6d8" opacity=".9"/>' +
        '<path d="M8 24c4-3 8 3 12 0s8 3 12 0 8 3 12 0 8 3 12 0" fill="none" ' +
        'stroke="#2f9fbc" stroke-width="1.6"/>' +
        '<g stroke="#8fb98a" stroke-width="1"><path d="M15 9v11M23 9v11M31 9v11M39 9v11M47 9v11"/></g>' +
        '<g stroke="#7fbf8a" stroke-width="1.4"><path d="M15 31v8M23 31v8M31 31v8M39 31v8M47 31v8"/></g>' +
        '<g fill="#c9a23c"><rect x="20" y="44" width="4" height="9" rx="1"/>' +
        '<rect x="30" y="44" width="4" height="9" rx="1"/>' +
        '<rect x="40" y="44" width="4" height="9" rx="1"/></g>');
    }
  };

  /* TDS 水质传感器：蓝色主板 + 两根金属探针 */
  MODELS.tds = {
    label: 'TDS 水质', kind: 'analog', size: 92,
    thumb: function () {
      return vec(
        '<rect x="5" y="8" width="30" height="40" rx="4" fill="#0e3a5e" stroke="#2a6f9e" stroke-width="1.2"/>' +
        '<circle cx="15" cy="17" r="3" fill="#4aa3e8"/>' +
        '<circle cx="25" cy="17" r="3" fill="#4aa3e8"/>' +
        '<rect x="10" y="26" width="20" height="7" rx="2" fill="#1b5a86"/>' +
        '<path d="M12 38h16M12 42h10" stroke="#3f86b5" stroke-width="1.6" stroke-linecap="round"/>' +
        '<rect x="40" y="9" width="5" height="38" rx="2.4" fill="#d3dbe4" stroke="#9aa8b8"/>' +
        '<rect x="50" y="9" width="5" height="38" rx="2.4" fill="#d3dbe4" stroke="#9aa8b8"/>' +
        '<path d="M42.5 47v5M52.5 47v5" stroke="#8fa3b8" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="53" cy="31" r="1.6" fill="#eaf6ff" opacity=".9"/>');
    }
  };

  /* 溶解氧传感器：圆形探头 + 线缆 */
  MODELS.oxygen = {
    label: '溶解氧', kind: 'analog', size: 88,
    thumb: function () {
      return vec(
        '<path d="M18 27H9a5 5 0 0 0-5 5v14" fill="none" stroke="#39485a" ' +
        'stroke-width="3.4" stroke-linecap="round"/>' +
        '<circle cx="36" cy="26" r="16" fill="#e9f0f7" stroke="#9fb4c8" stroke-width="2"/>' +
        '<circle cx="36" cy="26" r="10" fill="#2f80c9"/>' +
        '<circle cx="36" cy="26" r="4.6" fill="#eaf6ff" opacity=".9"/>' +
        '<path d="M26 15a14 14 0 0 1 8-3" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/>' +
        '<g fill="#c9a23c"><rect x="30" y="42" width="4" height="9" rx="1"/>' +
        '<rect x="38" y="42" width="4" height="9" rx="1"/></g>');
    }
  };

  /* 有源蜂鸣器：圆柱外壳 + 顶部出音孔 + 声波 */
  MODELS.activeBuzzer = {
    label: '有源蜂鸣器', kind: 'digital', size: 78,
    thumb: function () {
      return vec(
        '<path d="M14 12q-5 7 0 14M50 12q5 7 0 14" stroke="#e8c24a" stroke-width="1.8" ' +
        'fill="none" stroke-linecap="round" opacity=".9"/>' +
        '<rect x="18" y="16" width="28" height="28" rx="4" fill="#1b1f24"/>' +
        '<ellipse cx="32" cy="17" rx="14" ry="6" fill="#2b3138"/>' +
        '<ellipse cx="32" cy="17" rx="14" ry="6" fill="none" stroke="#111418" stroke-width="1"/>' +
        '<circle cx="32" cy="17" r="2.4" fill="#0a0c0e"/>' +
        '<g fill="#454c54"><circle cx="27" cy="15" r="1"/><circle cx="37" cy="15" r="1"/>' +
        '<circle cx="32" cy="21" r="1"/></g>' +
        '<rect x="22" y="43" width="4" height="10" rx="1" fill="#c9a23c"/>' +
        '<rect x="30" y="43" width="4" height="10" rx="1" fill="#c9a23c"/>' +
        '<rect x="38" y="43" width="4" height="10" rx="1" fill="#c9a23c"/>');
    }
  };

  /* 机器学习(ML5)：玫红卡片 + 摄像头镜头 + AI */
  MODELS.ml5 = {
    label: '机器学习(ML5)', kind: 'none', size: 96,
    thumb: function () {
      return vec(
        '<rect x="4" y="6" width="56" height="44" rx="9" fill="#fff2f7" ' +
        'stroke="#e6357a" stroke-width="1.8"/>' +
        '<circle cx="23" cy="27" r="11" fill="#2b2f36"/>' +
        '<circle cx="23" cy="27" r="6.4" fill="#0e2a33"/>' +
        '<circle cx="23" cy="27" r="3" fill="#63f5ff"/>' +
        '<circle cx="20.6" cy="24.6" r="1.3" fill="#eafcff" opacity=".9"/>' +
        '<text x="45" y="32" font-size="12" font-weight="bold" fill="#d81b60" ' +
        'text-anchor="middle" font-family="Arial, sans-serif">AI</text>' +
        '<rect x="9" y="40" width="10" height="3" rx="1.5" fill="#f8bbd0"/>' +
        '<circle cx="54" cy="13" r="2" fill="#63f5ff"/>');
    }
  };

  /* 第九十五轮：心率血氧模块（MAX30102）矢量图
     按 assets/heart-rate-module.png 产品图重绘：黑色圆角外壳 + 下沿红色
     电路板 + 内凹感应窗 + 灰色椭圆传感区 + 左侧两颗红孔 + 右侧三条丝印，
     底部补上 I2C 4Pin 金手指（硬件连线里按 4Pin I2C 设备接线）。
     纯 SVG，硬件连线缩放与放大都不失真。 */
  MODELS.heartRate = {
    label: '心率血氧模块', kind: 'i2c', size: 88,
    thumb: function () {
      return vec(
        '<rect x="5" y="13" width="54" height="34" rx="5" fill="#e8402f"/>' +
        '<rect x="5" y="7" width="54" height="34" rx="5" fill="#2b2f36" stroke="#171a1f" stroke-width="1.2"/>' +
        '<path d="M10 9h44" stroke="#4a5058" stroke-width="1.2" opacity=".7"/>' +
        /* 左侧两颗红色定位孔 */
        '<circle cx="14" cy="15" r="2.6" fill="#7a1e18" stroke="#f05a4a" stroke-width="1"/>' +
        '<circle cx="14" cy="33" r="2.6" fill="#7a1e18" stroke="#f05a4a" stroke-width="1"/>' +
        /* 内凹的感应窗 */
        '<rect x="21" y="14" width="33" height="23" rx="2" fill="#14171b" stroke="#474e57" stroke-width="1"/>' +
        '<ellipse cx="36.5" cy="25.5" rx="11" ry="7.6" fill="#4a5058" stroke="#5f6872" stroke-width="1"/>' +
        '<ellipse cx="36.5" cy="25.5" rx="7.6" ry="5" fill="#393e45"/>' +
        '<text x="36.5" y="27.2" font-size="3.4" fill="#a9b1ba" text-anchor="middle" ' +
        'font-family="Arial, sans-serif">MAX</text>' +
        /* 右侧三条白色丝印 */
        '<g stroke="#d7dde4" stroke-width="1" opacity=".85">' +
        '<path d="M49 18v12M51.5 18v12M54 18v12"/></g>' +
        /* 下沿红色板露出的一线 */
        '<path d="M6 40h52" stroke="#ff6a58" stroke-width="1.4" opacity=".8"/>' +
        /* I2C 4Pin 金手指 */
        '<g fill="#c9a23c"><rect x="14" y="46" width="4" height="8" rx="1"/>' +
        '<rect x="24" y="46" width="4" height="8" rx="1"/>' +
        '<rect x="36" y="46" width="4" height="8" rx="1"/>' +
        '<rect x="46" y="46" width="4" height="8" rx="1"/></g>');
    }
  };

  function deviceModel(id) {
    var m = MODELS[id];
    if (!m) return null;
    return m;
  }
  /* 供拓展库 / 素材库使用 */
  ZKB.devMeta3D = MODELS;

  /* ============================================================
   * 掌控板正反面 SVG（严格对照 DFRobot 资料图绘制）
   * 正面：A 字母在按键左侧、B 字母在按键右侧；屏幕与麦克风整体上移
   * 背面：按资料图重绘，无长横线、无 PYTHON 金手指
   * ============================================================ */
  /* ============================================================
   * RGB 指示灯：金色外框 + 灯珠 + 光晕
   * 结构：金色外框（金属座）→ 黑色灯座 → 外层光晕 → 柔光环 → 灯珠本体
   * 三层同圆心，syncRGB 只改 fill / opacity，光晕即自动生效。
   * ============================================================ */
  var RGB_CY = 45;
  /* 第三十七轮：三颗灯珠拉开间距（原来 23 单位，视觉上挤成一团） */
  var RGB_CX = [158, 191, 224];
  function rgbLamp(id, cx) {
    /* 绘制顺序（后画的在上层）：
         1. 金色外框（灯珠的金属座，第三十七轮新增）
         2. 黑色灯座（最下）
         3. 大光晕   ← 必须压在灯座之上，否则被黑色遮罩盖住看不见
         4. 柔光环
         5. 灯珠本体 + 高光
       这样亮灯时光晕是"浮"在黑色灯座上方的，模拟灯光溢出的效果。 */
    return '<g class="b3-rgb-lamp" data-lamp="' + id + '">' +
      /* 1) 金色外框（灯珠金属座） */
      '<circle cx="' + cx + '" cy="' + RGB_CY + '" r="9.6" fill="#e8c24a"/>' +
      '<circle cx="' + cx + '" cy="' + RGB_CY + '" r="9.6" fill="none" ' +
      'stroke="#a8862a" stroke-width="1"/>' +
      /* 2) 灯座（黑底，最下层） */
      '<circle cx="' + cx + '" cy="' + RGB_CY + '" r="7.4" fill="#0b0e11" ' +
      'stroke="#39414b" stroke-width="1"/>' +
      /* 3) 最外层光晕（大而淡，营造发光溢出；位于灯座之上） */
      '<circle class="b3-rgb-glow" id="' + id + '-glow" cx="' + cx + '" cy="' + RGB_CY +
      '" r="13" fill="#0e1114" opacity="0"/>' +
      /* 4) 中层柔光 */
      '<circle class="b3-rgb-halo" id="' + id + '-halo" cx="' + cx + '" cy="' + RGB_CY +
      '" r="7" fill="#0e1114" opacity="0"/>' +
      /* 5) 灯珠本体（最上层，最亮） */
      '<circle class="b3-rgb-core" id="' + id + '" cx="' + cx + '" cy="' + RGB_CY +
      '" r="5.6" fill="#15181c"/>' +
      /* 6) 白炽亮点（亮灯时灯芯发白，模拟 LED 刺眼的高光，最上层） */
      '<circle class="b3-rgb-hot" id="' + id + '-hot" cx="' + cx + '" cy="' + RGB_CY +
      '" r="3" fill="#ffffff" opacity="0"/>' +
      /* 高光点（让灯珠看起来是球体而非平贴色块） */
      '<circle cx="' + (cx - 2) + '" cy="' + (RGB_CY - 2) + '" r="1.8" fill="#fff" opacity=".28"/>' +
      '</g>';
  }

  function faceFront() {
    return '' +
      /* ---- PCB ---- */
      '<rect x="0" y="0" width="420" height="260" rx="16" fill="#1b1e22"/>' +
      '<rect x="3" y="3" width="414" height="254" rx="14" fill="#22262b"/>' +
      /* TYPE-C（上边缘中偏左） */
      '<rect x="168" y="0" width="44" height="11" rx="3" fill="#9aa3ad"/>' +
      '<rect x="175" y="2.5" width="30" height="7" rx="2" fill="#454f5a"/>' +
      /* ---- A 键：字母在键的左侧 ---- */
      '<text x="42" y="40" text-anchor="middle" fill="#f0f3f6" font-size="22" font-weight="bold">A</text>' +
      '<g class="b3-pressable" data-act="btn" data-key="A" title="按键 A">' +
      '<circle cx="82" cy="32" r="24" fill="transparent"/>' +
      /* 大金圈 + 中心白孔 + 周围小孔（资料图为金色圆盘） */
      '<circle cx="82" cy="32" r="19" fill="#e8c24a"/>' +
      '<circle cx="82" cy="32" r="14" fill="#f5f7f9"/>' +
      '<circle cx="82" cy="32" r="14" fill="none" stroke="#c9a83c" stroke-width="1.5"/>' +
      ringHoles(82, 32, 17, 16, 10) +
      '<circle cx="82" cy="32" r="15.5" fill="none" stroke="#a8862a" stroke-width="1" opacity=".7"/>' +
      '</g>' +
      /* ---- B 键：字母在键的右侧 ---- */
      '<g class="b3-pressable" data-act="btn" data-key="B" title="按键 B">' +
      '<circle cx="338" cy="32" r="24" fill="transparent"/>' +
      '<circle cx="338" cy="32" r="19" fill="#e8c24a"/>' +
      '<circle cx="338" cy="32" r="14" fill="#f5f7f9"/>' +
      '<circle cx="338" cy="32" r="14" fill="none" stroke="#c9a83c" stroke-width="1.5"/>' +
      ringHoles(338, 32, 17, 16, 10) +
      '<circle cx="338" cy="32" r="15.5" fill="none" stroke="#a8862a" stroke-width="1" opacity=".7"/>' +
      '</g>' +
      '<text x="378" y="40" text-anchor="middle" fill="#f0f3f6" font-size="22" font-weight="bold">B</text>' +
      /* ---- 中间：RGB 三灯（第九十八轮：删掉充电口两侧多余的竖向虚线柱） ---- */
      rgbLamp('b3-rgb-0', RGB_CX[0]) +
      rgbLamp('b3-rgb-1', RGB_CX[1]) +
      rgbLamp('b3-rgb-2', RGB_CX[2]) +
      /* ---- 麦克风（左）与光线传感器（右）
         第九十八轮：感应区统一为 48×64、同一 y 起点，左右对称水平对齐；
         点击任一区域都弹出「板载传感器调节」弹窗 ---- */
      '<g class="b3-pressable" data-act="sensor" data-k="sound" title="麦克风（点击调节声音）">' +
      '<rect x="10" y="82" width="48" height="64" rx="12" fill="transparent"/>' +
      '<circle cx="34" cy="104" r="12" fill="none" stroke="#d8dde2" stroke-width="2"/>' +
      '<circle cx="34" cy="104" r="3.6" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<path d="M28,108 q6,7 12,0" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<path d="M24,104 v2 a10,10 0 0 0 20,0 v-2" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<circle cx="34" cy="130" r="9" fill="none" stroke="#d8dde2" stroke-width="2.2"/>' +
      '</g>' +
      '<g class="b3-pressable" data-act="sensor" data-k="light" title="光线传感器（点击调节光线）">' +
      '<rect x="362" y="82" width="48" height="64" rx="12" fill="transparent"/>' +
      '<circle cx="386" cy="104" r="12" fill="none" stroke="#d8dde2" stroke-width="2"/>' +
      '<circle cx="386" cy="104" r="3.6" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<path d="M386,90 v-4 M386,118 v4 M372,104 h-4 M400,104 h4" ' +
      'stroke="#d8dde2" stroke-width="1.4"/>' +
      '<circle cx="386" cy="130" r="9" fill="none" stroke="#d8dde2" stroke-width="2.2"/>' +
      '<rect x="377" y="127" width="18" height="6" rx="2" fill="#e2603c"/>' +
      '</g>' +
      /* ---- TFT 屏幕（白色外框 + 黑色屏面），上移 ---- */
      '<rect x="66" y="66" width="288" height="128" rx="4" fill="#f4f6f8"/>' +
      '<rect x="76" y="76" width="268" height="108" rx="3" fill="#05070a"/>' +
      /* 品牌 + 二维码 + 编号（屏幕下方白框内） */
      '<text x="86" y="182" fill="#2b3138" font-size="15" font-weight="bold">掌控板</text>' +
      '<g opacity=".55"><rect x="164" y="170" width="15" height="15" fill="none" stroke="#2b3138" stroke-width="1.1"/>' +
      '<rect x="166.5" y="172.5" width="3.4" height="3.4" fill="#2b3138"/>' +
      '<rect x="173" y="172.5" width="3.4" height="3.4" fill="#2b3138"/>' +
      '<rect x="166.5" y="179" width="3.4" height="3.4" fill="#2b3138"/>' +
      '<rect x="173" y="179" width="3.4" height="3.4" fill="#2b3138"/></g>' +
      '<text x="186" y="178" fill="#2b3138" font-size="11" font-family="monospace">01234</text>' +
      '<text x="186" y="189" fill="#2b3138" font-size="11" font-family="monospace">56789</text>' +
      /* ---- 圆形金色焊盘（屏幕下方居中）→ 第二十五轮改为「语音小圆点」----
         点击弹出语音小窗口：语音转文字 + 文字转语音 */
      voiceDot(210, 210, '#f5f7f9', '#2b3138') +
      /* ---- 触摸焊盘 P Y T H O N ---- */
      touchPads() +
      /* 无线 / 蓝牙图标（右侧丝印） */
      btIcon(392, 214);
  }

  /* 金圈周围的焊点（资料图中的小圆孔） */
  function ringHoles(cx, cy, r, n, holeR) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2;
      s += '<circle cx="' + (cx + Math.cos(a) * r).toFixed(1) +
        '" cy="' + (cy + Math.sin(a) * r).toFixed(1) + '" r="' + holeR +
        '" fill="#a8862a" opacity=".85"/>';
    }
    return s;
  }

  /* 蓝牙图标（丝印） */
  function btIcon(x, y) {
    return '<g transform="translate(' + x + ',' + y + ')" opacity=".85" ' +
      'stroke="#c9d1d9" stroke-width="1.5" fill="none">' +
      '<path d="M0,-7 L5,-3 L0,1 M0,7 L5,3 L0,-1 M0,-7 v14"/></g>';
  }

  /* 触摸焊盘：P Y T H O N（金色方块 + 黑色小圆点） */
  /* ============================================================
   * 第二十五轮：语音小圆点
   * 原来这里是一个纯装饰的金色圆形焊盘（屏幕下方居中），
   * 现在把它改成可点击的语音入口：点击弹出语音小窗口
   *（语音转文字 + 文字转语音）。正面带 id（用于高亮），
   * 背面同样可点但不重复 id。
   * ============================================================ */
  function voiceDot(cx, cy, innerFill, ink) {
    return '<g class="b3-pressable b3-voice-dot" data-act="voice" id="board-voice-dot"' +
      ' title="语音（点击打开语音转文字 / 文字转语音）">' +
      /* 透明热区：把可点击范围扩大到 44×44，便于点中 */
      '<rect x="' + (cx - 22) + '" y="' + (cy - 22) + '" width="44" height="44" rx="10" fill="transparent"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="11" fill="#e8c24a"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="7.5" fill="' + innerFill + '"/>' +
      /* 麦克风剪影 */
      '<g fill="none" stroke="' + ink + '" stroke-width="1.3" stroke-linecap="round">' +
      '<path d="M' + (cx - 3) + ',' + (cy - 2.4) + 'v1.8a3,3 0 0 0 6,0v-1.8"/>' +
      '<path d="M' + (cx - 4.4) + ',' + (cy - 0.4) + 'a4.4,4.4 0 0 0 8.8,0"/>' +
      '<line x1="' + cx + '" y1="' + (cy + 4) + '" x2="' + cx + '" y2="' + (cy + 5.6) + '"/></g>' +
      '</g>';
  }

  function touchPads() {
    var letters = ['P', 'Y', 'T', 'H', 'O', 'N'];
    return letters.map(function (t, i) {
      var x = 24 + i * 66;
      return '<g class="b3-pressable" data-act="touch" data-key="' + t + '" title="触摸 ' + t + '">' +
        '<rect x="' + x + '" y="228" width="56" height="30" rx="3" fill="#e8c24a"/>' +
        '<circle cx="' + (x + 10) + '" cy="236" r="3.2" fill="#1b1e22"/>' +
        '<text x="' + (x + 30) + '" y="252" text-anchor="middle" fill="#1b1e22" ' +
        'font-size="17" font-weight="bold" font-family="monospace">' + t + '</text></g>';
    }).join('');
  }

  /* ============================================================
   * 背面：按资料图重绘（PCB 元件 + 底部 0/1/2/V/G 排针）
   * 不含长横线、不含 PYTHON 金手指
   * ============================================================ */
  function faceBack() {
    var s = '';
    /* PCB */
    s += '<rect x="0" y="0" width="420" height="260" rx="16" fill="#141619"/>';
    s += '<rect x="3" y="3" width="414" height="254" rx="14" fill="#1a1d21"/>';
    /* 顶部两处黑色接口（电池座 / 排线座） */
    s += '<rect x="14" y="4" width="40" height="18" rx="2" fill="#0d0f11"/>';
    s += '<rect x="366" y="4" width="40" height="18" rx="2" fill="#0d0f11"/>';
    /* TYPE-C（中上） */
    s += '<rect x="176" y="0" width="68" height="20" rx="4" fill="#b6bec6"/>';
    s += '<rect x="186" y="4" width="48" height="13" rx="2" fill="#8a939c"/>';
    s += '<rect x="196" y="7" width="28" height="7" rx="1.5" fill="#5c656e"/>';

    /* 左侧 VCC / GND 丝印与黄色测试点 */
    s += '<text x="16" y="60" fill="#c9d1d9" font-size="9" font-weight="bold">VCC</text>';
    s += '<text x="16" y="188" fill="#c9d1d9" font-size="9" font-weight="bold">GND</text>';
    s += '<rect x="12" y="68" width="14" height="30" rx="3" fill="#e8c24a"/>';
    s += '<rect x="12" y="150" width="14" height="30" rx="3" fill="#e8c24a"/>';

    /* RESET 按键 */
    s += '<rect x="34" y="66" width="34" height="24" rx="3" fill="#e8e8ea" stroke="#9aa3ad"/>';
    s += '<text x="51" y="82" text-anchor="middle" fill="#2b3138" font-size="8" font-weight="bold">RESET</text>';

    /* 喇叭 */
    s += '<rect x="34" y="104" width="30" height="30" rx="3" fill="#4a525c"/>';
    s += speaker(49, 119);

    /* 蜂鸣器（左侧小圆 + 丝印） */
    s += '<circle cx="96" cy="62" r="8" fill="none" stroke="#c9d1d9" stroke-width="1.4"/>';
    s += speaker(96, 62, 1);
    s += '<text x="112" y="60" fill="#8a939e" font-size="6">蜂鸣器</text>';
    s += '<text x="112" y="70" fill="#8a939e" font-size="6">0d</text>';

    /* 麦克风（右上丝印） */
    s += speaker(392, 62, 1);
    s += '<text x="376" y="78" text-anchor="middle" fill="#8a939e" font-size="6">MIC</text>';

    /* 顶部两枚金色圆焊盘（对应正面的 A/B 键背面） */
    s += '<circle cx="82" cy="32" r="16" fill="#e8c24a"/>';
    s += '<circle cx="82" cy="32" r="11" fill="#1a1d21"/>';
    s += ringHoles(82, 32, 14, 14, 1.6);
    s += '<circle cx="338" cy="32" r="16" fill="#e8c24a"/>';
    s += '<circle cx="338" cy="32" r="11" fill="#1a1d21"/>';
    s += ringHoles(338, 32, 14, 14, 1.6);

    /* 各类贴片元件（用小方块矩阵模拟丝印特征） */
    s += smd(126, 18, 26, 12) + smd(160, 18, 18, 12) + smd(240, 18, 18, 12) + smd(268, 18, 26, 12);
    s += smd(112, 46, 16, 10) + smd(136, 46, 12, 10) + smd(120, 72, 20, 12) + smd(152, 72, 14, 10);
    s += smd(112, 100, 14, 14) + smd(134, 100, 14, 14) + smd(160, 100, 20, 12);
    s += smd(78, 120, 30, 12) + smd(78, 142, 22, 12) + smd(112, 142, 16, 10);
    s += smd(196, 84, 34, 22) + smd(240, 84, 26, 18) + smd(276, 84, 18, 18);
    s += smd(196, 118, 22, 16) + smd(226, 118, 16, 16) + smd(252, 116, 14, 14);
    s += smd(196, 146, 28, 12) + smd(232, 146, 18, 12) + smd(258, 144, 16, 16);
    s += smd(300, 120, 20, 20) + smd(300, 150, 16, 16) + smd(330, 130, 22, 14);
    s += smd(78, 168, 24, 12) + smd(112, 168, 14, 12) + smd(136, 166, 12, 14);
    s += smd(300, 168, 26, 12) + smd(334, 166, 18, 14);

    /* 主芯片（带丝印） */
    s += '<rect x="196" y="112" width="0" height="0" fill="none"/>';
    s += '<text x="196" y="188" fill="#8a939e" font-size="6">Z</text>' +
      '<text x="176" y="198" fill="#8a939e" font-size="6">X</text>' +
      '<text x="216" y="198" fill="#8a939e" font-size="6">Y</text>';
    s += '<circle cx="210" cy="182" r="10" fill="none" stroke="#c9d1d9" stroke-width="1.2"/>';
    s += '<path d="M210,172 v20 M200,182 h20" stroke="#c9d1d9" stroke-width="1"/>';

    /* 品牌丝印 + 版本 */
    s += '<text x="30" y="205" fill="#e8ebef" font-size="16" font-weight="bold">掌控板</text>';
    s += '<rect x="96" y="194" width="34" height="14" rx="3" fill="#2b3138" stroke="#5a636e"/>';
    s += '<text x="113" y="205" text-anchor="middle" fill="#c9d1d9" font-size="9" font-weight="bold">2.0.1</text>';
    /* 圆形金色焊盘 → 语音小圆点（与正面同心，背面同样可点；去掉 id 避免与正面重复） */
    s += voiceDot(210, 210, '#1a1d21', '#c9d1d9')
      .replace(' id="board-voice-dot"', '')
      .replace('class="b3-pressable b3-voice-dot"', 'class="b3-pressable b3-voice-dot b3-face-back-voice"');
    /* 圆形认证图标（丝印） */
    s += '<circle cx="272" cy="202" r="10" fill="none" stroke="#c9d1d9" stroke-width="1.3"/>';
    s += '<path d="M268,206 l4,-8 l4,8" fill="none" stroke="#c9d1d9" stroke-width="1.3"/>';

    /* 底部引脚排针 0 / 1 / 2 / V / G（金色长条 + 编号） */
    s += pinStrip();
    return s;
  }

  /* ============================================================
   * 第九十七轮：掌控板 3.0 的 3D 立体模型（正 / 反面）
   * 与 2.0 共用同一套场景、翻转 / 摇晃 / 2D-3D 视角与事件协议；
   * 屏幕画布仍叫 #b3-oled，RGB 灯珠仍叫 b3-rgb-0/1/2，
   * 所以 sim-engine 的屏幕绘制与 syncRGB 的灯光效果无需改动。
   * 外形按官方正面 / 背面功能介绍图重绘：
   *   正面 A/B 金色圆环在上方两角、TFT 彩屏居中、
   *   左右麦克风双圆孔、屏幕下方光敏传感器、底部 PYTHON 金手指。
   * ============================================================ */
  function faceFront3() {
    var s = '';
    /* ---- 板体 ---- */
    s += '<rect x="0" y="0" width="420" height="260" rx="16" fill="#15181c"/>';
    s += '<rect x="3" y="3" width="414" height="254" rx="14" fill="#252a31"/>';
    s += '<path d="M12 12h396" stroke="#3a424c" stroke-width="1" opacity=".6"/>';
    /* TYPE-C 充电口（上边缘正中） */
    s += '<rect x="186" y="0" width="48" height="12" rx="3" fill="#b6bec6"/>';
    s += '<rect x="194" y="3" width="32" height="8" rx="2" fill="#59636d"/>';
    /* 顶部型号丝印放在 TYPE-C 下方会与排针 / RGB 灯挤在一起，
       型号文字已在屏幕下边框标出，这里不再重复 */
    /* ---- A 键（圆环 + 周围小孔） ---- */
    s += '<text x="72" y="48" text-anchor="middle" fill="#f0f3f6" font-size="24" ' +
      'font-weight="bold" font-family="Arial, sans-serif">A</text>';
    s += '<g class="b3-pressable" data-act="btn" data-key="A" title="按键 A">' +
      '<circle cx="121" cy="40" r="26" fill="transparent"/>' +
      '<circle cx="121" cy="40" r="20" fill="#e8c24a"/>' +
      '<circle cx="121" cy="40" r="14.5" fill="#f5f7f9"/>' +
      '<circle cx="121" cy="40" r="14.5" fill="none" stroke="#c9a83c" stroke-width="1.5"/>' +
      ringHoles(121, 40, 18, 16, 10) + '</g>';
    /* ---- B 键 ---- */
    s += '<g class="b3-pressable" data-act="btn" data-key="B" title="按键 B">' +
      '<circle cx="299" cy="40" r="26" fill="transparent"/>' +
      '<circle cx="299" cy="40" r="20" fill="#e8c24a"/>' +
      '<circle cx="299" cy="40" r="14.5" fill="#f5f7f9"/>' +
      '<circle cx="299" cy="40" r="14.5" fill="none" stroke="#c9a83c" stroke-width="1.5"/>' +
      ringHoles(299, 40, 18, 16, 10) + '</g>';
    s += '<text x="348" y="48" text-anchor="middle" fill="#f0f3f6" font-size="24" ' +
      'font-weight="bold" font-family="Arial, sans-serif">B</text>';
    /* A/B 之间的扩展排针 */
    for (var i = 0; i < 6; i++) {
      s += '<rect x="' + (176 + i * 12) + '" y="27" width="7" height="12" rx="1.5" ' +
        'fill="#d9b347"/>';
    }
    /* ---- RGB 三颗灯珠（灯光效果挂在这些 id 上） ---- */
    s += rgbLamp('b3-rgb-0', 190) + rgbLamp('b3-rgb-1', 210) + rgbLamp('b3-rgb-2', 230);
    /* ---- 左右麦克风（各有上下两个圆孔，热区一次覆盖） ---- */
    s += '<g class="b3-pressable" data-act="sensor" data-k="sound" title="麦克风（点击调节麦克风）">' +
      '<rect x="8" y="82" width="52" height="72" rx="10" fill="transparent"/>' +
      '<circle cx="34" cy="110" r="13" fill="none" stroke="#d8dde2" stroke-width="2"/>' +
      '<circle cx="34" cy="110" r="4" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<path d="M28,114 q6,7 12,0" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<circle cx="34" cy="140" r="12" fill="none" stroke="#d8dde2" stroke-width="2.4"/>' +
      '</g>';
    s += '<g class="b3-pressable" data-act="sensor" data-k="sound" title="麦克风 2（点击调节麦克风）">' +
      '<rect x="360" y="82" width="52" height="72" rx="10" fill="transparent"/>' +
      '<circle cx="386" cy="110" r="13" fill="none" stroke="#d8dde2" stroke-width="2"/>' +
      '<circle cx="386" cy="110" r="4" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<path d="M380,114 q6,7 12,0" fill="none" stroke="#d8dde2" stroke-width="1.6"/>' +
      '<circle cx="386" cy="140" r="12" fill="none" stroke="#d8dde2" stroke-width="2.4"/>' +
      '</g>';
    /* ---- 1.47 英寸全彩 TFT 彩屏（320×172，约 1.86:1）----
       第九十九轮：按真机分辨率重绘屏面比例，屏面 212×114 = 1.86:1；
       #b3-oled 的定位由 .b3-scene.model3 .b3-oled 同步到同一区域。 */
    s += '<rect x="94" y="66" width="232" height="130" rx="4" fill="#f4f6f8"/>' +
      '<rect x="104" y="76" width="212" height="114" rx="3" fill="#05070a"/>';
    /* 白色下边框内的丝印（只有 10px 高，字号要小，避免压到黑屏） */
    s += '<text x="104" y="193" fill="#2b3138" font-size="10" ' +
      'font-weight="bold">掌控板 3.0</text>' +
      '<text x="316" y="193" text-anchor="end" fill="#8a939e" font-size="8" ' +
      'font-family="monospace">1.47" TFT · 320x172</text>';
    /* ---- 光敏传感器（屏幕下方正中，点击弹板载传感器面板） ---- */
    s += '<g class="b3-pressable" data-act="sensor" data-k="light" title="光敏传感器（点击调节光线）">' +
      '<rect x="186" y="199" width="48" height="22" rx="8" fill="transparent"/>' +
      '<circle cx="210" cy="210" r="8" fill="none" stroke="#e8edf3" stroke-width="1.8"/>' +
      '<circle cx="210" cy="210" r="2.6" fill="none" stroke="#e8edf3" stroke-width="1.2"/>' +
      '<path d="M210,198 v-4 M210,222 v4 M198,210 h-4 M222,210 h4" ' +
      'stroke="#e8edf3" stroke-width="1.4"/></g>';
    /* ---- 底部 PYTHON 六个金色触摸焊盘 ---- */
    var padNames = ['P', 'Y', 'T', 'H', 'O', 'N'];
    var padCx = [42, 105, 168, 231, 294, 357];
    for (var p = 0; p < padNames.length; p++) {
      var cx = padCx[p];
      s += '<g class="b3-pressable" data-act="touch" data-key="' + padNames[p] +
        '" title="触摸焊盘 ' + padNames[p] + '（PYTHON 金手指）">' +
        '<rect x="' + (cx - 24) + '" y="224" width="48" height="28" rx="3" ' +
        'fill="#d4a83f" stroke="#a8862a" stroke-width="1"/>' +
        '<path d="M' + (cx - 24) + ' 236h48" stroke="#f0d180" stroke-width="1" opacity=".7"/>' +
        '<text x="' + cx + '" y="245" text-anchor="middle" fill="#3a3020" ' +
        'font-size="19" font-weight="bold" font-family="Arial, sans-serif">' +
        padNames[p] + '</text>' +
        '<rect x="' + (cx - 24) + '" y="224" width="48" height="28" rx="3" ' +
        'fill="transparent"/></g>';
    }
    return s;
  }

  function faceBack3() {
    var s = '';
    s += '<rect x="0" y="0" width="420" height="260" rx="16" fill="#121417"/>';
    s += '<rect x="3" y="3" width="414" height="254" rx="14" fill="#1b1e22"/>';
    /* TYPE-C 充电口 */
    s += '<rect x="182" y="0" width="56" height="20" rx="4" fill="#b6bec6"/>' +
      '<rect x="192" y="4" width="36" height="13" rx="2" fill="#5c656e"/>';
    /* 两颗 A/B 键的背面焊盘 */
    s += '<circle cx="121" cy="40" r="16" fill="#e8c24a"/>' +
      '<circle cx="121" cy="40" r="11" fill="#1b1e22"/>' +
      ringHoles(121, 40, 14, 14, 1.6);
    s += '<circle cx="299" cy="40" r="16" fill="#e8c24a"/>' +
      '<circle cx="299" cy="40" r="11" fill="#1b1e22"/>' +
      ringHoles(299, 40, 14, 14, 1.6);
    /* 六轴传感器 / 磁场传感器 */
    s += smd(70, 66, 34, 22) + '<text x="87" y="80" text-anchor="middle" fill="#c9d1d9" ' +
      'font-size="7">六轴</text>';
    s += smd(316, 66, 34, 22) + '<text x="333" y="80" text-anchor="middle" fill="#c9d1d9" ' +
      'font-size="7">磁场</text>';
    /* 主芯片 */
    s += '<rect x="148" y="92" width="124" height="66" rx="6" fill="#14171b" ' +
      'stroke="#4a525c" stroke-width="1.4"/>';
    s += '<text x="210" y="128" text-anchor="middle" fill="#e8ebef" font-size="17" ' +
      'font-weight="bold" font-family="Arial, sans-serif">ESP32-S3</text>';
    /* 喇叭（带音孔） */
    s += '<circle cx="92" cy="164" r="27" fill="#2b3138" stroke="#59626d" stroke-width="1.4"/>' +
      speaker(92, 164, 1.15);
    /* RESET 按键 */
    s += '<rect x="340" y="146" width="36" height="26" rx="3" fill="#e8e8ea" stroke="#9aa3ad"/>' +
      '<text x="358" y="163" text-anchor="middle" fill="#2b3138" font-size="7" ' +
      'font-weight="bold">RESET</text>';
    /* 丝印与认证 */
    s += '<text x="26" y="210" fill="#e8ebef" font-size="16" font-weight="bold">掌控板</text>' +
      '<text x="118" y="210" fill="#e2603c" font-size="14" font-weight="bold">3.0</text>';
    s += '<circle cx="210" cy="206" r="11" fill="none" stroke="#c9d1d9" stroke-width="1.3"/>' +
      '<path d="M205,210 l5,-9 l5,9" fill="none" stroke="#c9d1d9" stroke-width="1.3"/>';
    /* 背面同样有金手指（无 PYTHON 字母） */
    for (var i = 0; i < 6; i++) {
      var cx = 42 + i * 63;
      s += '<rect x="' + (cx - 24) + '" y="224" width="48" height="28" rx="3" ' +
        'fill="#d4a83f" stroke="#a8862a" stroke-width="1"/>';
    }
    return s;
  }

  /* 贴片元件（矩形焊盘） */
  function smd(x, y, w, h) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
      '" rx="1.5" fill="#2e343b" stroke="#4a525c" stroke-width="1"/>';
  }

  /* 喇叭图标 */
  function speaker(x, y, sc) {
    var k = sc || 1;
    return '<g transform="translate(' + x + ',' + y + ') scale(' + k + ')" ' +
      'fill="none" stroke="#c9d1d9" stroke-width="1.6" stroke-linecap="round">' +
      '<path d="M-7,-3 h4 l5,-4 v14 l-5,-4 h-4 Z"/>' +
      '<path d="M6,-4 q3,4 0,8"/><path d="M9,-7 q5,7 0,14"/></g>';
  }

  /* 底部引脚排针 0 / 1 / 2 / V / G（资料图：金色长条 + 编号 + 圆形焊孔） */
  function pinStrip() {
    var labels = ['0', '1', '2', 'V', 'G'];
    var out = '';
    labels.forEach(function (t, i) {
      var x = 16 + i * 78;
      out += '<rect x="' + x + '" y="224" width="70" height="34" rx="3" fill="#e8c24a"/>';
      /* 每段上的多排小孔 */
      for (var r = 0; r < 3; r++) {
        for (var c = 0; c < 7; c++) {
          out += '<circle cx="' + (x + 7 + c * 9) + '" cy="' + (229 + r * 8) +
            '" r="1.7" fill="#1a1d21"/>';
        }
      }
      out += '<text x="' + (x + 52) + '" y="254" text-anchor="middle" fill="#1a1d21" ' +
        'font-size="15" font-weight="bold" font-family="monospace">' + t + '</text>';
    });
    return out;
  }
  /* ============================================================
   * 2D 模式的引脚标注层
   *
   * 依据官方资料「mPython掌控板_pin_define.jpg」的元件布局：
   *   正面左上 = 按键 A，左上偏中 = EXT / GND / OLED / 麦克风，
   *   右上 = 按键 B 与声音传感器，中间 = RGB LED，
   *   底部金手指 = P Y T H O N 触摸焊盘。
   * 用绝对定位的标签覆盖在板面上（只在 2D 模式显示）。
   * ============================================================ */
  function pinLabelsHTML() {
    /* 全部放在板面内部的空白处（左侧麦克风区、右侧光线区、
       RGB 灯与屏幕之间的空隙、底部焊盘右侧），
       避免溢出到面板外被裁剪。 */
    var items = [
      { t: '按键 A', x: 1.5, y: 5.5, w: 11, a: 'r' },
      { t: 'RGB LED', x: 30, y: 19, w: 18, a: 'c' },
      { t: '按键 B', x: 76, y: 5.5, w: 11, a: 'l' },
      { t: '麦克风', x: 1.5, y: 33, w: 10, a: 'r' },
      { t: '光线传感器', x: 70, y: 38, w: 20, a: 'l' },
      { t: '语音小圆点', x: 44, y: 79, w: 16, a: 'c' }
    ];
    return items.map(function (it) {
      return '<span class="b3-pin-label' + (it.a === 'r' ? ' r' : (it.a === 'l' ? ' l' : ' c')) +
        '" style="left:' + it.x + '%;top:' + it.y + '%;width:' + it.w + '%">' +
        '<i></i>' + it.t + '</span>';
    }).join('');
  }

  /* 第九十八轮：掌控板 3.0 的 2D 标注层
     按官方正面功能图逐项标注按钮与传感器，2D 视图里一眼能对照功能 */
  function pinLabelsHTML3() {
    var items = [
      { t: 'TYPE-C 充电口', x: 43, y: 1.5, w: 14, a: 'c' },
      { t: '按键 A', x: 20, y: 4, w: 10, a: 'l' },
      { t: '按键 B', x: 70, y: 4, w: 10, a: 'r' },
      { t: 'RGB LED', x: 41, y: 16, w: 18, a: 'c' },
      { t: '麦克风 1', x: 1, y: 30, w: 14, a: 'r' },
      { t: '麦克风 2', x: 85, y: 30, w: 14, a: 'r' },
      { t: '全彩 TFT 320x172', x: 41, y: 27, w: 22, a: 'c' },
      { t: '光敏传感器', x: 43, y: 76, w: 14, a: 'c' },
      { t: 'PYTHON 触摸键', x: 39, y: 94, w: 22, a: 'c' }
    ];
    return items.map(function (it) {
      return '<span class="b3-pin-label' + (it.a === 'r' ? ' r' : (it.a === 'l' ? ' l' : ' c')) +
        '" style="left:' + it.x + '%;top:' + it.y + '%;width:' + it.w + '%">' +
        '<i></i>' + it.t + '</span>';
    }).join('');
  }

  /* ============================================================
   * 构建 3D / 2D 场景
   *
   * 第三十七轮：新增 2D / 3D 切换。
   *   3D —— 立体视角（透视 + 可拖拽旋转 + 翻转看背面）
   *   2D —— 平面正视图（无透视，附引脚标注层，便于对照官方引脚定义图）
   *
   * 两套视图共用同一份 SVG（faceFront / faceBack）与同一块 OLED 画布，
   * 因此切换时不需要重建画布，屏幕内容也不会丢。
   * ============================================================ */
  function build(model) {
    host = document.getElementById('sim-board-wrap');
    if (!host) { console.warn('未找到 #sim-board-wrap，跳过 3D 板构建'); return; }
    /* 第九十七轮：同一套 3D 场景可渲染掌控板或掌控板 3.0，
       仅需换正反面 SVG；灯光 / 屏幕 / 翻转 / 摇晃逻辑完全共用。 */
    mainModel = (model === 'mpython3') ? 'mpython3' :
      (model === 'mpython2' ? 'mpython2' : mainModel);
    var frontSVG = (mainModel === 'mpython3') ? faceFront3() : faceFront();
    var backSVG = (mainModel === 'mpython3') ? faceBack3() : faceBack();
    flipped = false;
    /* 高度以 2.0 板为基准，3.0 板按产品介绍图同样为 420×260 的 viewBox */
    /* 高度加高：留出「PYTHON」金手指字母的显示空间（虚拟仿真主视图） */
    host.innerHTML =
      '<div class="b3-scene' + (mainModel === 'mpython3' ? ' model3' : '') + '" id="b3-scene">' +
      /* 板子（3D，可翻转）——板下不再显示硬件区，改由「硬件连接」弹窗承载 */
      '<div class="b3-board-wrap" id="b3-board-wrap">' +
      '<div class="b3-board" id="b3-board">' +
      '<div class="b3-face b3-front" id="b3-front">' +
      '<svg viewBox="0 0 420 260" class="b3-svg">' + frontSVG + '</svg>' +
      '<canvas id="b3-oled" width="128" height="64" class="b3-oled"></canvas>' +
      '</div>' +
      '<div class="b3-face b3-back" id="b3-back">' +
      '<svg viewBox="0 0 420 260" class="b3-svg">' + backSVG + '</svg>' +
      '</div>' +
      '<div class="b3-edge"></div>' +
      '</div>' +
      /* 2D 模式专用：引脚标注层（对照官方「引脚定义」图）。
         放在 .b3-board 之外 —— .b3-face 有圆角裁剪，标签放里面会被切掉 */
      '<div class="b3-pins" id="b3-pins">' +
      (mainModel === 'mpython3' ? pinLabelsHTML3() : pinLabelsHTML()) + '</div>' +
      '</div>' +
      /* 控制条 */
      '<div class="b3-tools">' +
      '<span class="b3-viewswitch" title="切换 2D 平面图 / 3D 立体图">' +
      '<button class="b3-vs-btn active" id="b3-v-3d" data-view="3d">3D</button>' +
      '<button class="b3-vs-btn" id="b3-v-2d" data-view="2d">2D</button>' +
      '</span>' +
      '<button class="b3-btn" id="b3-flip" title="翻转查看正反面">🔄 翻转</button>' +
      '<button class="b3-btn" id="b3-shake" title="模拟摇晃掌控板">📳 摇晃</button>' +
      /* 第九十七轮：3.0 可在立体模型与官方产品图之间切换 */
      (mainModel === 'mpython3'
        ? '<button class="b3-btn" id="b3-photo" title="切换为官方产品图（仍可点击 A/B、金手指与传感器）">📷 产品图</button>'
        : '') +
      '<select id="b3-shake-mode" class="b3-select" title="选择摇晃方式">' +
      SHAKE_MODES.map(function (m) {
        return '<option value="' + m.id + '">' + m.name + '</option>';
      }).join('') +
      '</select>' +
      /* 第四十二轮：右侧的「正面 / 背面」和「上下摇晃（Y 轴）」提示已隐藏。
         翻转状态与摇晃方式都能从按钮本身看出来，
         这些文字占了位置，把控制条挤成两行。
         元素保留（display:none），JS 仍会更新它们，需要时可恢复显示。 */
      '<span class="b3-hint b3-hint-off" id="b3-side">正面</span>' +
      '<span class="b3-hint b3-hint-off" id="b3-shake-hint"></span>' +
      '</div>' +
      '</div>' +
      /* 语音小窗口（第二十五轮：点屏幕下方的语音小圆点弹出）。
         必须挂在 .b3-scene 之外——场景有 perspective，fixed 子元素会继承 3D 变换
         上下文导致 fixed 坐标被扭曲。配色靠 .b3-scene 之外单独覆盖。 */
      (ZKB.SimBoard && ZKB.SimBoard.voicePanelHTML ? ZKB.SimBoard.voicePanelHTML() : '');

    wireSvg = null;
    devLayer = null;
    loadShakeMode();
    bindBoardEvents();
    setShakeMode(shakeMode);
    /* 恢复上次选择的 2D / 3D 视图 */
    var savedView = ZKB.Store && ZKB.Store.getLocal(VIEW_KEY);
    setView(savedView === '2d' ? '2d' : '3d');
  }

  /* ============================================================
   * 交互
   * ============================================================ */
  function bindBoardEvents() {
    var flipBtn = document.getElementById('b3-flip');
    if (flipBtn) flipBtn.addEventListener('click', function () {
      flipped = !flipped;
      var b = document.getElementById('b3-board');
      if (b) b.classList.toggle('flipped', flipped);
      var side = document.getElementById('b3-side');
      if (side) side.textContent = flipped ? '背面' : '正面';
      /* 第四十二轮：右侧的「正面 / 背面」提示已隐藏，
         改把当前朝向写进按钮的 title 与文字里，信息不丢。 */
      if (flipBtn) {
        flipBtn.textContent = flipped ? '🔄 翻回正面' : '🔄 翻转';
        flipBtn.title = flipped ? '当前看的是背面，点一下翻回正面' : '翻转查看正反面';
      }
      /* 翻转后重画接口高亮（位置随视角变化） */
      setTimeout(function () {
        if (ZKB.WireLib) ZKB.WireLib.render();
        /* 翻转动画结束后重新贴语音小窗 */
        if (ZKB.SimBoard && ZKB.SimBoard.placeVoicePanel) ZKB.SimBoard.placeVoicePanel();
      }, 420);
    });

    var shakeBtn = document.getElementById('b3-shake');
    if (shakeBtn) shakeBtn.addEventListener('click', doShake);

    /* 第九十七轮：3.0 立体模型 → 官方产品图 */
    var photoBtn = document.getElementById('b3-photo');
    if (photoBtn) photoBtn.addEventListener('click', function () {
      if (ZKB.SimBoard && ZKB.SimBoard.setBoard3Mode) ZKB.SimBoard.setBoard3Mode('photo');
    });

    /* ============================================================
     * 第三十七轮：2D / 3D 视图切换
     * ============================================================ */
    ['b3-v-3d', 'b3-v-2d'].forEach(function (id) {
      var btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', function () {
        setView(btn.getAttribute('data-view'));
      });
    });

    /* 3D 模式：按住板子可拖拽旋转视角 */
    bindDragRotate();

    /* 摇晃方式选择 */
    var shakeSel = document.getElementById('b3-shake-mode');
    if (shakeSel) {
      shakeSel.addEventListener('change', function () {
        setShakeMode(this.value);
        ZKB.toast('摇晃方式：' + currentShake().name);
      });
    }

    /* 按键 / 触摸 / 传感器点击（复用 sim-board 的事件委托） */
    var board = document.getElementById('b3-board');
    if (board) {
      board.addEventListener('mousedown', function (e) {
        var t = e.target.closest ? e.target.closest('.b3-pressable') : null;
        if (!t) return;
        var act = t.getAttribute('data-act');
        if (act === 'btn') {
          var k = t.getAttribute('data-key');
          if (ZKB.SimBoard) ZKB.SimBoard.pressBtn(k, true);
        } else if (act === 'touch') {
          var p = t.getAttribute('data-key');
          if (ZKB.SimBoard) ZKB.SimBoard.pressTouch(p, true);
        } else if (act === 'sensor') {
          if (ZKB.SimBoard) ZKB.SimBoard.openSensorPanel(t.getAttribute('data-k'));
        } else if (act === 'voice') {
          /* 第二十五轮：点语音小圆点 → 切换语音小窗口 */
          if (ZKB.SimBoard) ZKB.SimBoard.toggleVoicePanel();
        }
        e.preventDefault();
      });
      /* 语音小窗口的关闭按钮 */
      var vclose = document.getElementById('voice-close');
      if (vclose) {
        vclose.addEventListener('click', function (e) {
          e.stopPropagation();
          if (ZKB.SimBoard) ZKB.SimBoard.closeVoicePanel();
        });
      }
    }
    document.addEventListener('mouseup', function () {
      ['A', 'B'].forEach(function (k) { if (ZKB.SimBoard) ZKB.SimBoard.pressBtn(k, false); });
      ['P', 'Y', 'T', 'H', 'O', 'N'].forEach(function (k) {
        if (ZKB.SimBoard) ZKB.SimBoard.pressTouch(k, false);
      });
    });

    window.addEventListener('resize', function () {
      if (ZKB.WireLib) ZKB.WireLib.render();
      /* 窗口尺寸变化后重新贴一次语音小窗（它按板子实测位置定位） */
      if (ZKB.SimBoard && ZKB.SimBoard.placeVoicePanel) ZKB.SimBoard.placeVoicePanel();
    });
  }

  /* ============================================================
   * 第三十七轮：2D / 3D 视图切换
   *
   * 3D —— .b3-scene 无 flat 类，保留 perspective + rotateX(12deg)，
   *      板面可以按住拖拽改变视角，也可以翻转看背面。
   * 2D —— 加 .flat 类：去掉透视与倾斜，正面平铺展示，
   *      并显示引脚标注层（对照官方「引脚定义」图）。
   * 两套视图共用同一块 OLED 画布与同一套事件绑定，切换不丢状态。
   * ============================================================ */
  var view = '3d';
  var VIEW_KEY = 'zkb_view_mode_v1';

  function setView(v) {
    view = (v === '2d') ? '2d' : '3d';
    var scene = document.getElementById('b3-scene');
    if (scene) scene.classList.toggle('flat', view === '2d');
    /* 2D 模式下隐藏翻转（背面与平面正视图无意义） */
    var flipBtn = document.getElementById('b3-flip');
    if (flipBtn) flipBtn.style.display = (view === '2d') ? 'none' : '';
    /* 按钮高亮 */
    ['b3-v-3d', 'b3-v-2d'].forEach(function (id) {
      var b = document.getElementById(id);
      if (!b) return;
      b.classList.toggle('active', b.getAttribute('data-view') === view);
    });
    /* 2D 下如果板子是背面状态，先翻回正面 */
    if (view === '2d' && flipped) {
      flipped = false;
      var bd = document.getElementById('b3-board');
      if (bd) bd.classList.remove('flipped');
      var side = document.getElementById('b3-side');
      if (side) side.textContent = '正面';
    }
    /* 记住选择 */
    if (ZKB.Store) ZKB.Store.setLocal(VIEW_KEY, view);
    /* 视角复位 + 重贴语音小窗 */
    applyRotation();
    setTimeout(function () {
      if (ZKB.SimBoard && ZKB.SimBoard.placeVoicePanel) ZKB.SimBoard.placeVoicePanel();
    }, 60);
    return view;
  }

  /* 当前视角（3D 时的旋转角） */
  var rotX = 12, rotY = 0;
  function applyRotation() {
    var wrap = document.getElementById('b3-board-wrap');
    if (!wrap) return;
    if (view === '2d') {
      wrap.style.transform = 'none';
    } else {
      wrap.style.transform = 'rotateX(' + rotX + 'deg) rotateY(' + rotY + 'deg)';
    }
  }

  /* 3D 模式：按住板面拖拽改变视角 */
  function bindDragRotate() {
    var wrap = document.getElementById('b3-board-wrap');
    if (!wrap) return;
    var dragging = false, sx = 0, sy = 0, baseX = 12, baseY = 0, moved = false;
    wrap.addEventListener('mousedown', function (e) {
      if (view === '2d') return;
      /* 点在可交互元件上时不启动拖拽（否则按键按下会同时转视角） */
      if (e.target.closest && e.target.closest('.b3-pressable')) return;
      dragging = true; moved = false;
      sx = e.clientX; sy = e.clientY;
      baseX = rotX; baseY = rotY;
      wrap.style.cursor = 'grabbing';
    });
    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      moved = true;
      rotY = baseY + dx * 0.6;
      rotX = Math.max(-60, Math.min(60, baseX - dy * 0.5));
      applyRotation();
      e.preventDefault();
    });
    document.addEventListener('mouseup', function () {
      if (!dragging) return;
      dragging = false;
      wrap.style.cursor = '';
      /* 拖拽结束后重新贴语音小窗 + 重画连线 */
      if (moved) {
        if (ZKB.WireLib) ZKB.WireLib.render();
        if (ZKB.SimBoard && ZKB.SimBoard.placeVoicePanel) ZKB.SimBoard.placeVoicePanel();
      }
    });
    wrap.style.cursor = 'grab';
  }

  /* ============================================================
   * 摇晃动画
   * ============================================================ */

  /* 摇晃动画 */
  /* ============================================================
   * 摇晃方式：可手动选择方向，加速度读数随之变化
   * mode: updown 上下 | leftright 左右 | fwbw 前后 | rotate 旋转 | random 随机
   *
   * 第三十九轮：每个方向都补齐了**视觉**与**加速度**两套参数：
   *   dx / dy  —— 屏幕平移（左右 / 上下）
   *   dz      —— 前后推拉（沿 Z 轴，透视下表现为板子推近 / 拉远）
   *   rz      —— 绕 Z 轴旋转（原地转圈）
   * 之前「前后摇晃」的 dx/dy/rz 全为 0 → 3D 板完全不动，只有数据在变。
   * ============================================================ */
  var SHAKE_MODES = [
    { id: 'updown', name: '上下摇晃', dx: 0, dy: 1, dz: 0, rz: 0, label: 'Y 轴' },
    { id: 'leftright', name: '左右摇晃', dx: 1, dy: 0, dz: 0, rz: 0, label: 'X 轴' },
    { id: 'fwbw', name: '前后摇晃', dx: 0, dy: 0, dz: 1, rz: 0, label: 'Z 轴推拉' },
    { id: 'rotate', name: '旋转晃动', dx: 0, dy: 0, dz: 0, rz: 1, label: 'Z 轴旋转' },
    { id: 'random', name: '随机摇晃', dx: 0, dy: 0, dz: 0, rz: 0, label: '每次方向随机' }
  ];
  var SHAKE_KEY = 'zkb_shake_mode_v1';
  var shakeMode = 'updown';

  function currentShake() {
    return SHAKE_MODES.filter(function (m) { return m.id === shakeMode; })[0] || SHAKE_MODES[0];
  }
  function setShakeMode(id) {
    var m = SHAKE_MODES.filter(function (x) { return x.id === id; })[0];
    if (!m) return null;
    shakeMode = id;
    if (ZKB.Store) ZKB.Store.setLocal(SHAKE_KEY, id);
    /* 同步下拉框 */
    var sel = document.getElementById('b3-shake-mode');
    if (sel) sel.value = id;
    var lbl = document.getElementById('b3-shake-hint');
    if (lbl) lbl.textContent = m.name + '（' + m.label + '）';
    /* 第四十二轮：右侧的摇晃方式提示已隐藏，
       改把方式写进「摇晃」按钮的 title，信息不丢。 */
    var btn = document.getElementById('b3-shake');
    if (btn) btn.title = '模拟摇晃掌控板（当前：' + m.name + '）';
    return m;
  }
  function loadShakeMode() {
    var id = ZKB.Store && ZKB.Store.getLocal(SHAKE_KEY);
    shakeMode = id || 'updown';
  }

  /* ============================================================
   * 第三十九轮：摇晃的「视觉参数」与「加速度参数」由同一份数据生成，
   * 保证两者永远一致（前后摇晃 → 板子前后推拉 + Z 轴冲击；
   * 随机摇晃 → 每次随机挑一个方向，视觉与数据同步变化）。
   * ============================================================ */
  var SHAKE_DIRS = ['updown', 'leftright', 'fwbw', 'rotate'];

  /* 生成一次摇晃的完整参数 */
  function shakeParams(modeId) {
    var m = SHAKE_MODES.filter(function (x) { return x.id === modeId; })[0] || SHAKE_MODES[0];
    var p = { dx: m.dx, dy: m.dy, dz: m.dz, rz: m.rz, dir: m.id };
    if (m.id === 'random') {
      /* 随机挑一个方向，并把各轴的幅度与正负都随机化 */
      var dir = SHAKE_DIRS[Math.floor(Math.random() * SHAKE_DIRS.length)];
      var base = SHAKE_MODES.filter(function (x) { return x.id === dir; })[0];
      p.dir = dir;
      p.dx = base.dx; p.dy = base.dy; p.dz = base.dz; p.rz = base.rz;
      /* 幅度随机 0.6~1.4 倍 */
      var amp = 0.6 + Math.random() * 0.8;
      p.dx *= amp; p.dy *= amp; p.dz *= amp; p.rz *= amp;
      /* 平移类方向随机正负（左右 / 上下 / 前后各往一边） */
      if (p.dx) p.dx *= Math.random() > 0.5 ? 1 : -1;
      if (p.dy) p.dy *= Math.random() > 0.5 ? 1 : -1;
      if (p.dz) p.dz *= Math.random() > 0.5 ? 1 : -1;
    }
    return p;
  }

  /* 摇晃：视觉动画 + 加速度数据同时按所选方式变化 */
  function doShake() {
    var b = document.getElementById('b3-board');
    var m = currentShake();
    var p = shakeParams(m.id);
    if (b) {
      b.classList.remove('shaking');
      void b.offsetWidth;
      b.classList.add('shaking');
      /* 用内联 CSS 变量覆盖默认的晃动幅度：
         dx/dy 屏幕平移、dz 前后推拉、rz 绕 Z 轴旋转 */
      b.style.animation = '';
      b.style.setProperty('--shake-dx', (p.dx * 10) + 'px');
      b.style.setProperty('--shake-dy', (p.dy * 8) + 'px');
      b.style.setProperty('--shake-dz', (p.dz * 26) + 'px');
      b.style.setProperty('--shake-rz', (p.rz * 8) + 'deg');
    }
    /* 把同一份参数传给加速度计算，保证视觉与读数一致 */
    if (ZKB.SimBoard) ZKB.SimBoard.shake(m.id, p);
    var dirName = SHAKE_MODES.filter(function (x) { return x.id === p.dir; })[0];
    var hint = document.getElementById('b3-shake-hint');
    if (hint && dirName) hint.textContent = dirName.name + '（' + dirName.label + '）';
    setTimeout(function () {
      if (b) {
        b.classList.remove('shaking');
        b.style.animation = '';
        /* 第三十九轮：显式复位 transform，确保摇晃后
           板子精确回到初始位置（不残留任何位移 / 旋转） */
        b.style.transform = '';
      }
      /* 复位提示文字为当前选中的方式 */
      var lbl = document.getElementById('b3-shake-hint');
      if (lbl) lbl.textContent = m.name + '（' + m.label + '）';
    }, 800);
  }

  /* ============================================================
   * OLED 同步：把虚拟屏位图画到 3D 板的 TFT 彩屏上
   *
   * 数据源：sim-engine 的虚拟屏画布。3D 板替换了原 2D 看板后，
   * 该画布可能已不存在或尺寸不同，故此处做多来源兜底：
   *   1) 优先取 #b3-oled（3D 板自带画布，sim-engine 直接绘制到这里）
   *   2) 其次取 #oled-canvas（旧 2D 看板遗留）
   * ============================================================ */
  /* 第九十八轮：掌控板 3.0 是彩色 TFT 屏，不是单色 OLED。
     sim-engine 仍按黑白绘制（2.0 屏幕不变），这里在 3.0 下把画布里的
     灰白像素按行映射成彩色、纯黑底映射成深蓝底，程序画面即变彩色。
     已是彩色的像素不再处理，避免反复叠加。
     第一百零二轮：积木显式选过文字颜色后（state.tftColorMode），
     自动调色板必须整屏让位——白色也是灰白像素，否则「颜色=白」
     会被按行染成红/橙/绿/蓝/紫，与积木下拉不符。 */
  function colorize3Screen(cv) {
    /* 第九十九轮：素材库上传的彩色图片走「真彩直通」，
       不能再按调色板把灰白像素改色，否则图片会失真。 */
    if (ZKB.state && ZKB.state.colorImageMode) return;
    var explicit = !!(ZKB.state && ZKB.state.tftColorMode);
    try {
      var c = cv.getContext('2d');
      if (!c || !c.getImageData) return;
      var img = c.getImageData(0, 0, cv.width, cv.height);
      var d = img.data, w = cv.width, h = cv.height;
      /* 第一百零四轮：3.0 逻辑屏 320×172、5 行每行 34px；
         2.0 仍是 128×64 / 12px（此时本函数也不会被调用）。 */
      var spec = (ZKB.SimEngine && ZKB.SimEngine.oled && ZKB.SimEngine.oled.spec)
        ? ZKB.SimEngine.oled.spec() : { h: 64, line5: 12 };
      var palette = [
        [255, 105, 120], [255, 190, 90], [130, 235, 150], [95, 195, 255], [175, 135, 255]
      ];
      var changed = false;
      for (var i = 0; i < d.length; i += 4) {
        var r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
        if (a === 0) continue;
        if (r > 60 && Math.abs(r - g) < 14 && Math.abs(g - b) < 14) {
          /* 显式颜色模式：灰白像素就是白色文字/图形，保持原色 */
          if (explicit) continue;
          var y = Math.floor((i / 4) / w);
          /* 第一百零三轮：按逻辑坐标的行高划分行带，与 line5/line5color
             的真实行边界对齐（画布放大几倍都不偏）。
             第一百零四轮：行高随主控走 —— 2.0 是 64/12，
             3.0 是 172/34，spec 由 sim-engine 的虚拟屏提供。 */
          var band = Math.min(4, Math.floor(y * spec.h / (h * spec.line5)));
          var col = palette[band];
          d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
          changed = true;
        } else if (r <= 12 && g <= 12 && b <= 12) {
          d[i] = 8; d[i + 1] = 14; d[i + 2] = 26;
          changed = true;
        }
      }
      if (changed) c.putImageData(img, 0, 0);
    } catch (e) { /* 无 canvas 支持时忽略 */ }
  }

  function syncOLED() {
    var dst = document.getElementById('b3-oled');
    if (!dst) return;
    /* 第九十七轮：程序正在显示内容时给屏幕加柔光，
       让「灯光效果」不只体现在 RGB 灯珠上 */
    if (dst.classList) {
      dst.classList.toggle('glowing', !!(ZKB.state && ZKB.state.oledLive));
    }
    /* 若 3D 板画布即为目标（sim-engine 直接绘制），无需再复制 */
    var src = document.getElementById('oled-canvas');
    if (src && src !== dst) {
      try {
        var c = dst.getContext('2d');
        if (!c) return;
        c.imageSmoothingEnabled = false;
        c.drawImage(src, 0, 0, dst.width, dst.height);
      } catch (e) { /* 忽略 */ }
    }
    /* 第九十八轮：3.0 彩色 TFT 屏 */
    if (mainModel === 'mpython3') colorize3Screen(dst);
  }

  /* 供 sim-engine 使用的虚拟屏画布（在 3D 板内） */
  function oledCanvas() {
    return document.getElementById('b3-oled');
  }

  /* RGB 灯珠同步 */
  function syncRGB() {
    var st = ZKB.state;
    if (!st) return;
    for (var i = 0; i < 3; i++) {
      var id = 'b3-rgb-' + i;
      var dot = document.getElementById(id);
      if (!dot) continue;
      var c = st.rgb.dots[i], br = st.rgb.brightness;
      /* 灯珠本体 = 颜色 × 亮度（亮度积木默认值 80%，所以颜色接近原色） */
      var bl = Math.max(0, Math.min(1, br));
      var r = (c[0] * bl) | 0, g = (c[1] * bl) | 0, b2 = (c[2] * bl) | 0;
      var sum = r + g + b2;
      var lit = sum > 12;
      var col = lit ? 'rgb(' + r + ',' + g + ',' + b2 + ')' : '#0d1013';   /* 未亮：更暗 */

      /* 灯珠本体（最上层）：描边高光让灯珠更"实" */
      dot.setAttribute('fill', col);
      dot.setAttribute('stroke', lit ? 'rgba(255,255,255,.7)' : '#2c333a');

      /* 光晕：亮度控制强弱，尺寸保持小巧（半径 20~26 / 11~14） */
      var kk = lit ? Math.min(1, 0.55 + bl * 0.45) : 0;

      var halo = document.getElementById(id + '-halo');
      if (halo) {
        halo.setAttribute('fill', col);
        halo.setAttribute('opacity', (kk * 0.95).toFixed(3));
        /* 第一百零五轮：熄灭时半径回到静态默认，避免空闲态把 SVG
           留成「亮灯半径」；亮灯时才按亮度缩放。 */
        halo.setAttribute('r', lit ? (11 + bl * 3).toFixed(1) : '7');
      }
      var glow = document.getElementById(id + '-glow');
      if (glow) {
        glow.setAttribute('fill', col);
        glow.setAttribute('opacity', (kk * 0.62).toFixed(3));
        glow.setAttribute('r', lit ? (7 + bl * 2).toFixed(1) : '13');
      }
      /* 白炽灯芯：设色后叠加在彩色灯珠上，让灯光看起来更亮更刺眼。
         第一百零五轮：空闲态（灯珠熄灭）必须连同白点一起关掉，
         否则黑色灯珠中心留一颗白点，看着仍像「板载灯打开了」。 */
      var hot = document.getElementById(id + '-hot');
      if (hot) hot.setAttribute('opacity', lit ? (0.35 + kk * 0.55).toFixed(3) : '0');
    }
  }

  /* 掌控板彩灯亮度（0~100）：供舞台台灯联动等外部模块判断「灯是否亮着」 */
  function rgbLitLevel() {
    var s2 = ZKB.state;
    if (!s2 || !s2.rgb || !s2.rgb.dots) return 0;
    var bl = Math.max(0, Math.min(1, s2.rgb.brightness));
    var m = 0;
    for (var i = 0; i < 3; i++) {
      var c2 = s2.rgb.dots[i] || [0, 0, 0];
      m = Math.max(m, c2[0], c2[1], c2[2]);
    }
    return Math.min(100, Math.round(m * bl * 1.2));
  }
  ZKB.rgbLitLevel = rgbLitLevel;

  /* ============================================================
   * 对外接口
   * ============================================================ */
  ZKB.Board3D = {
    build: build,
    /* 第九十七轮：3D 模型对应的主控（由 sim-board 在切换主控时同步） */
    setMainBoard: function (v) { mainModel = (v === 'mpython3') ? 'mpython3' : 'mpython2'; },
    getMainBoard: function () { return mainModel; },
    /* 硬件模型已移至「硬件连接」弹窗（wirelib.js），此处保留空实现以兼容调用 */
    renderDevices: function () { },
    syncOLED: syncOLED,
    /* 供 sim-engine 获取虚拟屏画布 */
    oledCanvas: oledCanvas,
    syncRGB: syncRGB,
    doShake: doShake,
    modelOf: deviceModel,
    /* 摇晃方式 */
    shakeModes: SHAKE_MODES,
    shakeMode: currentShake,
    setShakeMode: setShakeMode,
    /* 第三十九轮：生成摇晃参数（2D 看板的「摇晃」按钮也复用，
       保证两个视图的方向与加速度一致） */
    shakeParams: shakeParams,
    /* 第三十七轮：2D / 3D 视图切换 */
    setView: setView,
    getView: function () { return view; },
    flip: function () {
      var b = document.getElementById('b3-flip');
      if (b) b.click();
    }
  };

})(window);