/* ============================================================
 * mqtt-bus.js —— MQTT 仿真双通道（第六十轮）
 *
 * 为什么需要它：
 *   湘教版八年级的物联网示例几乎都是「主控板 A 发布 / 主控板 B 订阅」，
 *   以前的仿真只有「自发自收」的页内回环 —— 学生开两个标签页做双板实验，
 *   两边永远收不到对方的消息，只能讲原理、看不到效果。
 *
 * 现在提供两条通道：
 *   ① 虚拟通道（默认，零配置、断网可用）
 *      BroadcastChannel('zkb-mqtt-v1')：同一浏览器下多个标签页 / 窗口
 *      互相收发，等价于「局域网里有一台 MQTT 服务器」。
 *      再叠一层页内回环，单标签页也能自发自收，方便调试。
 *   ② 真实通道（可选，需联网）
 *      纯 JS 的 MQTT 3.1.1 over WebSocket 客户端（约 120 行），
 *      连 broker.emqx.io:8083/mqtt 这类公开 WebSocket 代理，
 *      与真实掌控板（连同一个 broker）互通。
 *
 * 只用浏览器原生 API：BroadcastChannel / WebSocket / TextEncoder。
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});

  var CHANNEL = 'zkb-mqtt-v1';
  var bc = null;              /* BroadcastChannel */
  var listeners = [];         /* 收到的消息回调 (topic, msg) => void */
  var ws = null;              /* 真实通道：WebSocket */
  var wsCfg = null;           /* { url, clientId, user, pwd } */
  var wsReady = false;
  var wsSubs = [];            /* 真实通道已订阅的主题 */
  var pingTimer = 0;
  var pktId = 1;

  /* ============================================================
   * 第八十五轮：跨设备在线通道（同一 WiFi 下多台设备互发互收）
   *
   *   原来只有 BroadcastChannel，宿主机不同就收不到。现在叠一条
   *   MQTT over WebSocket 在线通道（默认公共代理，可改局域网 broker）：
   *     · 同一 client_id 的多台设备，实际连接 ID 自动加设备后缀，
   *       避免 MQTT 协议「同 ID 后连踢前连」，但主题完全一致 → 数据互通；
   *     · 本地 BroadcastChannel 仍保留，断网 / 同机多标签页照样可用；
   *     · 自己发的消息被服务器回传时过滤，本地/标签页/在线三种通道
   *       带来的同一条消息只派发一次；
   *     · 断线自动重连并重放订阅。
   * ============================================================ */
  var LAN_URL = 'wss://broker.emqx.io:8084/mqtt';
  var lanUrlOverride = '';
  var lanEnabled = true;
  var autoReconnect = false;
  var reconnectTimer = 0;
  var recentOut = [];        /* 本设备最近发出的消息，用于过滤服务器回环 */
  var seenAt = {};           /* 多通道去重：topic+msg → {at, via} */
  var lanState = 'local';    /* local | connecting | online | offline */
  var lanListeners = [];

  function lanInfo() {
    return {
      enabled: lanEnabled, state: lanState, connected: !!wsReady,
      url: (wsCfg && wsCfg.wsUrl) || lanUrlOverride || LAN_URL,
      clientId: (wsCfg && wsCfg.clientId) || ''
    };
  }
  function setLanState(s, force) {
    if (lanState === s && !force) return;
    lanState = s;
    lanListeners.forEach(function (fn) { try { fn(lanInfo()); } catch (e) { } });
  }
  /* jsdom / 无网络环境只走本地虚拟通道，避免测试与离线课堂被公网连接拖住 */
  function noRealNet() {
    try {
      return typeof global.navigator !== 'undefined' &&
        /jsdom/i.test(String(global.navigator.userAgent || ''));
    } catch (e) { return false; }
  }
  function resolveWsUrl(cfg) {
    var u = String((cfg && (cfg.wsUrl || cfg.host)) || lanUrlOverride || '').trim();
    if (!u) return LAN_URL;
    if (/^wss?:\/\//i.test(u)) return u;
    /* 127.0.0.1 / localhost 是示例里的占位参数，自动切公共在线通道 */
    if (/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(u)) return lanUrlOverride || LAN_URL;
    /* 局域网 IP（可带端口）→ 标准 MQTT over WebSocket 路径 */
    if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(u)) {
      return 'ws://' + (u.indexOf(':') > 0 ? u : u + ':8083') + '/mqtt';
    }
    return lanUrlOverride || LAN_URL;
  }
  function lanClientId(base) {
    return String(base || 'zkb_class_01').trim() + '_' + String(peerId).replace(/^dev_/, '');
  }
  /* 自己发出的消息经 broker 回传时只吞一次 */
  function takeEcho(topic, msg) {
    var now = Date.now(), t = String(topic), m = String(msg);
    recentOut = recentOut.filter(function (o) { return now - o.at < 5000; });
    for (var i = 0; i < recentOut.length; i++) {
      if (recentOut[i].topic === t && recentOut[i].msg === m) {
        recentOut.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  /* 第八十轮：局域网设备发现（掌控IOT 大卡用）
     同一浏览器 / 同一局域网下打开多个窗口，各自就是一个「设备」。
     用 BroadcastChannel 发心跳，收集在线设备名，消息里带上发送者。 */
  var PEER_KEY = 'zkb_iot_peer_v1';
  var peerId = (function () {
    try {
      var v = global.sessionStorage && sessionStorage.getItem(PEER_KEY);
      if (!v) {
        v = 'dev_' + Math.random().toString(36).slice(2, 8);
        if (global.sessionStorage) sessionStorage.setItem(PEER_KEY, v);
      }
      return v;
    } catch (e) { return 'dev_local'; }
  })();
  var peerName = '掌控板A';
  var peers = {};
  var peerListeners = [];
  var helloTimer = 0;

  function log(msg, cls) {
    if (ZKB.log) ZKB.log(msg, cls);
  }

  /* ---------- 编码辅助（MQTT 3.1.1） ---------- */
  var enc = new TextEncoder();

  function utf8(s) { return enc.encode(String(s == null ? '' : s)); }

  /* 剩余长度：7 位一组的变长整数 */
  function varLen(n) {
    var out = [];
    do {
      var b = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) b |= 0x80;
      out.push(b);
    } while (n > 0);
    return out;
  }

  function strField(s) {
    var b = utf8(s);
    return [b.length >> 8, b.length & 255].concat(Array.from(b));
  }

  function packet(type, flags, body) {
    var head = [(type << 4) | flags].concat(varLen(body.length));
    return new Uint8Array(head.concat(body));
  }

  function connectPacket(cfg) {
    var vh = strField('MQTT').concat([4]);       /* 协议名 + 级别 4（3.1.1） */
    var flags = 0x02;                             /* clean session */
    if (cfg.user) flags |= 0x80;
    if (cfg.pwd) flags |= 0x40;
    vh = vh.concat([flags, 0, 60]);               /* keepalive 60s */
    var payload = strField(cfg.clientId || ('zkb_' + Math.random().toString(36).slice(2, 8)));
    if (cfg.user) payload = payload.concat(strField(cfg.user));
    if (cfg.pwd) payload = payload.concat(strField(cfg.pwd));
    return packet(1, 0, vh.concat(payload));
  }

  function subscribePacket(topic) {
    var id = pktId++ & 0xffff;
    var body = [id >> 8, id & 255].concat(strField(topic)).concat([0]);  /* QoS 0 */
    return packet(8, 2, body);
  }

  function publishPacket(topic, msg) {
    /* Array.concat(Uint8Array) 会把整个 TypedArray 当成一个元素，
       经 new Uint8Array() 转换后消息体只剩一个 0 字节。必须展开成普通数组，
       否则在线通道发出去的消息内容会丢失（第八十五轮修复）。 */
    var body = strField(topic).concat(Array.from(utf8(msg)));
    return packet(3, 0, body);                    /* QoS 0 */
  }

  /* 解析收到的 PUBLISH（type 3） */
  function parsePublish(buf) {
    var i = 0;
    /* 跳过固定头：1 字节 type + 变长剩余长度 */
    i = 1;
    var mult = 1, len = 0, b;
    do { b = buf[i++]; len += (b & 127) * mult; mult *= 128; } while (b & 128);
    var tl = (buf[i] << 8) | buf[i + 1];
    i += 2;
    var topic = new TextDecoder().decode(buf.slice(i, i + tl));
    i += tl;
    var payload = new TextDecoder().decode(buf.slice(i));
    return { topic: topic, msg: payload };
  }

  /* ---------- 对外接口 ---------- */
  function ensureChannel() {
    if (bc || typeof BroadcastChannel === 'undefined') return;
    try {
      bc = new BroadcastChannel(CHANNEL);
      bc.onmessage = function (ev) {
        var d = ev && ev.data;
        if (!d) return;
        /* 心跳：只更新在线设备，不当成 MQTT 消息派发 */
        if (d.k === 'hello' || d.k === 'hi') {
          if (d.from && d.from !== peerId) {
            touchPeer(d.from, d.name);
            if (d.k === 'hello') {
              try { bc.postMessage({ k: 'hi', from: peerId, name: peerName, at: Date.now() }); } catch (e2) { }
            }
          }
          return;
        }
        if (d.k !== 'pub') return;
        if (d.from && d.from !== peerId) touchPeer(d.from, d.name);
        emit(d.topic, d.msg, 'virtual');
      };
      sayHello();
      if (!helloTimer) helloTimer = setInterval(sayHello, 3000);
    } catch (e) { bc = null; }
  }

  function touchPeer(id, name) {
    if (!id || id === peerId) return;
    peers[id] = { id: id, name: name || id, at: Date.now() };
    notifyPeers();
  }
  function notifyPeers() {
    var list = peerList();
    peerListeners.forEach(function (fn) { try { fn(list); } catch (e) { } });
  }
  function peerList() {
    var now = Date.now();
    Object.keys(peers).forEach(function (k) { if (now - peers[k].at > 12000) delete peers[k]; });
    return [{ id: peerId, name: peerName, self: true }].concat(
      Object.keys(peers).map(function (k) { return { id: k, name: peers[k].name, self: false }; }));
  }
  function sayHello() {
    ensureChannel();
    if (!bc) return;
    try { bc.postMessage({ k: 'hello', from: peerId, name: peerName, at: Date.now() }); } catch (e) { }
  }

  /* 打开通道（幂等）：本地虚拟通道 + 在线 MQTT 通道
     cfg.lan === false 或 setLanEnabled(false) 时只用本地通道。 */
  function open(cfg) {
    ensureChannel();
    if ((cfg && cfg.lan === false) || !lanEnabled || noRealNet() ||
        typeof global.WebSocket === 'undefined') {
      autoReconnect = false;
      setLanState('local');
      return false;
    }
    var url = resolveWsUrl(cfg);
    if (!url) { setLanState('local'); return false; }
    autoReconnect = true;
    return connectWs({
      wsUrl: url,
      /* 同一 client_id 的多台设备各加设备后缀，避免互踢；主题不变所以照样互通 */
      clientId: lanClientId(cfg && cfg.clientId),
      user: (cfg && cfg.user) || '', pwd: (cfg && cfg.pwd) || ''
    });
  }

  function emit(topic, msg, via) {
    var t = String(topic), m = String(msg), key = t + '\u0001' + m;
    var now = Date.now(), last = seenAt[key];
    /* 同一条消息 700ms 内从「不同通道」重复到达时只派发一次：
       同机多标签页会同时收到 BroadcastChannel 与在线服务器两份。
       同一通道连续发两次相同内容仍保留，不影响课堂反复按键演示。 */
    if (last && now - last.at < 700 && last.via !== via) return;
    seenAt[key] = { at: now, via: via };
    listeners.forEach(function (fn) {
      try { fn(t, m, via); }
      catch (e) { log('MQTT 消息处理出错：' + e.message, 'log-err'); }
    });
  }

  /* 只点仿真卡片发消息（没运行积木程序）时也自动打开在线通道，
     并订阅当前主题，保证同一 WiFi 下双向收发都能通。 */
  function ensureLan() {
    if (!lanEnabled || noRealNet() || typeof global.WebSocket === 'undefined') return;
    if (ws || autoReconnect) return;
    open({});
  }

  function publish(topic, msg) {
    var t = String(topic || ''), m = String(msg == null ? '' : msg);
    subscribe(t);
    ensureLan();
    recentOut.push({ topic: t, msg: m, at: Date.now() });
    if (recentOut.length > 40) recentOut.shift();
    /* ① 页内回环（自己也能收到，便于单板调试） */
    setTimeout(function () { emit(t, m, 'local'); }, 20);
    /* ② 跨标签页 / 同一台电脑多个窗口 */
    ensureChannel();
    if (bc) {
      try { bc.postMessage({ k: 'pub', topic: t, msg: m, from: peerId, name: peerName }); } catch (e) { }
    }
    /* ③ 在线服务器：同一 WiFi 下其它设备（或真实掌控板） */
    if (ws && wsReady) {
      try { ws.send(publishPacket(t, m)); } catch (e) { }
    }
  }

  function subscribe(topic) {
    var t = String(topic || '');
    if (wsSubs.indexOf(t) >= 0) return;
    wsSubs.push(t);
    if (ws && wsReady) {
      try { ws.send(subscribePacket(t)); } catch (e) { }
    }
  }

  /* ---------- 真实通道：MQTT over WebSocket ---------- */
  function connectWs(cfg, isRetry) {
    if (typeof global.WebSocket === 'undefined') {
      log('当前环境不支持 WebSocket，无法连接在线 MQTT 通道', 'log-err');
      setLanState('offline');
      return false;
    }
    closeWs(true);                 /* 静默关旧连接，不触发自动重连 */
    wsCfg = cfg;
    setLanState('connecting');
    try {
      /* MQTT over WebSocket 标准要求子协议 mqtt；老代理 / 测试桩忽略第二参数也能连 */
      try { ws = new global.WebSocket(cfg.wsUrl, 'mqtt'); }
      catch (e2) { ws = new global.WebSocket(cfg.wsUrl); }
      ws.binaryType = 'arraybuffer';
    } catch (e) {
      log('MQTT 服务器地址无效：' + cfg.wsUrl, 'log-err');
      setLanState('offline');
      return false;
    }
    ws.onopen = function () {
      try { ws.send(connectPacket(cfg)); } catch (e) { }
      log((isRetry ? '重新连接' : '正在连接') + '在线 MQTT 通道：' + cfg.wsUrl, 'log-sim');
    };
    ws.onmessage = function (ev) {
      var buf = new Uint8Array(ev.data);
      if (!buf.length) return;
      var type = buf[0] >> 4;
      if (type === 2) {                     /* CONNACK */
        if (buf[3] === 0) {
          wsReady = true;
          setLanState('online');
          log('在线 MQTT 通道连接成功 ✓（同一主题的设备可互发互收）', 'log-sim');
          /* 重连后重放订阅清单 */
          wsSubs.forEach(function (t) {
            try { ws.send(subscribePacket(t)); } catch (e) { }
          });
          startPing();
        } else {
          log('MQTT 连接被拒绝（返回码 ' + buf[3] + '）', 'log-err');
        }
      } else if (type === 3) {              /* PUBLISH */
        var p = parsePublish(buf);
        /* 自己发的消息被 broker 回传时忽略，避免重复显示 / 自触发 */
        if (takeEcho(p.topic, p.msg)) return;
        emit(p.topic, p.msg, 'lan');
      }
    };
    ws.onerror = function () {
      log('在线 MQTT 通道连接失败（检查服务器地址 / 网络，本地仿真仍可用）', 'log-err');
      setLanState('offline');
    };
    ws.onclose = function () {
      if (wsReady) log('在线 MQTT 通道已断开，准备自动重连', 'log-sim');
      wsReady = false;
      stopPing();
      setLanState('offline');
      if (autoReconnect && wsCfg) {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(function () {
          if (autoReconnect && wsCfg) connectWs(wsCfg, true);
        }, 3000);
      }
    };
    return true;
  }

  function startPing() {
    stopPing();
    pingTimer = setInterval(function () {
      if (!ws || !wsReady) return;
      try { ws.send(packet(12, 0, [])); } catch (e) { }   /* PINGREQ */
    }, 45000);
  }
  function stopPing() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = 0; }
  }
  function closeWs(silent) {
    stopPing();
    wsReady = false;
    if (ws) {
      try { ws.send(packet(14, 0, [])); } catch (e) { }   /* DISCONNECT */
      if (silent) { try { ws.onclose = null; } catch (e) { } }
      try { ws.close(); } catch (e) { }
      ws = null;
    }
  }

  ZKB.MqttBus = {
    open: open,
    close: function () {
      autoReconnect = false;
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = 0; }
      closeWs(true);
      setLanState('local');
      if (helloTimer) { clearInterval(helloTimer); helloTimer = 0; }
      if (bc) { try { bc.close(); } catch (e) { } bc = null; }
    },
    publish: publish,
    subscribe: subscribe,
    onMessage: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
    isReal: function () { return !!wsReady; },
    subscriptions: function () { return wsSubs.slice(); },
    realUrl: function () { return wsCfg ? wsCfg.wsUrl : ''; },
    /* 第八十五轮：在线通道（跨设备 / 同一 WiFi）状态与配置 */
    lanStatus: lanInfo,
    onLanStatus: function (fn) { if (typeof fn === 'function') lanListeners.push(fn); },
    setLanUrl: function (u) { lanUrlOverride = String(u || '').trim(); return lanUrlOverride; },
    defaultLanUrl: function () { return LAN_URL; },
    setLanEnabled: function (v) {
      lanEnabled = !!v;
      if (!lanEnabled) {
        autoReconnect = false;
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = 0; }
        closeWs(true);
        setLanState('local', true);   /* 强制通知，卡片立即回到「本地模式」 */
      }
      return lanEnabled;
    },
    /* 第八十轮：局域网设备发现 */
    peers: peerList,
    onPeers: function (fn) { if (typeof fn === 'function') peerListeners.push(fn); },
    peerId: function () { return peerId; },
    setPeerName: function (n) {
      peerName = String(n || '掌控板A').slice(0, 24);
      sayHello();
      notifyPeers();
      return peerName;
    },
    localName: function () { return peerName; },
    /* 供测试用：直接注入一条消息，模拟「别的板子发来的」 */
    inject: function (topic, msg) { emit(topic, msg, 'inject'); }
  };

})(window);
