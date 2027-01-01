/* ============================================================
 * devices.js —— 拓展设备库（元数据 + SVG 图标 + 默认引脚）
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});

  /* 简易 SVG 图标（size = 像素边长） */
  var ICONS = {
    expboard: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="6" y="10" width="36" height="26" rx="3" fill="#3a414c"/>' +
        '<rect x="6" y="30" width="36" height="8" rx="3" fill="#c79a3a"/>' +
        '<rect x="10" y="14" width="10" height="6" rx="1" fill="#5b6775"/>' +
        '<circle cx="34" cy="17" r="3" fill="#ff5d5d"/>' +
        '<g fill="#e8c66a"><circle cx="10" cy="34" r="1.6"/><circle cx="16" cy="34" r="1.6"/><circle cx="22" cy="34" r="1.6"/><circle cx="28" cy="34" r="1.6"/><circle cx="34" cy="34" r="1.6"/></g>' +
        '<rect x="20" y="4" width="8" height="7" rx="1.5" fill="#8a93a0"/></svg>';
    },
    dht: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="12" y="6" width="24" height="32" rx="4" fill="#4a5563"/>' +
        '<rect x="17" y="11" width="14" height="14" rx="2" fill="#6fb7d6"/>' +
        '<g fill="#cfd6dd"><rect x="15" y="38" width="5" height="6"/><rect x="28" y="38" width="5" height="6"/></g>' +
        '<circle cx="32" cy="32" r="2.4" fill="#ffd08a"/></svg>';
    },
    ultrasonic: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="8" y="18" width="32" height="18" rx="3" fill="#3b424c"/>' +
        '<circle cx="16" cy="15" r="7" fill="#20252c" stroke="#6b7480" stroke-width="2"/>' +
        '<circle cx="32" cy="15" r="7" fill="#20252c" stroke="#6b7480" stroke-width="2"/>' +
        '<circle cx="16" cy="15" r="2.6" fill="#9fb4c8"/><circle cx="32" cy="15" r="2.6" fill="#9fb4c8"/>' +
        '<g stroke="#7ec8e3" stroke-width="1.4" fill="none" opacity=".7"><path d="M12 30 q-4 4 0 8"/><path d="M36 30 q4 4 0 8"/></g></svg>';
    },
    servo: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="8" y="16" width="32" height="22" rx="4" fill="#9aa3ad"/>' +
        '<circle cx="24" cy="27" r="9" fill="#c3cad3"/><circle cx="24" cy="27" r="3.4" fill="#5b6775"/>' +
        '<g style="transform-box:view-box;transform-origin:24px 17px;transition:transform .2s">' +
        '<rect x="22" y="4" width="4" height="14" rx="1.6" fill="#d9dee4"/>' +
        '<circle cx="24" cy="6" r="2.6" fill="#f0f2f5"/></g></svg>';
    },
    ir: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="10" y="12" width="28" height="24" rx="3" fill="#30363e"/>' +
        '<circle cx="18" cy="24" r="5.4" fill="#161a1f" stroke="#7d8794" stroke-width="1.6"/>' +
        '<circle cx="30" cy="24" r="5.4" fill="#161a1f" stroke="#7d8794" stroke-width="1.6"/>' +
        '<rect x="13" y="36" width="5" height="6" fill="#c79a3a"/><rect x="30" y="36" width="5" height="6" fill="#c79a3a"/>' +
        '<circle cx="24" cy="17" r="1.6" fill="#e0553a"/></svg>';
    },
    heater: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="24" cy="24" r="15" fill="#d94a38"/>' +
        '<circle cx="24" cy="24" r="11" fill="#f0745f"/>' +
        '<path d="M19 24 a5 5 0 0 1 10 0 a5 5 0 0 1 -10 0 M24 19 v10" stroke="#ffe8d6" stroke-width="2.2" fill="none"/>' +
        '<rect x="22" y="39" width="4" height="5" fill="#8a93a0"/></svg>';
    },
    car: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="9" y="17" width="30" height="14" rx="3" fill="#3d7ea6"/>' +
        '<rect x="14" y="12" width="20" height="8" rx="2" fill="#5a9cbd"/>' +
        '<circle cx="15" cy="33" r="5.4" fill="#2b2f36"/><circle cx="33" cy="33" r="5.4" fill="#2b2f36"/>' +
        '<circle cx="15" cy="33" r="2.2" fill="#8a93a0"/><circle cx="33" cy="33" r="2.2" fill="#8a93a0"/>' +
        '<rect x="11" y="20" width="4" height="4" rx="1" fill="#ffe08a"/></svg>';
    },
    motor: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="12" y="14" width="20" height="22" rx="4" fill="#c2632c"/>' +
        '<circle cx="22" cy="25" r="7" fill="#e0834d"/><circle cx="22" cy="25" r="2.6" fill="#7a3d17"/>' +
        '<rect x="32" y="22" width="8" height="6" rx="2" fill="#9aa3ad"/>' +
        '<path class="motor-spin" style="transform-box:view-box;transform-origin:34px 25px" d="M40 18 l5 -3 v6 z" fill="#5b6775"/></svg>';
    },
    pump: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="10" y="18" width="24" height="18" rx="4" fill="#2f9e8e"/>' +
        '<circle cx="22" cy="27" r="6" fill="#7fd4c8"/>' +
        '<path d="M34 22 h6 M37 22 v10" stroke="#9aa3ad" stroke-width="3"/>' +
        '<path d="M16 12 c-3 4 0 6 0 6 s3 -2 0 -6z" fill="#4d9dff"/></svg>';
    },
    color: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="10" y="12" width="28" height="24" rx="3" fill="#4a4154"/>' +
        '<rect x="15" y="16" width="12" height="12" rx="2" fill="#f3f4f7"/>' +
        '<circle cx="21" cy="22" r="4" fill="#e8eef5"/>' +
        '<circle cx="33" cy="19" r="2.2" fill="#ff5d5d"/><circle cx="33" cy="25" r="2.2" fill="#3ddc84"/><circle cx="33" cy="31" r="2.2" fill="#4d9dff"/>' +
        '<rect x="13" y="36" width="5" height="6" fill="#c79a3a"/><rect x="30" y="36" width="5" height="6" fill="#c79a3a"/></svg>';
    },
    camera: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="8" y="10" width="32" height="28" rx="5" fill="#d83a30"/>' +
        '<circle cx="24" cy="24" r="9" fill="#1d2229"/><circle cx="24" cy="24" r="5.5" fill="#3a4450"/>' +
        '<circle cx="24" cy="24" r="2.6" fill="#7f93a8"/>' +
        '<circle cx="34" cy="15" r="1.8" fill="#ffd08a"/>' +
        '<rect x="21" y="38" width="6" height="4" fill="#8a93a0"/></svg>';
    },
    mic: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="13" y="10" width="22" height="22" rx="5" fill="#5b4a72"/>' +
        '<g stroke="#cbb9e0" stroke-width="1.4" opacity=".8"><line x1="18" y1="14" x2="18" y2="28"/><line x1="22" y1="13" x2="22" y2="29"/><line x1="26" y1="13" x2="26" y2="29"/><line x1="30" y1="14" x2="30" y2="28"/></g>' +
        '<path d="M16 26 q8 10 16 0" stroke="#cbb9e0" stroke-width="2" fill="none"/>' +
        '<rect x="22" y="33" width="4" height="7" fill="#8a93a0"/><rect x="18" y="39" width="12" height="3" rx="1.5" fill="#8a93a0"/></svg>';
    },
    lightExt: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="12" y="12" width="24" height="24" rx="3" fill="#7d7460"/>' +
        '<circle cx="24" cy="24" r="7" fill="#e8c66a"/>' +
        '<path d="M24 20 v8 M20 24 h8 M21 21 l6 6 M27 21 l-6 6" stroke="#8a6f1f" stroke-width="1.4"/>' +
        '<g stroke="#ffd96b" stroke-width="2"><line x1="24" y1="6" x2="24" y2="10"/><line x1="10" y1="24" x2="14" y2="24"/><line x1="34" y1="24" x2="38" y2="24"/><line x1="14" y1="14" x2="17" y2="17"/><line x1="34" y1="14" x2="31" y2="17"/></g></svg>';
    },
    /* —— 新增设备 —— */
    soil: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<path d="M14 8 L20 42 L28 42 L34 8 Z" fill="#8a6f3a"/>' +
        '<path d="M17 8 L20 30 L28 30 L31 8 Z" fill="#c9a85a"/>' +
        '<rect x="13" y="4" width="22" height="6" rx="2" fill="#5b6775"/>' +
        '<circle cx="24" cy="7" r="1.6" fill="#7fd4c8"/></svg>';
    },
    pm25: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="8" y="12" width="32" height="24" rx="4" fill="#5b6775"/>' +
        '<rect x="12" y="16" width="24" height="16" rx="2" fill="#e8eef5"/>' +
        '<g fill="#9aa3ad"><circle cx="18" cy="22" r="2.4"/><circle cx="26" cy="20" r="1.6"/>' +
        '<circle cx="30" cy="26" r="2"/><circle cx="22" cy="27" r="1.8"/>' +
        '<circle cx="17" cy="28" r="1.2"/></g>' +
        '<rect x="13" y="36" width="5" height="6" fill="#c79a3a"/><rect x="30" y="36" width="5" height="6" fill="#c79a3a"/></svg>';
    },
    baro: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="24" cy="24" r="17" fill="#4a5563"/>' +
        '<circle cx="24" cy="24" r="13" fill="#e8eef5"/>' +
        '<path d="M24 14 A10 10 0 0 1 34 24" stroke="#d94a38" stroke-width="2.4" fill="none"/>' +
        '<line x1="24" y1="24" x2="33" y2="18" stroke="#2b2f36" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="24" cy="24" r="2" fill="#2b2f36"/>' +
        '<rect x="20" y="39" width="8" height="4" rx="1.5" fill="#8a93a0"/></svg>';
    },
    button: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="8" y="10" width="32" height="28" rx="4" fill="#c2632c"/>' +
        '<rect x="12" y="14" width="24" height="20" rx="3" fill="#e0834d"/>' +
        '<circle cx="24" cy="24" r="8" fill="#ff5d5d" stroke="#b03a2f" stroke-width="1.5"/>' +
        '<circle cx="24" cy="24" r="3.4" fill="#ffb0a8"/></svg>';
    },
    fan: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="24" cy="24" r="5" fill="#9aa3ad"/>' +
        /* 第九十四轮：卡片头的小图标是静态标识，不能带 fan-spin，
           否则 sim-board 的 querySelector('.fan-spin') 会命中它，
           变成「左上角小图标转、仿真风扇不转」。 */
        '<g class="fan-static" style="transform-box:view-box;transform-origin:24px 24px">' +
        '<path d="M24 24 Q14 6 12 16 Q14 22 24 24 Z" fill="#7ec8e3"/>' +
        '<path d="M24 24 Q42 14 32 12 Q26 14 24 24 Z" fill="#5aa8cc"/>' +
        '<path d="M24 24 Q34 42 36 32 Q34 26 24 24 Z" fill="#7ec8e3"/>' +
        '<path d="M24 24 Q6 34 16 36 Q22 34 24 24 Z" fill="#5aa8cc"/></g>' +
        '<circle cx="24" cy="24" r="2.4" fill="#2b2f36"/></svg>';
    },
    robot: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        /* 天线 */
        '<path d="M24 6 v5" stroke="#8a93a0" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="24" cy="5" r="2.4" fill="#e0552c"/>' +
        /* 机身 */
        '<rect x="10" y="12" width="28" height="22" rx="6" fill="#f2f5f9" stroke="#b9c2ce" stroke-width="1.6"/>' +
        /* AI 摄像头眼 */
        '<circle cx="19" cy="21" r="4.2" fill="#1d2530"/><circle cx="19" cy="21" r="1.8" fill="#4a90d9"/>' +
        '<circle cx="29" cy="21" r="4.2" fill="#1d2530"/><circle cx="29" cy="21" r="1.8" fill="#4a90d9"/>' +
        /* 地面颜色传感器（巡线探头） */
        '<rect x="20" y="27" width="8" height="4" rx="1.6" fill="#3a4048"/>' +
        '<circle cx="24" cy="29" r="1.4" fill="#43c46f"/>' +
        /* 轮子 */
        '<circle cx="15" cy="38" r="5.4" fill="#26292e"/><circle cx="15" cy="38" r="2.2" fill="#5a6470"/>' +
        '<circle cx="33" cy="38" r="5.4" fill="#26292e"/><circle cx="33" cy="38" r="2.2" fill="#5a6470"/></svg>';
    },

    /* —— 通讯网络 —— */
    radio: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="24" cy="30" r="5" fill="#7c5cd6"/>' +
        '<path d="M24 25 V14" stroke="#b5a4ee" stroke-width="2.6" stroke-linecap="round"/>' +
        '<g fill="none" stroke="#9d8ae8" stroke-width="2.4" stroke-linecap="round">' +
        '<path d="M15 22 a12 12 0 0 1 18 0"/>' +
        '<path d="M10.5 17 a19 19 0 0 1 27 0"/>' +
        '<path d="M19.5 26 a7 7 0 0 1 9 0" opacity=".7"/></g>' +
        '<circle cx="24" cy="9" r="2.4" fill="#b5a4ee"/></svg>';
    },
    wifi: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<g fill="none" stroke="#7c5cd6" stroke-width="3" stroke-linecap="round">' +
        '<path d="M10 18 a20 20 0 0 1 28 0"/>' +
        '<path d="M15 24 a13 13 0 0 1 18 0"/>' +
        '<path d="M20 30 a6 6 0 0 1 8 0"/></g>' +
        '<circle cx="24" cy="35" r="2.8" fill="#7c5cd6"/></svg>';
    },
    ntp: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="24" cy="26" r="15" fill="none" stroke="#7c5cd6" stroke-width="2.6"/>' +
        '<path d="M24 17 v9 l7 4" stroke="#9d8ae8" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
        '<path d="M18 7 q6 -5 12 0" stroke="#b5a4ee" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
        '<path d="M33 5 l4 -2 l-1 5" fill="#9d8ae8"/></svg>';
    },
    mqtt: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<path d="M14 22 a8 8 0 0 1 15 -3 a7 7 0 0 1 8 9 a6 6 0 0 1 -7 7 H16 a7 7 0 0 1 -2 -13z" fill="#dfe6f5" stroke="#7c5cd6" stroke-width="2"/>' +
        '<text x="24" y="27" text-anchor="middle" font-size="11" font-weight="bold" fill="#7c5cd6">MQTT</text>' +
        '<g fill="none" stroke="#9d8ae8" stroke-width="2" stroke-linecap="round"><path d="M38 14 q5 2 2 7"/><path d="M42 10 q8 4 3 12"/></g>' +
        '<circle cx="10" cy="36" r="2.4" fill="#9d8ae8"/></svg>';
    },
    /* 第八十轮：掌控IOT（iot.mpython.cn）—— 红色云 + IoT 波纹 */
    iot: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<path d="M12 30 a8 8 0 0 1 2 -15 a10 10 0 0 1 19 3 a7 7 0 0 1 2 12z" ' +
        'fill="#ffe9e7" stroke="#e8281e" stroke-width="2.2"/>' +
        '<text x="24" y="27" text-anchor="middle" font-size="10" font-weight="bold" fill="#e8281e">IOT</text>' +
        '<g fill="none" stroke="#f0786f" stroke-width="2" stroke-linecap="round">' +
        '<path d="M17 35 q7 5 14 0"/><path d="M20 39 q4 3 8 0"/></g></svg>';
    },
    asr: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="19" y="7" width="10" height="20" rx="5" fill="#7c5cd6"/>' +
        '<path d="M14 24 q10 14 20 0" fill="none" stroke="#9d8ae8" stroke-width="2.4"/>' +
        '<path d="M24 31 v7 M19 38 h10" stroke="#9d8ae8" stroke-width="2.4" stroke-linecap="round"/>' +
        '<g stroke="#b5a4ee" stroke-width="2" stroke-linecap="round"><line x1="10" y1="18" x2="10" y2="28"/><line x1="6" y1="21" x2="6" y2="25"/><line x1="38" y1="18" x2="38" y2="28"/><line x1="42" y1="21" x2="42" y2="25"/></g></svg>';
    },
    weather: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="18" cy="18" r="7" fill="#ffd76b"/>' +
        '<g stroke="#f0b429" stroke-width="2" stroke-linecap="round"><line x1="18" y1="4" x2="18" y2="8"/><line x1="18" y1="28" x2="18" y2="32"/><line x1="4" y1="18" x2="8" y2="18"/><line x1="28" y1="18" x2="32" y2="18"/></g>' +
        '<path d="M20 38 a8 8 0 0 1 1 -16 a10 10 0 0 1 19 4 a7 7 0 0 1 -2 12z" fill="#e8eef5" stroke="#7c5cd6" stroke-width="2"/></svg>';
    },

    /* —— 第二十九轮：八年级新增硬件 ——
       磁场传感器（板载 MMC5603NJ，I2C 地址 0x30）
       卫星定位 ATGM336H（UART）
       二维码（板载 OLED 点阵生成）
       RFID 射频卡（I2C）
       离线语音识别模块（UART） */
    magnetic: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="24" cy="24" r="17" fill="#1e3a5f" stroke="#2f5a8f" stroke-width="2"/>' +
        '<circle cx="24" cy="24" r="12" fill="#f4f6f8"/>' +
        /* 指针：N 指向正上 */
        '<path d="M24 9 L29 26 L24 22 L19 26 Z" fill="#e0483e"/>' +
        '<path d="M24 39 L19 22 L24 26 L29 22 Z" fill="#b9c2ce"/>' +
        '<text x="24" y="7" font-size="7" font-weight="bold" fill="#1e3a5f" text-anchor="middle">N</text>' +
        '<circle cx="24" cy="24" r="2" fill="#1e3a5f"/>' +
        '<g fill="#c79a3a"><rect x="10" y="43" width="4" height="4"/><rect x="18" y="43" width="4" height="4"/>' +
        '<rect x="26" y="43" width="4" height="4"/><rect x="34" y="43" width="4" height="4"/></g></svg>';
    },
    gps: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        /* 卫星 */
        '<g transform="translate(24,10)"><rect x="-6" y="-5" width="12" height="10" rx="2" fill="#c3cad3"/>' +
        '<rect x="-7" y="-3" width="4" height="6" fill="#4d9dff"/><rect x="3" y="-3" width="4" height="6" fill="#4d9dff"/>' +
        '<path d="M-6,5 L-14,12 M6,5 L14,12" stroke="#8a93a0" stroke-width="1.6"/></g>' +
        /* 信号弧 */
        '<g fill="none" stroke="#7ec8e3" stroke-width="1.8" stroke-linecap="round" opacity=".8">' +
        '<path d="M14 20 a14 14 0 0 1 20 0"/><path d="M17 24 a10 10 0 0 1 14 0"/>' +
        '<path d="M20 28 a6 6 0 0 1 8 0"/></g>' +
        /* 定位针 */
        '<path d="M24 30 C18 30 14 34 14 39 a10 10 0 0 0 20 0 c0 -5 -4 -9 -10 -9z" fill="#2f7fb5"/>' +
        '<circle cx="24" cy="38" r="3.4" fill="#f4f6f8"/>' +
        '<g fill="#c79a3a"><rect x="9" y="44" width="4" height="4"/><rect x="17" y="44" width="4" height="4"/>' +
        '<rect x="27" y="44" width="4" height="4"/><rect x="35" y="44" width="4" height="4"/></g></svg>';
    },
    qrcode: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="4" y="4" width="40" height="40" rx="3" fill="#f4f6f8" stroke="#b9c2ce" stroke-width="1.4"/>' +
        /* 三个定位角 */
        '<g fill="#1d2530">' +
        '<path d="M8 8 h11v11h-3v-8h-8z"/><path d="M29 8 h11v11h-3v-8h-8z"/><path d="M8 29 h3v8h8v3h-11z"/>' +
        '<rect x="14" y="14" width="5" height="5"/><rect x="31" y="14" width="5" height="5"/>' +
        '<rect x="14" y="31" width="5" height="5"/></g>' +
        /* 数据点*/
        '<g fill="#1d2530">' +
        '<rect x="23" y="9" width="3" height="3"/><rect x="23" y="15" width="3" height="3"/>' +
        '<rect x="9" y="23" width="3" height="3"/><rect x="15" y="23" width="3" height="3"/>' +
        '<rect x="23" y="23" width="3" height="3"/><rect x="29" y="23" width="3" height="3"/>' +
        '<rect x="35" y="23" width="3" height="3"/><rect x="23" y="29" width="3" height="3"/>' +
        '<rect x="29" y="29" width="3" height="3"/><rect x="35" y="29" width="3" height="3"/>' +
        '<rect x="23" y="35" width="3" height="3"/><rect x="29" y="35" width="3" height="3"/>' +
        '<rect x="35" y="35" width="3" height="3"/></g></svg>';
    },
    rfid: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="6" y="14" width="24" height="20" rx="3" fill="#2b3038"/>' +
        '<circle cx="18" cy="24" r="6.5" fill="#0f1418" stroke="#5a636e" stroke-width="1.4"/>' +
        '<circle cx="18" cy="24" r="2.6" fill="#4a90d9"/>' +
        '<rect x="9" y="18" width="4" height="3" rx="1" fill="#3ddc84"/>' +
        '<g stroke="#7ec8e3" stroke-width="1.6" fill="none" opacity=".75">' +
        '<path d="M32 20 a6 6 0 0 1 0 8"/><path d="M36 16 a12 12 0 0 1 0 16"/><path d="M40 12 a18 18 0 0 1 0 24"/></g>' +
        /* 卡片 */
        '<rect x="33" y="28" width="11" height="7" rx="1.5" fill="#e8c66a" stroke="#a8842f" stroke-width="1"/>' +
        '<g fill="#c79a3a"><rect x="9" y="38" width="4" height="5"/><rect x="16" y="38" width="4" height="5"/>' +
        '<rect x="23" y="38" width="4" height="5"/></g></svg>';
    },
    speech2: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<rect x="8" y="10" width="32" height="28" rx="4" fill="#3d2f5c"/>' +
        '<rect x="12" y="14" width="24" height="10" rx="2" fill="#1a1d21"/>' +
        '<text x="24" y="22" font-size="7" fill="#7fd4c8" text-anchor="middle" font-family="monospace">ASR</text>' +
        /* 麦克风 */
        '<rect x="20" y="27" width="8" height="7" rx="4" fill="#cbb9e0"/>' +
        '<path d="M16 32 q8 9 16 0" fill="none" stroke="#cbb9e0" stroke-width="1.8" stroke-linecap="round"/>' +
        '<g fill="#c79a3a"><rect x="12" y="38" width="4" height="5"/><rect x="19" y="38" width="4" height="5"/>' +
        '<rect x="26" y="38" width="4" height="5"/><rect x="33" y="38" width="4" height="5"/></g></svg>';
    },
    /* 第六十轮：画笔（非硬件）—— 一支斜放的画笔 + 一道彩色笔迹 */
    pen: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<path d="M8 40 q10 -4 18 -12" fill="none" stroke="#0fbd8c" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M30 12 l6 -6 6 6 -6 6 z" fill="#e8c66a" stroke="#a8842f" stroke-width="1.2"/>' +
        '<path d="M30 18 l-9 15 3 3 15 -9 z" fill="#0f9d8e" stroke="#0b7a6e" stroke-width="1.2"/>' +
        '<path d="M21 33 l-3 8 8 -3 z" fill="#2b3138"/></svg>';
    },
    /* 第六十轮：蓝牙（无线）—— 蓝牙符号 + 电波弧 */
    ble: function (s) {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
        '<circle cx="24" cy="24" r="15" fill="#2a2350"/>' +
        '<path d="M24 10 L32 17 L24 24 L32 31 L24 38 L24 10 Z" fill="none" stroke="#9d8cff" ' +
        'stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M18 17 L24 24 L18 31" fill="none" stroke="#9d8cff" stroke-width="2.2" ' +
        'stroke-linecap="round" stroke-linejoin="round"/>' +
        '<g stroke="#c9bfff" stroke-width="1.5" fill="none" opacity=".8">' +
        '<path d="M36 15 a12 12 0 0 1 0 18"/><path d="M40 11 a18 18 0 0 1 0 26"/></g></svg>';
    }
  };

  /* 设备分类（用于拓展库筛选） */
  var CATS = {
    main: '主控', sensor: '传感器', actuator: '执行器', network: '通讯网络', other: '其他'
  };

  /* ============================================================
 * 新增硬件（依据 DFRobot 官方资料补充）
 * 巡线传感器 SEN0241 / 数字功率计 SEN0291 / AS7341 SEN0364
 * 红外发射 DFR0095 / 红外接收 DFR0094 / 继电器 DFR0017
 * 风扇 DFR0332 / 光线 DFR0026 / 温湿度 DFR0067 / 超声波 SEN0001
 * ============================================================ */
  ICONS.tracker = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="4" y="12" width="40" height="24" rx="3" fill="#1f242a" stroke="#3a414c"/>' +
      '<rect x="9" y="16" width="8" height="16" rx="1.5" fill="#0a0d10"/>' +
      '<rect x="20" y="16" width="8" height="16" rx="1.5" fill="#0a0d10"/>' +
      '<circle cx="35" cy="20" r="3" fill="#ff5d5d"/>' +
      '<circle cx="35" cy="28" r="3" fill="#4ade80"/>' +
      '<g fill="#c79a3a"><rect x="6" y="36" width="4" height="5"/><rect x="13" y="36" width="4" height="5"/>' +
      '<rect x="20" y="36" width="4" height="5"/><rect x="27" y="36" width="4" height="5"/></g></svg>';
  };
  ICONS.powerMeter = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="6" y="10" width="36" height="28" rx="3" fill="#1b3a52"/>' +
      '<rect x="11" y="15" width="26" height="12" rx="1.5" fill="#0b3d1f"/>' +
      '<text x="24" y="24" font-size="7" fill="#8cff9e" text-anchor="middle" font-family="monospace">2.4V</text>' +
      '<rect x="11" y="30" width="26" height="4" rx="2" fill="#0a2e18"/>' +
      '<rect x="11" y="30" width="16" height="4" rx="2" fill="#3fe07a"/>' +
      '<g fill="#c79a3a"><rect x="10" y="38" width="4" height="5"/><rect x="17" y="38" width="4" height="5"/>' +
      '<rect x="24" y="38" width="4" height="5"/><rect x="31" y="38" width="4" height="5"/></g></svg>';
  };
  ICONS.gravity = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="7" y="11" width="34" height="26" rx="3" fill="#3d2f5c"/>' +
      '<circle cx="24" cy="23" r="8" fill="#0f1418" stroke="#7c5cd6" stroke-width="1.6"/>' +
      '<circle cx="24" cy="23" r="3" fill="#c86ad0"/>' +
      '<g fill="#c79a3a"><rect x="11" y="37" width="4" height="5"/><rect x="18" y="37" width="4" height="5"/>' +
      '<rect x="25" y="37" width="4" height="5"/><rect x="32" y="37" width="4" height="5"/></g></svg>';
  };
  ICONS.irTx = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="10" y="14" width="28" height="20" rx="3" fill="#1f242a"/>' +
      '<circle cx="17" cy="24" r="5" fill="#3a1a1a" stroke="#ff3b30" stroke-width="1.4"/>' +
      '<circle cx="17" cy="24" r="2" fill="#ff3b30"/>' +
      '<g stroke="#ff3b30" stroke-width="1.4" fill="none" opacity=".7">' +
      '<path d="M23 20 q6 4 0 8"/><path d="M28 17 q9 7 0 14"/></g>' +
      '<g fill="#c79a3a"><rect x="13" y="34" width="4" height="5"/><rect x="20" y="34" width="4" height="5"/>' +
      '<rect x="27" y="34" width="4" height="5"/></g></svg>';
  };
  ICONS.irRx = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="12" y="14" width="24" height="20" rx="3" fill="#2b3038"/>' +
      '<circle cx="24" cy="24" r="7" fill="#14181d" stroke="#5a636e" stroke-width="1.4"/>' +
      '<circle cx="24" cy="24" r="3" fill="#2f3a44"/>' +
      '<g fill="#c79a3a"><rect x="15" y="34" width="4" height="5"/><rect x="22" y="34" width="4" height="5"/>' +
      '<rect x="29" y="34" width="4" height="5"/></g></svg>';
  };
  ICONS.ledModule = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="10" y="12" width="28" height="24" rx="3" fill="#2b3038"/>' +
      '<circle cx="24" cy="22" r="7" fill="#ffd24a"/>' +
      '<circle cx="24" cy="22" r="10" fill="none" stroke="#ffd24a" stroke-width="1" opacity=".5"/>' +
      '<g fill="#c79a3a"><rect x="13" y="36" width="4" height="5"/><rect x="20" y="36" width="4" height="5"/>' +
      '<rect x="27" y="36" width="4" height="5"/></g></svg>';
  };
  ICONS.rgbStrip = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="4" y="16" width="40" height="16" rx="3" fill="#1a1d21"/>' +
      '<g>' +
      '<rect x="8" y="20" width="5" height="8" rx="1.5" fill="#ff4d4d"/>' +
      '<rect x="15" y="20" width="5" height="8" rx="1.5" fill="#4ade80"/>' +
      '<rect x="22" y="20" width="5" height="8" rx="1.5" fill="#4d9dff"/>' +
      '<rect x="29" y="20" width="5" height="8" rx="1.5" fill="#f0b429"/>' +
      '<rect x="36" y="20" width="5" height="8" rx="1.5" fill="#c86ad0"/>' +
      '</g></svg>';
  };
  /* 第三十六轮：人体红外（PIR）与 MP3 模块图标 */
  ICONS.pir = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="12" y="8" width="24" height="30" rx="3" fill="#2b3038"/>' +
      '<circle cx="24" cy="20" r="7" fill="#3a4150"/>' +
      '<circle cx="24" cy="20" r="4" fill="#11151b"/>' +
      '<g fill="none" stroke="#ff8a5c" stroke-width="1.6" stroke-linecap="round">' +
      '<path d="M13 30a11 11 0 0 1 22 0" opacity=".85"/>' +
      '<path d="M9 33a15 15 0 0 1 30 0" opacity=".5"/>' +
      '</g>' +
      '<g fill="#c79a3a"><rect x="16" y="38" width="4" height="4"/>' +
      '<rect x="22" y="38" width="4" height="4"/><rect x="28" y="38" width="4" height="4"/></g></svg>';
  };
  ICONS.mp3 = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="6" y="14" width="36" height="24" rx="3" fill="#1f3a5c"/>' +
      '<circle cx="16" cy="26" r="7" fill="#0a0d10"/>' +
      '<circle cx="16" cy="26" r="3" fill="#5a6672"/>' +
      '<g fill="#3f88e8"><rect x="26" y="19" width="12" height="3" rx="1.5"/>' +
      '<rect x="26" y="25" width="12" height="3" rx="1.5"/>' +
      '<rect x="26" y="31" width="8" height="3" rx="1.5"/></g>' +
      '<circle cx="38" cy="17" r="2" fill="#4ade80"/></svg>';
  };
  ICONS.relay = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="6" y="10" width="36" height="28" rx="3" fill="#1f3a5c"/>' +
      '<rect x="12" y="14" width="14" height="14" rx="2" fill="#1a1d21"/>' +
      '<circle cx="19" cy="21" r="4" fill="#0a0d10"/>' +
      '<circle cx="35" cy="17" r="2.4" fill="#ff5d5d"/>' +
      '<g fill="#3fae5a"><rect x="31" y="23" width="8" height="4" rx="1"/>' +
      '<rect x="31" y="29" width="8" height="4" rx="1"/></g>' +
      '<g fill="#c79a3a"><rect x="10" y="38" width="4" height="5"/><rect x="17" y="38" width="4" height="5"/>' +
      '<rect x="24" y="38" width="4" height="5"/><rect x="31" y="38" width="4" height="5"/></g></svg>';
  };
  ICONS.angle = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<circle cx="24" cy="24" r="16" fill="#2f3740" stroke="#5a646e" stroke-width="1.6"/>' +
      '<circle cx="24" cy="24" r="11" fill="#1c2127"/>' +
      '<path d="M24 24 L24 12" stroke="#e0552c" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="24" cy="24" r="2.6" fill="#c9d1d9"/>' +
      '<g fill="#c79a3a"><rect x="16" y="40" width="4" height="5"/><rect x="23" y="40" width="4" height="5"/>' +
      '<rect x="30" y="40" width="4" height="5"/></g></svg>';
  };
  ICONS.remote = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      '<rect x="8" y="8" width="32" height="32" rx="5" fill="#2b3038"/>' +
      '<g fill="#3a414c">' +
      '<rect x="12" y="12" width="8" height="8" rx="2"/><rect x="28" y="12" width="8" height="8" rx="2"/>' +
      '<rect x="12" y="24" width="8" height="8" rx="2"/><rect x="28" y="24" width="8" height="8" rx="2"/>' +
      '</g><circle cx="24" cy="8" r="2" fill="#ff5d5d"/></svg>';
  };

  /* 机器人模型（第十四轮）：舞台「机器人送餐 / 巡线机器人」情景的控制对象 */
  ICONS.robot = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      /* 托盘 + 餐盒 */
      '<rect x="12" y="4" width="24" height="4" rx="2" fill="#8a93a0"/>' +
      '<rect x="18" y="0" width="12" height="6" rx="2" fill="#f0b64a"/>' +
      /* 机身 */
      '<rect x="9" y="9" width="30" height="24" rx="6" fill="#f2f5f9" stroke="#b9c2ce" stroke-width="1.4"/>' +
      /* 摄像头眼 */
      '<rect x="27" y="13" width="10" height="8" rx="2.5" fill="#1d2530"/>' +
      '<circle cx="32" cy="17" r="2.6" fill="#4a90d9"/><circle cx="32" cy="17" r="1" fill="#bfe0ff"/>' +
      /* 地面颜色传感器 */
      '<rect x="13" y="14" width="10" height="7" rx="1.6" fill="#14181e"/>' +
      '<rect x="14" y="15" width="8" height="5" rx="1.2" fill="#26292e"/>' +
      /* 轮子 */
      '<circle cx="16" cy="35" r="6" fill="#26292e"/><circle cx="16" cy="35" r="2.4" fill="#5a6470"/>' +
      '<circle cx="32" cy="35" r="6" fill="#26292e"/><circle cx="32" cy="35" r="2.4" fill="#5a6470"/>' +
      '<g fill="#c79a3a"><rect x="19" y="39" width="4" height="5"/><rect x="26" y="39" width="4" height="5"/></g></svg>';
  };

  /* 巡线小车（第十四轮）：电机 + 循迹器探针 + 超声波 */
  ICONS.traceCar = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      /* 车体 */
      '<rect x="5" y="18" width="38" height="14" rx="4" fill="#2f7fb5" stroke="#20608c" stroke-width="1.4"/>' +
      '<rect x="12" y="13" width="18" height="7" rx="2.5" fill="#63b0dd"/>' +
      /* 超声波 */
      '<circle cx="40" cy="22" r="5" fill="#0d1014" stroke="#6b7480" stroke-width="1.6"/>' +
      '<circle cx="40" cy="22" r="2" fill="#1a1f25"/>' +
      /* 循迹器探针条（5 路） */
      '<rect x="6" y="32" width="26" height="7" rx="2" fill="#1f242a"/>' +
      '<g fill="#4ade80">' +
      '<rect x="8" y="34" width="3.6" height="3" rx="1"/><rect x="13" y="34" width="3.6" height="3" rx="1"/>' +
      '<rect x="18" y="34" width="3.6" height="3" rx="1"/><rect x="23" y="34" width="3.6" height="3" rx="1"/>' +
      '<rect x="28" y="34" width="3.6" height="3" rx="1"/></g>' +
      /* 轮子 */
      '<circle cx="13" cy="32" r="5.6" fill="#22262c"/><circle cx="13" cy="32" r="2.2" fill="#8a93a0"/>' +
      '<circle cx="35" cy="32" r="5.6" fill="#22262c"/><circle cx="35" cy="32" r="2.2" fill="#8a93a0"/>' +
      /* 电机 */
      '<circle cx="22" cy="20" r="4" fill="#cf7a16"/><circle cx="22" cy="20" r="1.6" fill="#7a3d17"/></svg>';
  };

  /* 第六十二轮：雨滴传感器（LM393 比较器 + 雨滴感应板）
     AO 模拟输出接掌控板 P0（ADC），雨水越大读数越大；
     DO 是数字输出（有雨低电平）。参考资料：参考资料/雨滴传感器.docx */
  ICONS.rain = function (s) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' +
      /* 雨滴感应板（斜放的印刷电路板） */
      '<rect x="5" y="7" width="28" height="27" rx="2" fill="#2c6f9e" stroke="#1b4a6d" stroke-width="1.2"/>' +
      '<g stroke="#d9c06a" stroke-width="1.6" fill="none">' +
      '<path d="M8 12 H30 M8 17 H30 M8 22 H30 M8 27 H30 M8 32 H30"/>' +
      '<path d="M10 10 V33 M16 10 V33 M22 10 V33 M28 10 V33"/></g>' +
      /* 落在板上的雨滴 */
      '<g fill="#5ec8f2"><path d="M12 3 q3 5 0 6 q-3 -1 0 -6"/>' +
      '<path d="M24 2 q3 5 0 6 q-3 -1 0 -6"/>' +
      '<path d="M18 5 q2 3 0 4 q-2 -1 0 -4"/></g>' +
      /* 控制板 LM393 */
      '<rect x="33" y="19" width="12" height="14" rx="2" fill="#20402a" stroke="#122718"/>' +
      '<rect x="35" y="22" width="5" height="5" rx="1" fill="#101820"/>' +
      '<circle cx="42" cy="24" r="1.6" fill="#66dd88"/>' +
      /* 引脚 */
      '<g fill="#c79a3a"><rect x="35" y="34" width="3" height="5"/>' +
      '<rect x="39" y="34" width="3" height="5"/><rect x="43" y="34" width="2" height="5"/></g>' +
      '</svg>';
  };

  /* ============================================================
   * 第六十八轮：水质传感器（TDS）与溶解氧传感器（DO）
   *   参考资料：
   *     · HS-S79-PL TDS 水质传感器（hellostem / lc.hellostem）
   *     · DFRobot SEN0244 模拟 TDS 传感器：0~2.3V、0~1000ppm、PH2.0-3P
   *     · DFRobot SEN0237 溶解氧传感器：0~3.0V、0~20mg/L、PH2.0-3P
   *   两者都是 **模拟量**，接掌控板 ADC 引脚（TDS→P0，DO→P1），
   *   用「读取模拟引脚」积木或专用值积木读数。
   * ============================================================ */
  ICONS.tds = function (sz) {
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48">' +
      /* 信号转接板 */
      '<rect x="4" y="14" width="24" height="22" rx="3" fill="#1f6f8b" stroke="#124b60" stroke-width="1.2"/>' +
      '<text x="16" y="27" font-size="6" fill="#bfeaf5" text-anchor="middle" font-family="monospace">TDS</text>' +
      '<circle cx="23" cy="32" r="2" fill="#76e0a0"/>' +
      /* PH2.0 端子与引脚 */
      '<rect x="8" y="36" width="12" height="6" rx="1" fill="#e8e2cf"/>' +
      '<g fill="#c79a3a"><rect x="10" y="40" width="2" height="4"/>' +
      '<rect x="14" y="40" width="2" height="4"/><rect x="18" y="40" width="2" height="4"/></g>' +
      /* 探头（防水笔状） */
      '<rect x="31" y="6" width="9" height="30" rx="3" fill="#2b3038" stroke="#15181d"/>' +
      '<rect x="32" y="8" width="7" height="5" rx="1" fill="#4b515c"/>' +
      '<g fill="#8fd6ee"><circle cx="35.5" cy="30" r="1.4"/>' +
      '<circle cx="35.5" cy="34" r="1.4"/></g>' +
      /* 水滴 */
      '<path d="M42 14 q4 6 0 8 q-4 -2 0 -8" fill="#5ec8f2"/>' +
      '</svg>';
  };
  ICONS.oxygen = function (sz) {
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48">' +
      /* 信号转接板 */
      '<rect x="4" y="14" width="22" height="22" rx="3" fill="#216b52" stroke="#124835" stroke-width="1.2"/>' +
      '<text x="15" y="27" font-size="6" fill="#c8f2dd" text-anchor="middle" font-family="monospace">DO</text>' +
      '<circle cx="21" cy="32" r="2" fill="#76e0a0"/>' +
      '<g fill="#c79a3a"><rect x="8" y="36" width="3" height="5"/>' +
      '<rect x="13" y="36" width="3" height="5"/><rect x="18" y="36" width="3" height="5"/></g>' +
      /* BNC 电极 */
      '<rect x="30" y="8" width="10" height="31" rx="4" fill="#cfd6dc" stroke="#8e9aa4"/>' +
      '<rect x="31" y="11" width="8" height="6" rx="1" fill="#9aa7b1"/>' +
      '<rect x="32" y="34" width="6" height="9" rx="1" fill="#31424e"/>' +
      /* 氧气气泡 */
      '<g fill="none" stroke="#4fb6e8" stroke-width="1.5"><circle cx="43" cy="16" r="2.4"/>' +
      '<circle cx="42" cy="25" r="1.7"/><circle cx="44" cy="32" r="1.2"/></g>' +
      '</svg>';
  };

  /* ============================================================
   * 第七十轮：水位传感器（Bluebit Water Level）/ 旋钮电位器 / 有源蜂鸣器
   *   参考图与参考程序见 参考资料/参考/
   *   · 水位：黑色 PCB + 黄色「Water Level」丝印 + 平行感应走线
   *   · 旋钮：灰色面板 + 黑色旋钮 + 红色底座
   *   · 蜂鸣器：灰色面板 + 黑色圆形蜂鸣器 + 红色底座
   * ============================================================ */
  ICONS.water = function (sz) {
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48">' +
      '<rect x="4" y="8" width="40" height="32" rx="5" fill="#20252c" stroke="#0d1116" stroke-width="1.4"/>' +
      '<path d="M4 13 h40 v6 h-40 z" fill="#f4c22b"/>' +
      '<text x="24" y="17.6" font-size="5.4" fill="#20252c" text-anchor="middle" ' +
      'font-family="monospace" font-weight="bold">Water Level</text>' +
      '<g stroke="#f4c22b" stroke-width="1.4" fill="none">' +
      '<path d="M13 25 h22 M13 29 h22 M13 33 h22"/>' +
      '<path d="M17 23 v12 M24 23 v12 M31 23 v12"/></g>' +
      '<rect x="36" y="23" width="5" height="10" rx="1" fill="#d7dde3"/>' +
      '<circle cx="9" cy="12" r="1.2" fill="#8d99a5"/>' +
      '<g fill="#d9a441"><rect x="9" y="40" width="3" height="4"/>' +
      '<rect x="15" y="40" width="3" height="4"/></g>' +
      '</svg>';
  };
  ICONS.knob = function (sz) {
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48">' +
      '<rect x="5" y="12" width="38" height="26" rx="3" fill="#c3322c" stroke="#8f211d"/>' +
      '<rect x="5" y="8" width="38" height="26" rx="3" fill="#777d84" stroke="#4d535a" stroke-width="1.2"/>' +
      '<circle cx="13" cy="16" r="2.6" fill="#9f2b26"/><circle cx="35" cy="16" r="2.6" fill="#9f2b26"/>' +
      '<circle cx="24" cy="21" r="9" fill="#2b3036" stroke="#15181d" stroke-width="1.2"/>' +
      '<rect x="22.4" y="12.5" width="3.2" height="9" rx="1.2" fill="#41474e"/>' +
      '<circle cx="24" cy="21" r="3" fill="#4b525a"/>' +
      '<path d="M17 28 h14" stroke="#c9ced4" stroke-width="1.4" stroke-linecap="round"/>' +
      '<g fill="#d9a441"><rect x="12" y="34" width="3" height="5"/>' +
      '<rect x="18" y="34" width="3" height="5"/></g>' +
      '</svg>';
  };
  ICONS.activeBuzzer = function (sz) {
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48">' +
      '<rect x="5" y="12" width="38" height="26" rx="3" fill="#c3322c" stroke="#8f211d"/>' +
      '<rect x="5" y="8" width="38" height="26" rx="3" fill="#777d84" stroke="#4d535a" stroke-width="1.2"/>' +
      '<circle cx="13" cy="16" r="2.6" fill="#9f2b26"/><circle cx="35" cy="16" r="2.6" fill="#9f2b26"/>' +
      '<circle cx="24" cy="21" r="9" fill="#23272c" stroke="#111418" stroke-width="1.2"/>' +
      '<circle cx="24" cy="21" r="6" fill="#31373e"/>' +
      '<circle cx="24" cy="21" r="2.2" fill="#121619"/>' +
      '<g fill="#4c535b"><circle cx="24" cy="16" r=".9"/><circle cx="29" cy="21" r=".9"/>' +
      '<circle cx="24" cy="26" r=".9"/><circle cx="19" cy="21" r=".9"/></g>' +
      '<g fill="#d9a441"><rect x="12" y="34" width="3" height="5"/>' +
      '<rect x="18" y="34" width="3" height="5"/></g>' +
      '</svg>';
  };

  /* 第七十二轮：机器学习(ML5) —— 紫色方框 + 五类能力小圆点 */
  ICONS.ml5 = function (sz) {
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48">' +
      '<rect x="3" y="7" width="42" height="34" rx="6" fill="#5b2c83" stroke="#3d1d5c" stroke-width="1.4"/>' +
      '<text x="24" y="24" font-size="11" fill="#f3e6ff" text-anchor="middle" ' +
      'font-family="monospace" font-weight="bold">ML5</text>' +
      '<g><circle cx="12" cy="34" r="3" fill="#e040fb"/><circle cx="21" cy="34" r="3" fill="#ba68c8"/>' +
      '<circle cx="30" cy="34" r="3" fill="#9575cd"/><circle cx="39" cy="34" r="3" fill="#7986cb"/></g>' +
      '<path d="M8 12 h32" stroke="#b388d8" stroke-width="1.2" opacity=".7"/>' +
      '</svg>';
  };

  /* 第九十四轮：心率血氧模块（MAX30102，I2C）
     图标按产品图重画：黑色圆角外壳 + 红色底边 + 灰色椭圆感应区。
     拓展库大卡片用真实产品图（DEVICE_LIST 里的 photo 字段）。 */
  ICONS.heartRate = function (sz) {
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48">' +
      '<rect x="4" y="12" width="40" height="25" rx="4" fill="#2b2f36"/>' +
      '<rect x="4" y="31" width="40" height="6" rx="3" fill="#e8402f"/>' +
      '<ellipse cx="28" cy="24" rx="10" ry="7" fill="#4a5058"/>' +
      '<ellipse cx="28" cy="24" rx="6.5" ry="4.5" fill="#393e45"/>' +
      '<circle cx="11" cy="18" r="2.1" fill="#f05a4a"/>' +
      '<circle cx="11" cy="30" r="2.1" fill="#f05a4a"/>' +
      '<g stroke="#c9d1d9" stroke-width="1"><line x1="38" y1="19" x2="38" y2="28"/>' +
      '<line x1="40" y1="19" x2="40" y2="28"/></g>' +
      '</svg>';
  };

  /* 第九十六轮：心率血氧模块「大矢量图」（拓展库卡片专用）
     产品图只有 337×183，放大到卡片里偏糊；这里按结构重新绘制一张
     细节完整的 SVG：感应窗里的红光 / 红外 LED、心率波形、SpO₂ 标记、
     I2C 四根引脚（VCC / GND / SDA / SCL）都画出来，任意缩放都清晰。 */
  ZKB.deviceArt = function (id, w, h) {
    if (ZKB.baseOf(id) !== 'heartRate') return '';
    return '<svg class="ext-art" width="' + (w || 112) + '" height="' + (h || 64) +
      '" viewBox="0 0 160 96" preserveAspectRatio="xMidYMid meet" role="img" ' +
      'aria-label="心率血氧模块 MAX30102 矢量图">' +
      '<defs>' +
      '<linearGradient id="zkhr-case" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#3a4049"/><stop offset="1" stop-color="#22262c"/></linearGradient>' +
      '<linearGradient id="zkhr-edge" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#ff5b4d"/><stop offset="1" stop-color="#c9251a"/></linearGradient>' +
      '<radialGradient id="zkhr-glow"><stop offset="0" stop-color="#ff8a80" stop-opacity=".95"/>' +
      '<stop offset="1" stop-color="#ff5252" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      /* 浅蓝底 + 细网格，和原来产品图的背景一致 */
      '<rect x="0" y="0" width="160" height="96" rx="10" fill="#eaf3ff"/>' +
      '<g stroke="#d5e5f7" stroke-width=".6" opacity=".8">' +
      '<path d="M0 24h160M0 48h160M0 72h160M20 0v96M40 0v96M60 0v96M80 0v96' +
      'M100 0v96M120 0v96M140 0v96"/></g>' +
      '<ellipse cx="80" cy="78" rx="55" ry="5" fill="#b9cde2" opacity=".55"/>' +
      /* 红色底边 + 黑色外壳 */
      '<rect x="20" y="28" width="120" height="47" rx="8" fill="url(#zkhr-edge)"/>' +
      '<rect x="20" y="18" width="120" height="47" rx="8" fill="url(#zkhr-case)" ' +
      'stroke="#15181d" stroke-width="1.2"/>' +
      '<path d="M27 20h106" stroke="#5c646e" stroke-width="1" opacity=".55"/>' +
      /* 左侧两颗红色固定孔 */
      '<circle cx="31" cy="27" r="5.5" fill="url(#zkhr-glow)"/>' +
      '<circle cx="31" cy="55" r="5.5" fill="url(#zkhr-glow)"/>' +
      '<circle cx="31" cy="27" r="3" fill="#7a1e18" stroke="#ff6a58" stroke-width=".9"/>' +
      '<circle cx="31" cy="55" r="3" fill="#7a1e18" stroke="#ff6a58" stroke-width=".9"/>' +
      /* 内凹感应窗 */
      '<rect x="44" y="24" width="86" height="35" rx="3" fill="#12151a" stroke="#59626d" stroke-width="1"/>' +
      '<ellipse cx="84" cy="41.5" rx="25" ry="13.5" fill="#4a5058" stroke="#737d88" stroke-width="1"/>' +
      '<ellipse cx="84" cy="41.5" rx="18" ry="9" fill="#343a42"/>' +
      /* 红光 + 红外 LED 发光点 */
      '<circle cx="75" cy="41.5" r="8" fill="url(#zkhr-glow)"/>' +
      '<circle cx="93" cy="41.5" r="8" fill="url(#zkhr-glow)" opacity=".65"/>' +
      '<circle cx="75" cy="41.5" r="2.6" fill="#ff5252"/>' +
      '<circle cx="93" cy="41.5" r="2.6" fill="#b64a52"/>' +
      /* 心率波形：学生一眼看出这块板测什么 */
      '<path d="M52 42h9l4-8 6 16 5-8h13l3-6 4 12 3-6h16" fill="none" ' +
      'stroke="#ff6b6b" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' +
      /* 右侧丝印 */
      '<text x="126" y="33" font-size="8" font-weight="bold" fill="#e8edf3" ' +
      'font-family="Arial, sans-serif" text-anchor="middle">SpO₂</text>' +
      '<text x="126" y="53" font-size="7" fill="#aeb8c4" ' +
      'font-family="Arial, sans-serif" text-anchor="middle">BPM</text>' +
      /* 下沿红色板露出的一线 + 型号丝印 */
      '<path d="M23 65h114" stroke="#ff8878" stroke-width="1.4" opacity=".85"/>' +
      '<text x="80" y="61" font-size="6.5" fill="#c9d1d9" ' +
      'font-family="Arial, sans-serif" text-anchor="middle">MAX30102 · I²C</text>' +
      /* I2C 4Pin 金手指与标注 */
      '<g fill="#c9a23c" stroke="#9e7c22" stroke-width=".5">' +
      '<rect x="36" y="72" width="9" height="14" rx="1.5"/>' +
      '<rect x="62" y="72" width="9" height="14" rx="1.5"/>' +
      '<rect x="90" y="72" width="9" height="14" rx="1.5"/>' +
      '<rect x="116" y="72" width="9" height="14" rx="1.5"/></g>' +
      '<g font-size="6" fill="#5b6b7c" font-family="Arial, sans-serif" text-anchor="middle">' +
      '<text x="40.5" y="92">VCC</text><text x="66.5" y="92">GND</text>' +
      '<text x="94.5" y="92">SDA</text><text x="120.5" y="92">SCL</text></g>' +
      '</svg>';
  };

  /* ---------------- 设备清单 ---------------- */
  ZKB.DEVICE_LIST = [
    { id: 'dht', name: '温湿度传感器', desc: 'DHT11 数字温湿度', pins: ['P1'], cat: 'sensor' },
    { id: 'ultrasonic', name: '超声波传感器', desc: 'HCSR04 测距', pins: ['Trig P14', 'Echo P13'], cat: 'sensor' },
    { id: 'servo', name: '舵机', desc: 'SG90 0~180°', pins: ['P0'], cat: 'actuator' },
    { id: 'ir', name: '红外传感器', desc: '障碍物检测', pins: ['P21'], cat: 'sensor' },
    { id: 'heater', name: '加热元件', desc: 'PWM 调功率', pins: ['P9'], cat: 'actuator' },
    { id: 'car', name: '小车模型', desc: '四驱/两驱小车', pins: ['P8', 'P16', 'P19', 'P20'], cat: 'actuator' },
    { id: 'motor', name: '直流电机', desc: '正反转 / 调速', pins: ['P6', 'P7'], cat: 'actuator' },
    { id: 'pump', name: '水泵', desc: '开关 / 调速', pins: ['P11'], cat: 'actuator' },
    { id: 'color', name: '颜色传感器', desc: 'TCS34725（I2C）', pins: ['I2C_3V3_A/B', 'I2C_5V'], cat: 'sensor' },
    { id: 'camera', name: 'AI 摄像头', desc: 'AI 视觉识别（UART）', pins: ['P13', 'P14'], cat: 'sensor' },
    { id: 'mic', name: '麦克风', desc: '模拟量声音采集', pins: ['P3'], cat: 'sensor' },
    { id: 'lightExt', name: '光线传感器', desc: '模拟量光照强度', pins: ['P2'], cat: 'sensor' },
    /* 第六十二轮：雨滴传感器（AO 接 P0，参考教材示例「读取模拟引脚 P0 ≥ 200」） */
    { id: 'rain', name: '雨滴传感器', desc: 'LM393 雨滴感应板，AO 模拟量接 P0', pins: ['P0'], cat: 'sensor' },
    /* 第六十八轮：水质监测两件套（模拟量，接 ADC 引脚） */
    { id: 'tds', name: 'TDS 水质传感器', desc: 'HS-S79-PL / SEN0244，0~1000ppm，AO 接 P0', pins: ['P0'], cat: 'sensor' },
    { id: 'oxygen', name: '溶解氧传感器', desc: 'SEN0237，0~20mg/L，AO 接 P1', pins: ['P1'], cat: 'sensor' },
    /* 第七十轮：参考程序里的三个 Bluebit / 乐动模块 */
    { id: 'water', name: '水位传感器', desc: 'Bluebit Water Level，AO 模拟量接 P0', pins: ['P0'], cat: 'sensor' },
    { id: 'knob', name: '旋钮电位器', desc: 'Bluebit 旋钮，AO 模拟量接 P0', pins: ['P0'], cat: 'sensor' },
    { id: 'activeBuzzer', name: '有源蜂鸣器', desc: '乐动有源蜂鸣器，高低电平控制，接 P0', pins: ['P0'], cat: 'actuator' },
    /* 第七十二轮：机器学习(ML5) —— 其他类别，纯视觉能力免接线 */
    { id: 'ml5', name: '机器学习(ML5)', desc: 'KNN分类 / 人脸追踪 / 人脸识别 / 姿态追踪 / 物体识别', pins: [], cat: 'other' },
    /* —— 以下为依据 DFRobot 资料新增的硬件 —— */
    { id: 'tracker', name: '巡线传感器', desc: 'SEN0241 巡线&光感（5 路）', pins: ['P13', 'P14'], cat: 'sensor' },
    { id: 'gravity', name: 'AS7341 颜色', desc: 'SEN0364 可见光颜色（I2C）', pins: ['I2C 5V'], cat: 'sensor' },
    { id: 'powerMeter', name: '数字功率计', desc: 'SEN0291 I2C 功率计', pins: ['I2C 5V'], cat: 'sensor' },
    { id: 'angle', name: '角度传感器', desc: '模拟角度电位器', pins: ['P2'], cat: 'sensor' },
    { id: 'irTx', name: '红外发射模块', desc: 'DFR0095 红外发射', pins: ['P16'], cat: 'actuator' },
    { id: 'irRx', name: '红外接收模块', desc: 'DFR0094 红外接收', pins: ['P15'], cat: 'sensor' },
    { id: 'ledModule', name: 'LED 模块', desc: '单色 LED 亮度控制', pins: ['P13'], cat: 'actuator' },
    { id: 'rgbStrip', name: 'RGB 灯带', desc: '全彩灯带（PWM 混色）', pins: ['P13'], cat: 'actuator' },
    { id: 'relay', name: '数字继电器', desc: 'DFR0017 继电器模块', pins: ['P8'], cat: 'actuator' },
    { id: 'remote', name: '红外遥控器', desc: '迷你遥控器（需配红外接收）', pins: ['P15'], cat: 'other' },
    /* 新增 */
    { id: 'soil', name: '土壤湿度传感器', desc: '测量土壤水分', pins: ['P10'], cat: 'sensor' },
    { id: 'pm25', name: 'PM2.5 传感器', desc: '空气质量检测', pins: ['P22', 'P23'], cat: 'sensor' },
    { id: 'baro', name: '气压传感器', desc: '测量大气压强', pins: ['I2C_5V'], cat: 'sensor' },
    { id: 'button', name: '按键模块', desc: '外接轻触按键', pins: ['P15'], cat: 'sensor' },
    /* 第三十六轮：新增人体红外传感器与 MP3 模块 */
    { id: 'pir', name: '人体红外', desc: 'PIR 人体感应（检测有人/无人）', pins: ['P15'], cat: 'sensor' },
    /* 第一百零六轮：对齐官方 bluebit MP3 积木，仿真可用电脑扬声器播放 */
    { id: 'mp3', name: 'MP3 模块', desc: 'bluebit MP3 音乐播放（电脑扬声器仿真）', pins: ['P16'], cat: 'other' },
    { id: 'fan', name: '风扇', desc: 'PWM 调速风扇', pins: ['P16'], cat: 'actuator' },
    /* —— 第十四轮：机器人模型 / 巡线小车 —— */
    {
      id: 'robot', name: '机器人模型', desc: '巡线机器人（电机 + 循迹器 + 超声波 + 摄像头）',
      pins: ['M1', 'M2'], cat: 'other'
    },
    {
      id: 'traceCar', name: '巡线小车', desc: '小车电机 + 循迹器 5 路探针 + 超声波',
      pins: ['M1', 'M2'], cat: 'actuator'
    },
    /* —— 通讯网络（物联网） —— */
    { id: 'radio', name: '无线广播', desc: '掌控板无线广播通讯', pins: ['2.4G'], cat: 'network' },
    { id: 'wifi', name: 'WiFi', desc: 'WiFi 网络与热点通信', pins: ['板载'], cat: 'network' },
    { id: 'ntp', name: 'NTP', desc: 'NTP 网络时间同步', pins: ['互联网'], cat: 'network' },
    { id: 'mqtt', name: 'MQTT', desc: 'MQTT 物联网消息通讯', pins: ['互联网'], cat: 'network' },
    /* 第八十轮：掌控IOT 平台（虚拟仿真里是大卡，支持同一局域网多设备互相传输数据） */
    { id: 'iot', name: '掌控IOT', desc: '掌控IOT 平台：项目管理 / 主题 / 设备，局域网多设备互传数据', pins: ['互联网'], cat: 'network' },
    { id: 'asr', name: 'WiFi语音识别', desc: '语音识别成文字指令', pins: ['麦克风'], cat: 'network' },
    { id: 'weather', name: '天气', desc: '获取各地实时天气预报', pins: ['互联网'], cat: 'network' },
    /* —— 第二十九轮：八年级新增硬件（对应官方 hunan_* 积木） —— */
    {
      id: 'magnetic', name: '磁场传感器', desc: '板载磁力计MMC5603NJ（I2C 0x30），可测方位角',
      pins: ['I2C_5V'], cat: 'sensor'
    },
    {
      id: 'gps', name: '卫星定位模块', desc: 'ATGM336H 北斗 GPS（UART），经纬度 / 高度',
      pins: ['P13', 'P15'], cat: 'sensor'
    },
    {
      id: 'qrcode', name: '二维码', desc: '在OLED 上生成二维码（板载，无需接线）',
      pins: ['板载'], cat: 'other'
    },
    {
      id: 'rfid', name: 'RFID 射频卡', desc: 'I2C 射频卡读写，识别卡号',
      pins: ['I2C_5V'], cat: 'sensor'
    },
    {
      id: 'speech2', name: '离线语音识别', desc: '离线语音识别模块（UART），无需联网',
      pins: ['P13', 'P15'], cat: 'sensor'
    },
    /* —— 第六十轮 ——————————————————————————————
       画笔：不是硬件，属于舞台扩展（Scratch 画笔）。
       添加后「画笔」分类出现在工具箱里，可直接在舞台上画图，
       不需要接线、不弹连接画面，也不占用掌控板任何端口。
       —— 第六十轮：蓝牙：无线通信（BLE HID 键盘/鼠标），同样无需接线。 */
    {
      id: 'pen', name: '画笔', desc: '舞台画笔（非硬件）：落笔 / 抬笔 / 变色 / 粗细 / 图章',
      pins: ['免接线'], cat: 'other'
    },
    {
      id: 'ble', name: '蓝牙', desc: '蓝牙键盘 / 鼠标（BLE HID），无线控制电脑与手机',
      pins: ['2.4G'], cat: 'network'
    },
    /* 第九十四轮：心率血氧模块（参考 心率血氧模块积木.mxml / .py + bluebit MAX30102） */
    {
      id: 'heartRate', name: '心率血氧模块',
      desc: 'MAX30102（I2C）指尖心率 / 血氧测量',
      pins: ['I2C_5V'], cat: 'sensor',
      photo: 'assets/heart-rate-module.png', art: true
    }
  ];

  ZKB.DEVICE_CATS = CATS;

  ZKB.deviceIcon = function (id, size) {
    return ICONS[ZKB.baseOf(id)] ? ICONS[ZKB.baseOf(id)](size || 40) : '';
  };
  ZKB.deviceMeta = function (id) {
    var base = ZKB.baseOf(id);
    for (var i = 0; i < ZKB.DEVICE_LIST.length; i++) {
      if (ZKB.DEVICE_LIST[i].id === base) return ZKB.DEVICE_LIST[i];
    }
    return null;
  };

  /* ============================================================
   * 实例 id 助手（历史数据兼容）
   *   第十四轮起：传感器 / 执行器每类仅可添加 1 个，设备名不再带序号。
   *   baseOf / instNo / instId 保留，用于兼容旧工程与旧连接数据中的
   *   motor__2 等多实例 id（读取时一律归并到基础 id）。
   * ============================================================ */
  ZKB.baseOf = function (id) {
    return String(id || '').split('__')[0];
  };
  ZKB.instNo = function (id) {
    var m = /__(\d+)$/.exec(String(id || ''));
    return m ? parseInt(m[1], 10) : 1;
  };
  /* 由基础 id + 序号 → 实例 id */
  ZKB.instId = function (base, n) {
    return (n && n > 1) ? base + '__' + n : base;
  };
  /* 该设备类型是否允许添加多个（第十四轮：全部设备均只允许 1 个） */
  ZKB.multipliable = function (id) {
    return false;
  };
  /* 显示名：设备名不带序号（直流电机 / 超声波传感器 …） */
  ZKB.deviceName = function (id) {
    var meta = ZKB.deviceMeta(id);
    return meta ? meta.name : String(id || '');
  };

})(window);
