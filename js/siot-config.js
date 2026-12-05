/* ============================================================
 * siot-config.js —— 第八十轮：掌控IOT（悬浮窗口）
 *
 * 新界面（对齐 https://iot.mpython.cn/help?type=2 与网页截图）：
 *   ① 登陆       —— 只要帐号 + 密码（服务器 IP / 客户端 ID 不再显示）
 *   ② 项目管理   —— 卡片网格；「＋添加项目」弹窗输入项目名
 *   ③ 主题管理   —— 自动生成主题名、复制、编辑备注、查看详情、清空、删除
 *   ④ 主题详情   —— 发送消息、左折线图 / 右柱状图、设备ID/日期/数据表
 *   ⑤ 设备管理   —— 添加设备自动生成 client_id / User / Password
 *   底部「友情链接」= 掌控IOT（在线版）+ 使用帮助
 *
 * 兼容层：旧的四页签结构、消息监控、主题下拉、备注弹窗接口全部保留，
 *         历史 .mxml 工程与自动化脚本仍可用。
 * 数据存 localStorage（zkb_siot_v1）。
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});
  var KEY = 'zkb_siot_v1';
  var POS_KEY = 'zkb_iot_pos_v1';
  var SIZE_KEY = 'zkb_iot_size_v1';

  /* 参考掌控IOT 网页：主题 / client_id / 账号都是 10 位混合串 */
  var ID_CHARS = '0123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  function randId(n) {
    var s = '', i;
    for (i = 0; i < (n || 10); i++) s += ID_CHARS.charAt(Math.floor(Math.random() * ID_CHARS.length));
    return s;
  }

  function defaults() {
    return {
      clientId: 'zkb_class_01',
      server: '127.0.0.1',
      user: 'siot',
      pwd: 'dfrobot',
      loggedIn: false,
      projects: [{
        id: 'DFRobot', note: '',
        topics: [{ id: '42ff7TAvrk', note: '测试', msgs: [] }],
        devices: [{
          name: 'Seifer', note: '', msgs: [],
          clientId: '42ff751258', user: '42ff7kskMg', password: '42ff7cyfLR'
        }]
      }]
    };
  }

  function cleanProjects(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (p) {
      if (!p) return;
      var id = String(p.id == null ? '' : p.id).trim();
      if (!id) return;
      var devs = [];
      (Array.isArray(p.devices) ? p.devices : []).forEach(function (d) {
        var nm = String((d && d.name) || '').trim();
        if (!nm) return;
        devs.push({
          name: nm, note: String((d && d.note) || ''),
          clientId: String((d && d.clientId) || randId(10)),
          user: String((d && d.user) || randId(10)),
          password: String((d && d.password) || randId(10)),
          /* 第八十一轮：设备编辑里的特定消息 / 预定义消息 / 下发主题 */
          specificMsg: String((d && d.specificMsg) || ''),
          presetMsg: String((d && d.presetMsg) || ''),
          topics: (Array.isArray(d && d.topics) ? d.topics : []).slice(0, 20).map(String),
          msgs: (Array.isArray(d && d.msgs) ? d.msgs : []).slice(-200)
        });
      });
      var tps = [];
      (Array.isArray(p.topics) ? p.topics : []).forEach(function (t) {
        var tid = String((t && t.id) || '').trim();
        if (!tid) return;
        tps.push({
          id: tid, note: String((t && t.note) || ''),
          /* 第八十一轮：数值才画图表；文本只显示数据表 */
          dataType: (t && t.dataType) === 'text' ? 'text' : 'number',
          msgs: (Array.isArray(t && t.msgs) ? t.msgs : []).slice(-500)
        });
      });
      out.push({ id: id, note: String(p.note || ''), devices: devs, topics: tps });
    });
    return out;
  }

  function get() {
    var d = defaults();
    try {
      var raw = global.localStorage && global.localStorage.getItem(KEY);
      if (!raw) return d;
      var v = JSON.parse(raw);
      if (!v || typeof v !== 'object') return d;
      ['clientId', 'server', 'user', 'pwd'].forEach(function (k) {
        if (typeof v[k] === 'string') d[k] = v[k];
      });
      d.loggedIn = !!v.loggedIn;
      if (Array.isArray(v.projects)) {
        var ps = cleanProjects(v.projects);
        if (ps.length) d.projects = ps;
      }
    } catch (e) { }
    return d;
  }

  function set(cfg) {
    try {
      if (global.localStorage) global.localStorage.setItem(KEY, JSON.stringify(cfg));
    } catch (e) { }
    refreshBlocks();
  }

  function saveCfg(mut) {
    var c = get();
    mut(c);
    set(c);
    refreshTopicSelect();
    return c;
  }

  /* 所有可用主题：掌控IOT 自动生成的主题名 + 项目/设备 + 兜底 my_topic */
  function topicsOf(cfg) {
    var list = [];
    (cfg || get()).projects.forEach(function (p) {
      /* 「项目/设备」排在前面：MQTT 积木的默认主题仍是历史约定值 */
      p.devices.forEach(function (d) { list.push(p.id + '/' + d.name); });
      if (!p.devices.length) list.push(p.id);
      (p.topics || []).forEach(function (t) { list.push(t.id); });
    });
    if (!list.length) list.push('my_topic');
    if (list.indexOf('my_topic') < 0) list.push('my_topic');
    return list;
  }
  function topics() { return topicsOf(get()); }
  function topicFor(proj, dev) { return dev ? (proj + '/' + dev) : proj; }

  function refreshBlocks() {
    try { if (ZKB.rebuildToolbox) ZKB.rebuildToolbox(); } catch (e) { }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function el(id) { return document.getElementById(id); }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(t) {
    var d = new Date(t);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function fmtShort(t) {
    var d = new Date(t);
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  /* ---------------- 页签 ---------------- */
  var activeTab = 'login';
  function showTab(name) {
    activeTab = name;
    $$('.siot-tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === name);
    });
    $$('.siot-panel').forEach(function (p) {
      p.classList.toggle('hidden', p.getAttribute('data-panel') !== name);
    });
    if (name !== 'devices') { /* 离开设备页时停在列表 */ }
    if (name === 'projects') renderProjects();
    if (name === 'devices') { closeMonitor(); renderDevices(); }
    if (name === 'send') { refreshTopicSelect(); renderSendLog(); }
    if (name === 'login') renderLogin();
    /* 第八十轮：旧页签与新视图联动，历史脚本 showTab() 也能看到新界面 */
    if (name === 'login') showView('login');
    else if (name === 'projects') showView('projects');
    else if (name === 'devices') showView('devices', iot.proj);
    else if (name === 'send') showView(iot.topic ? 'detail' : 'projects');
  }

  /* 第七十六轮：未登陆时锁住「项目列表 / 设备列表 / 发送消息」三个页签。
     这里只控制界面（disabled + locked 样式）；程序化 showTab() 仍可用，
     方便老测试与自动化脚本直接检查各页内容。 */
  function refreshTabLock() {
    var ok = !!get().loggedIn;
    $$('.siot-tab').forEach(function (t) {
      var locked = !ok && t.getAttribute('data-tab') !== 'login';
      t.disabled = locked;
      t.classList.toggle('locked', locked);
      t.title = locked ? '请先登陆 SIoT 后再使用' : '';
    });
  }
  function requireLogin(name) {
    if (get().loggedIn) return true;
    var tab = $$('.siot-tab').filter(function (t) {
      return t.getAttribute('data-tab') === name;
    })[0];
    var label = tab ? tab.textContent.trim() : name;
    ZKB.toast && ZKB.toast('请先登陆 SIoT，再使用「' + label + '」');
    showTab('login');
    return false;
  }

  function renderLogin() {
    var cfg = get();
    refreshTabLock();
    updateIotHead();
    var setV = function (id, v) { var e = el(id); if (e) e.value = v; };
    setV('siot-user', cfg.user);
    setV('siot-pwd', cfg.pwd);
    setV('siot-server', cfg.server);
    setV('siot-client', cfg.clientId);
    var who = el('siot-who');
    if (who) who.textContent = cfg.loggedIn ? (cfg.user + ' 已登陆') : '未登陆';
    var chip = el('siot-status-chip');
    if (chip) {
      chip.textContent = cfg.loggedIn ? ('已连接 · ' + (cfg.server || '127.0.0.1')) : '未连接';
      chip.classList.toggle('on', !!cfg.loggedIn);
    }
    var li = el('siot-login'), lo = el('siot-logout');
    if (li) li.classList.toggle('hidden', !!cfg.loggedIn);
    if (lo) lo.classList.toggle('hidden', !cfg.loggedIn);
  }

  /* ---------------- 项目列表 ---------------- */
  function renderProjects() {
    var cfg = get();
    var q = (el('siot-proj-q') && el('siot-proj-q').value || '').trim().toLowerCase();
    var body = el('siot-proj-rows');
    if (!body) return;
    var rows = cfg.projects.filter(function (p) {
      return !q || p.id.toLowerCase().indexOf(q) >= 0;
    });
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="3" class="siot-empty">还没有项目，在下面新建一个吧</td></tr>';
      return;
    }
    body.innerHTML = rows.map(function (p) {
      var topic = p.id;
      return '<tr data-proj="' + esc(p.id) + '">' +
        '<td class="mono">' + esc(p.id) + '</td>' +
        '<td class="dim">' + (esc(p.note) || '—') + '</td>' +
        '<td class="ops">' +
        '<a href="javascript:;" data-act="devices">查看设备列表</a>' +
        '<a href="javascript:;" data-act="note">添加备注</a>' +
        '<a href="javascript:;" data-act="copy" data-topic="' + esc(topic) + '">复制主题</a>' +
        '<a href="javascript:;" data-act="del" class="danger">删除</a></td></tr>';
    }).join('');
  }

  /* ---------------- 设备列表 ---------------- */
  function renderDevices() {
    var cfg = get();
    var pq = (el('siot-dev-proj') && el('siot-dev-proj').value || '').trim().toLowerCase();
    var dq = (el('siot-dev-q') && el('siot-dev-q').value || '').trim().toLowerCase();
    var body = el('siot-dev-rows');
    if (!body) return;
    var rows = [];
    cfg.projects.forEach(function (p) {
      if (pq && p.id.toLowerCase().indexOf(pq) < 0) return;
      p.devices.forEach(function (d) {
        if (dq && d.name.toLowerCase().indexOf(dq) < 0) return;
        rows.push({ proj: p.id, dev: d });
      });
    });
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="4" class="siot-empty">没有设备，先到「项目列表」新建项目，再来这里新建设备</td></tr>';
      return;
    }
    body.innerHTML = rows.map(function (r) {
      return '<tr data-proj="' + esc(r.proj) + '" data-dev="' + esc(r.dev.name) + '">' +
        '<td class="mono">' + esc(r.proj) + '</td>' +
        '<td>' + esc(r.dev.name) + '</td>' +
        '<td class="dim">' + (esc(r.dev.note) || '—') + '</td>' +
        '<td class="ops">' +
        '<a href="javascript:;" data-act="msgs">查看消息</a>' +
        '<a href="javascript:;" data-act="clear">清空消息</a>' +
        '<a href="javascript:;" data-act="deldev" class="danger">删除设备</a>' +
        '<a href="javascript:;" data-act="note">添加备注</a></td></tr>';
    }).join('');
  }

  /* ---------------- 发送消息（主题下拉） ---------------- */
  function refreshTopicSelect() {
    var sel = el('siot-send-topic');
    if (!sel) return;
    var list = topicsOf(get());
    var cur = sel.value;
    sel.innerHTML = list.map(function (t) {
      return '<option value="' + esc(t) + '">' + esc(t) + '</option>';
    }).join('');
    if (cur && list.indexOf(cur) >= 0) sel.value = cur;
    var dl = el('siot-topic-list');
    if (dl) {
      dl.innerHTML = list.map(function (t) {
        return '<option value="' + esc(t) + '"></option>';
      }).join('');
    }
  }

  function renderSendLog() { /* 发送记录保留在 DOM 中，切页签不丢 */ }

  /* ---------------- 操作 ---------------- */
  function findProj(cfg, id) {
    return cfg.projects.filter(function (p) { return p.id === id; })[0] || null;
  }
  function findDev(p, name) {
    return (p && p.devices || []).filter(function (d) { return d.name === name; })[0] || null;
  }

  function addProject(id) {
    id = String(id || '').trim();
    if (!id) { ZKB.toast && ZKB.toast('请填写项目ID'); return; }
    if (!/^[\w\u4e00-\u9fa5-]+$/.test(id)) {
      ZKB.toast && ZKB.toast('项目ID 只能用中文、字母、数字、_ 和 -');
      return;
    }
    var cfg = get();
    if (findProj(cfg, id)) { ZKB.toast && ZKB.toast('项目「' + id + '」已存在'); return; }
    saveCfg(function (c) { c.projects.push({ id: id, note: '', devices: [] }); });
    renderProjects();
    ZKB.toast && ZKB.toast('已新建项目「' + id + '」');
  }

  function addDevice(proj, name) {
    proj = String(proj || '').trim();
    name = String(name || '').trim();
    if (!proj) { ZKB.toast && ZKB.toast('请先填写项目ID'); return; }
    if (!name) { ZKB.toast && ZKB.toast('请填写设备名称'); return; }
    var cfg = get();
    var p = findProj(cfg, proj);
    if (!p) {
      saveCfg(function (c) { c.projects.push({ id: proj, note: '', devices: [] }); });
      cfg = get();
      p = findProj(cfg, proj);
    }
    if (findDev(p, name)) { ZKB.toast && ZKB.toast('设备「' + name + '」已存在'); return; }
    saveCfg(function (c) {
      var pp = findProj(c, proj);
      if (pp) pp.devices.push({ name: name, note: '', msgs: [] });
    });
    renderDevices();
    ZKB.toast && ZKB.toast('已新建设备「' + proj + '/' + name + '」');
  }

  function pushMsg(proj, dev, msg, dir) {
    saveCfg(function (c) {
      var p = findProj(c, proj), d = findDev(p, dev);
      if (!d) return;
      d.msgs.push({ m: String(msg), t: Date.now(), dir: dir || 'out' });
      if (d.msgs.length > 200) d.msgs = d.msgs.slice(-200);
    });
    if (mon.open && mon.topic === (proj + '/' + dev)) renderMonitor();
  }

  /* 仿真里收到的消息也记进设备消息列表（消息监控能看到） */
  function recordIncoming(topic, msg) {
    var parts = String(topic || '').split('/');
    if (parts.length < 2) return;
    var proj = parts[0], dev = parts.slice(1).join('/');
    var cfg = get();
    var d = findDev(findProj(cfg, proj), dev);
    if (!d) return;
    saveCfg(function (c) {
      var dd = findDev(findProj(c, proj), dev);
      if (!dd) return;
      dd.msgs.push({ m: String(msg), t: Date.now(), dir: 'in' });
      if (dd.msgs.length > 200) dd.msgs = dd.msgs.slice(-200);
    });
    if (mon.open && mon.topic === (proj + '/' + dev)) renderMonitor();
  }

  /* 把消息投递给正在运行的仿真程序（MQTT 订阅者会收到） */
  function deliver(topic, msg) {
    var ok = false;
    try {
      var rt = ZKB.SimEngine && ZKB.SimEngine.runtime && ZKB.SimEngine.runtime();
      if (rt && typeof rt._deliverMqtt === 'function') { rt._deliverMqtt(topic, msg); ok = true; }
      else if (rt && typeof rt.onMqttMsg === 'function') { rt.onMqttMsg(topic, msg); ok = true; }
    } catch (e) { }
    try {
      if (ZKB.MqttBus && typeof ZKB.MqttBus.publish === 'function') {
        ZKB.MqttBus.publish(topic, msg); ok = true;
      }
    } catch (e) { }
    return ok;
  }

  function sendTo(topic, msg, logEl) {
    if (!topic) { ZKB.toast && ZKB.toast('请选择主题（项目ID/设备名）'); return false; }
    if (!msg) { ZKB.toast && ZKB.toast('请填写要发送的消息'); return false; }
    var parts = topic.split('/');
    var proj = parts[0], dev = parts.slice(1).join('/');
    deliver(topic, msg);
    if (dev) pushMsg(proj, dev, msg, 'out');
    if (logEl) {
      var row = document.createElement('div');
      row.className = 'siot-sendlog-row';
      row.innerHTML = '<span class="mono">' + esc(topic) + '</span>' +
        '<span class="dim">' + fmtTime(Date.now()).slice(11) + '</span>' +
        '<b>' + esc(msg) + '</b>';
      logEl.insertBefore(row, logEl.firstChild);
    }
    ZKB.toast && ZKB.toast('已发送到「' + topic + '」');
    return true;
  }

  function sendMessage() {
    var sel = el('siot-send-topic');
    var topic = sel ? sel.value : '';
    var msg = (el('siot-send-msg') && el('siot-send-msg').value || '');
    if (sendTo(topic, msg, el('siot-sendlog')) && el('siot-send-msg')) el('siot-send-msg').value = '';
  }

  function login() {
    var u = (el('siot-user') && el('siot-user').value || '').trim();
    var p = (el('siot-pwd') && el('siot-pwd').value || '');
    var sv = (el('siot-server') && el('siot-server').value || '').trim();
    var cid = (el('siot-client') && el('siot-client').value || '').trim();
    if (!u) { ZKB.toast && ZKB.toast('请填写帐号'); return; }
    if (!p) { ZKB.toast && ZKB.toast('请填写密码'); return; }
    saveCfg(function (c) {
      c.user = u; c.pwd = p; c.server = sv || '127.0.0.1';
      c.clientId = cid || 'zkb_class_01'; c.loggedIn = true;
    });
    renderLogin();
    showView('projects');
    ZKB.toast && ZKB.toast('已登陆掌控IOT：' + u + '，项目 / 主题 / 设备已解锁');
  }

  function logout() {
    saveCfg(function (c) { c.loggedIn = false; });
    renderLogin();
    showTab('login');   /* 内部会同步把新视图切回登录页 */
    ZKB.toast && ZKB.toast('已退出登陆，项目 / 主题 / 设备已锁定');
  }

  /* ---------------- 第八十轮：通用掌控IOT 弹窗 ----------------
     同一个弹窗承担五种用途：添加项目 / 编辑备注 / 添加设备（输入模式），
     清空数据 / 删除主题（确认模式，红色感叹号 + 双行警示文案）。 */
  var noteCtx = null;
  function openIotModal(opts) {
    opts = opts || {};
    var confirm = opts.mode === 'confirm';
    noteCtx = { onOk: opts.onOk || null, mode: confirm ? 'confirm' : 'input' };
    var t = el('siot-note-title'), p = el('siot-note-tip'), i = el('siot-note-input');
    var warn = el('iot-modal-warn'), sub = el('iot-modal-sub'), field = el('iot-modal-field');
    if (t) t.textContent = opts.title || (confirm ? '请确认' : '添加项目');
    if (p) {
      p.textContent = opts.tip || '内容只保存在本机浏览器，方便课堂演示。';
      p.classList.toggle('hidden', confirm || !!opts.sub);
    }
    if (sub) {
      sub.innerHTML = opts.sub || '';
      sub.classList.toggle('hidden', !opts.sub);
    }
    if (warn) warn.classList.toggle('hidden', !confirm);
    if (field) field.classList.toggle('hidden', confirm);
    if (i) {
      i.value = opts.value || '';
      i.placeholder = opts.placeholder || '请输入项目名称！';
    }
    var ok = el('siot-note-ok'), cancel = el('siot-note-cancel');
    if (ok) ok.textContent = opts.confirm || '确 定';
    if (cancel) cancel.textContent = opts.cancel || '取 消';
    var mask = el('siot-note-mask');
    if (mask) mask.classList.remove('hidden');
    if (i && !confirm) setTimeout(function () { try { i.focus(); i.select && i.select(); } catch (e) { } }, 30);
  }
  /* 旧接口：添加 / 编辑备注 */
  function askNote(title, tip, value, cb) {
    openIotModal({
      mode: 'input', title: title || '编辑备注',
      tip: tip || '备注只保存在本机，方便记住这个项目/设备的用途。',
      placeholder: '请填写主题备注！', value: value, onOk: cb
    });
  }
  /* 危险操作确认 */
  function askConfirm(title, sub, onOk) {
    openIotModal({ mode: 'confirm', title: title, sub: sub, onOk: onOk });
  }
  function closeIotModal() {
    var mask = el('siot-note-mask');
    if (mask) mask.classList.add('hidden');
    noteCtx = null;
  }
  function closeNote() { closeIotModal(); }
  function saveNote() {
    var v = (el('siot-note-input') && el('siot-note-input').value || '').trim();
    var ctx = noteCtx;
    closeIotModal();
    if (ctx && typeof ctx.onOk === 'function') ctx.onOk(v);
  }

  /* ---------------- 消息监控 ---------------- */
  var mon = { open: false, proj: '', dev: '', topic: '', chart: true, auto: true, timer: 0 };

  function monMsgs() {
    var cfg = get();
    var d = findDev(findProj(cfg, mon.proj), mon.dev);
    var list = (d && d.msgs) || [];
    var from = el('siot-mon-from') && el('siot-mon-from').value ?
      new Date(el('siot-mon-from').value).getTime() : 0;
    var to = el('siot-mon-to') && el('siot-mon-to').value ?
      new Date(el('siot-mon-to').value).getTime() : Infinity;
    var limit = Number((el('siot-mon-limit') && el('siot-mon-limit').value || '100').replace(/\D/g, '')) || 100;
    list = list.filter(function (m) { return m.t >= from && m.t <= to; });
    return list.slice(-limit);
  }

  function openMonitor(proj, dev) {
    mon.open = true;
    mon.proj = proj;
    mon.dev = dev;
    mon.topic = proj + '/' + dev;
    var list = el('siot-dev-list'), box = el('siot-monitor');
    if (list) list.classList.add('hidden');
    if (box) box.classList.remove('hidden');
    if (el('siot-mon-topic-text')) el('siot-mon-topic-text').textContent = mon.topic;
    if (el('siot-mon-title-topic')) el('siot-mon-title-topic').textContent = mon.topic;
    if (el('siot-mon-msg')) el('siot-mon-msg').value = '';
    renderMonitor();
    startAuto();
  }

  function closeMonitor() {
    mon.open = false;
    stopAuto();
    var list = el('siot-dev-list'), box = el('siot-monitor');
    if (list) list.classList.remove('hidden');
    if (box) box.classList.add('hidden');
  }

  function startAuto() {
    stopAuto();
    if (!mon.auto) return;
    mon.timer = setInterval(function () {
      if (!mon.open) return;
      var mask = el('siot-mask');
      if (!mask || mask.classList.contains('hidden')) return;
      renderMonitor();
    }, 2000);
  }
  function stopAuto() {
    if (mon.timer) { clearInterval(mon.timer); mon.timer = 0; }
  }

  function renderMonitor() {
    var rows = el('siot-mon-rows');
    if (!rows) return;
    var list = monMsgs();
    if (!list.length) {
      rows.innerHTML = '<tr><td colspan="3" class="siot-empty">暂无消息，可在上方发送一条试试</td></tr>';
    } else {
      rows.innerHTML = list.map(function (m) {
        return '<tr><td class="mono">' + esc(mon.topic) + '</td>' +
          '<td>' + esc(m.m) + '</td>' +
          '<td class="dim">' + fmtTime(m.t) + '</td></tr>';
      }).join('');
    }
    var chart = el('siot-mon-chart');
    if (chart) {
      chart.classList.toggle('hidden', !mon.chart);
      chart.innerHTML = mon.chart ? chartSVG(list) : '';
    }
    var btn = el('siot-mon-chart-btn');
    if (btn) btn.textContent = mon.chart ? '隐藏图表' : '显示图表';
  }

  /* 折线图：有数值消息就画数值，否则画累计条数（SVG，无第三方库） */
  function chartSVG(list) {
    var W = 620, H = 170, padL = 38, padR = 14, padT = 14, padB = 24;
    var nums = [];
    var allNum = true;
    list.forEach(function (m) {
      var v = Number(String(m.m).replace(/[^\d.\-]/g, ''));
      if (isFinite(v) && String(m.m).trim() !== '') nums.push(v);
      else allNum = false;
    });
    var vals = allNum ? nums : list.map(function (m, i) { return i + 1; });
    var label = allNum ? '消息数值' : '累计消息条数';
    if (!vals.length) {
      return '<div class="siot-chart-empty">暂无数值类消息，图表暂无数据</div>';
    }
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    if (max === min) { max = min + 1; }
    var iw = W - padL - padR, ih = H - padT - padB;
    var pts = vals.map(function (v, i) {
      var x = padL + (vals.length === 1 ? iw / 2 : i * iw / (vals.length - 1));
      var y = padT + ih - (v - min) / (max - min) * ih;
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ',' + p[1]; }).join(' ');
    var area = line + ' L' + pts[pts.length - 1][0] + ',' + (padT + ih) +
      ' L' + pts[0][0] + ',' + (padT + ih) + ' Z';
    var grid = '', i;
    for (i = 0; i <= 4; i++) {
      var gy = padT + ih * i / 4;
      var gv = Math.round((max - (max - min) * i / 4) * 100) / 100;
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy +
        '" stroke="#eef1f5" stroke-width="1"/>' +
        '<text x="' + (padL - 6) + '" y="' + (gy + 4) + '" font-size="10" fill="#9aa3ad" ' +
        'text-anchor="end">' + gv + '</text>';
    }
    var dots = pts.map(function (p) {
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.6" fill="#fff" ' +
        'stroke="#2f8fd8" stroke-width="1.6"/>';
    }).join('');
    var x0 = fmtShort(list[0].t), x1 = fmtShort(list[list.length - 1].t);
    return '<div class="siot-chart-head"><span>' + label + '</span>' +
      '<span class="dim">共 ' + list.length + ' 条</span></div>' +
      '<svg class="siot-chart-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      grid +
      '<path d="' + area + '" fill="rgba(47,143,216,.12)"/>' +
      '<path d="' + line + '" fill="none" stroke="#2f8fd8" stroke-width="2" ' +
      'stroke-linejoin="round" stroke-linecap="round"/>' + dots +
      '<text x="' + padL + '" y="' + (H - 5) + '" font-size="10" fill="#9aa3ad">' + x0 + '</text>' +
      '<text x="' + (W - padR) + '" y="' + (H - 5) + '" font-size="10" fill="#9aa3ad" ' +
      'text-anchor="end">' + x1 + '</text></svg>';
  }

  function exportMsgs() {
    if (!mon.open) return;
    var list = monMsgs();
    if (!list.length) { ZKB.toast && ZKB.toast('没有可导出的消息'); return; }
    var csv = '\uFEFFTopic,消息,时间,方向\n' + list.map(function (m) {
      return [mon.topic, m.m, fmtTime(m.t), m.dir === 'in' ? '收到' : '发送']
        .map(function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    try {
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = mon.topic.replace(/\//g, '_') + '_消息_' + Date.now() + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      ZKB.toast && ZKB.toast('已导出 ' + list.length + ' 条消息');
    } catch (e) { ZKB.toast && ZKB.toast('导出失败'); }
  }

  /* ---------------- 表格操作 ---------------- */
  function bindTables() {
    var projBody = el('siot-proj-rows');
    if (projBody) projBody.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[data-act]') : null;
      if (!a) return;
      var tr = a.closest('tr');
      var id = tr && tr.getAttribute('data-proj');
      if (!id) return;
      var act = a.getAttribute('data-act');
      if (act === 'devices') {
        showTab('devices');
        if (el('siot-dev-proj')) el('siot-dev-proj').value = id;
        if (el('siot-dev-q')) el('siot-dev-q').value = '';
        renderDevices();
      } else if (act === 'copy') {
        var t = a.getAttribute('data-topic') || id;
        try {
          if (global.navigator && navigator.clipboard) navigator.clipboard.writeText(t);
        } catch (err) { }
        ZKB.toast && ZKB.toast('已复制主题「' + t + '」');
      } else if (act === 'note') {
        var cfg = get(), p = findProj(cfg, id);
        askNote('项目备注 · ' + id, '给项目写一句备注，方便区分不同课堂/场景。', (p && p.note) || '',
          function (v) {
            saveCfg(function (c) { var pp = findProj(c, id); if (pp) pp.note = v; });
            renderProjects();
            ZKB.toast && ZKB.toast('备注已保存');
          });
      } else if (act === 'del') {
        if (global.confirm && !global.confirm('删除项目「' + id + '」？其下设备与消息也会一起删除。')) return;
        saveCfg(function (c) {
          c.projects = c.projects.filter(function (x) { return x.id !== id; });
        });
        renderProjects();
        ZKB.toast && ZKB.toast('已删除项目「' + id + '」');
      }
    });

    var devBody = el('siot-dev-rows');
    if (devBody) devBody.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[data-act]') : null;
      if (!a) return;
      var tr = a.closest('tr');
      var proj = tr && tr.getAttribute('data-proj');
      var dev = tr && tr.getAttribute('data-dev');
      if (!proj || !dev) return;
      var act = a.getAttribute('data-act');
      if (act === 'msgs') {
        openMonitor(proj, dev);
      } else if (act === 'clear') {
        saveCfg(function (c) {
          var pp = findProj(c, proj), dd = findDev(pp, dev);
          if (dd) dd.msgs = [];
        });
        if (mon.open) renderMonitor();
        ZKB.toast && ZKB.toast('已清空「' + proj + '/' + dev + '」的消息');
      } else if (act === 'deldev') {
        if (global.confirm && !global.confirm('删除设备「' + proj + '/' + dev + '」？')) return;
        saveCfg(function (c) {
          var pp = findProj(c, proj);
          if (pp) pp.devices = pp.devices.filter(function (d) { return d.name !== dev; });
        });
        renderDevices();
        ZKB.toast && ZKB.toast('已删除设备「' + dev + '」');
      } else if (act === 'note') {
        var cfg2 = get(), p2 = findProj(cfg2, proj), d2 = findDev(p2, dev);
        askNote('设备备注 · ' + dev, '给设备写一句备注，例如安装位置或负责人。', (d2 && d2.note) || '',
          function (v) {
            saveCfg(function (c) {
              var pp = findProj(c, proj), dd = findDev(pp, dev);
              if (dd) dd.note = v;
            });
            renderDevices();
            ZKB.toast && ZKB.toast('备注已保存');
          });
      }
    });
  }

  /* ---------------- 打开 / 关闭 ---------------- */
  function open(tab) {
    renderLogin();
    refreshTopicSelect();
    var want = tab || activeTab || 'login';
    if (want !== 'login' && !get().loggedIn) want = 'login';
    showTab(want);
    /* 已登录时点顶栏按钮直接回到项目管理，而不是停在登录页 */
    if (get().loggedIn && want === 'login') showView('projects');
    var mask = el('siot-mask');
    if (mask) mask.classList.remove('hidden');
    applyWindowPrefs();
  }
  function close() {
    stopAuto();
    var mask = el('siot-mask');
    if (mask) mask.classList.add('hidden');
    closeIotModal();
  }
  function save() {
    var u = (el('siot-user') && el('siot-user').value || '').trim();
    var sv = (el('siot-server') && el('siot-server').value || '').trim();
    var cid = (el('siot-client') && el('siot-client').value || '').trim();
    saveCfg(function (c) {
      if (u) c.user = u;
      if (sv) c.server = sv;
      if (cid) c.clientId = cid;
      var pw = el('siot-pwd');
      if (pw && pw.value) c.pwd = pw.value;
    });
    close();
    ZKB.toast && ZKB.toast('SIoT 设置已保存');
  }

  function init() {
    var btn = el('btn-siot');
    if (btn) btn.addEventListener('click', function () { open(); });
    $$('.siot-tab').forEach(function (t) {
      t.addEventListener('click', function () {
        var name = t.getAttribute('data-tab');
        if (!requireLogin(name)) return;
        showTab(name);
      });
    });
    var x = el('siot-close');
    if (x) x.addEventListener('click', close);
    var mask = el('siot-mask');
    if (mask) mask.addEventListener('click', function (e) { if (e.target === mask) close(); });

    /* 第七十五轮：复制网盘提取码（权限被拒时退回 selection + execCommand） */
    var cp = el('siot-code-copy');
    if (cp) cp.addEventListener('click', function () {
      var code = (el('siot-code') || {}).textContent || 'vt7h';
      function fallback() {
        try {
          var ta = document.createElement('textarea');
          ta.value = code;
          ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          document.execCommand && document.execCommand('copy');
          document.body.removeChild(ta);
        } catch (e) { }
        ZKB.toast && ZKB.toast('提取码：' + code);
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          /* 不 await：writeText 在无用户授权时返回 rejected Promise，
             必须挂 catch，否则会变成未捕获的 pageerror */
          navigator.clipboard.writeText(code).then(function () {
            ZKB.toast && ZKB.toast('提取码已复制：' + code);
          }).catch(fallback);
        } else fallback();
      } catch (e) { fallback(); }
    });

    var li = el('siot-login'); if (li) li.addEventListener('click', login);
    var lo = el('siot-logout'); if (lo) lo.addEventListener('click', logout);

    var ap = el('siot-add-proj');
    if (ap) ap.addEventListener('click', function () {
      addProject(el('siot-new-proj') && el('siot-new-proj').value);
      if (el('siot-new-proj')) el('siot-new-proj').value = '';
    });
    var adv = el('siot-add-dev');
    if (adv) adv.addEventListener('click', function () {
      addDevice(el('siot-new-dev-proj') && el('siot-new-dev-proj').value,
        el('siot-new-dev') && el('siot-new-dev').value);
      if (el('siot-new-dev')) el('siot-new-dev').value = '';
    });
    var ps = el('siot-proj-search'); if (ps) ps.addEventListener('click', renderProjects);
    var ds = el('siot-dev-search'); if (ds) ds.addEventListener('click', renderDevices);
    var pq = el('siot-proj-q');
    if (pq) pq.addEventListener('keydown', function (e) { if (e.key === 'Enter') renderProjects(); });
    var dq = el('siot-dev-q');
    if (dq) dq.addEventListener('keydown', function (e) { if (e.key === 'Enter') renderDevices(); });

    var sb = el('siot-send');
    if (sb) sb.addEventListener('click', sendMessage);
    var sref = el('siot-send-refresh');
    if (sref) sref.addEventListener('click', function () {
      refreshTopicSelect();
      ZKB.toast && ZKB.toast('主题列表已更新');
    });

    /* 备注弹窗 */
    var nok = el('siot-note-ok'); if (nok) nok.addEventListener('click', saveNote);
    var nca = el('siot-note-cancel'); if (nca) nca.addEventListener('click', closeNote);
    var ncl = el('siot-note-close'); if (ncl) ncl.addEventListener('click', closeNote);
    var nmask = el('siot-note-mask');
    if (nmask) {
      nmask.addEventListener('click', function (e) { if (e.target === nmask) closeNote(); });
    }
    var nin = el('siot-note-input');
    if (nin) nin.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') saveNote();
      if (e.key === 'Escape') closeNote();
    });

    /* 消息监控 */
    var back = el('siot-mon-back'); if (back) back.addEventListener('click', closeMonitor);
    var mq = el('siot-mon-query');
    if (mq) mq.addEventListener('click', function () { renderMonitor(); ZKB.toast && ZKB.toast('已刷新'); });
    var me = el('siot-mon-export'); if (me) me.addEventListener('click', exportMsgs);
    var mc = el('siot-mon-chart-btn');
    if (mc) mc.addEventListener('click', function () {
      mon.chart = !mon.chart;
      renderMonitor();
    });
    var ma = el('siot-mon-auto');
    if (ma) ma.addEventListener('change', function () {
      mon.auto = !!ma.checked;
      if (mon.auto) startAuto(); else stopAuto();
    });
    var ms = el('siot-mon-send');
    if (ms) ms.addEventListener('click', function () {
      var msg = el('siot-mon-msg') && el('siot-mon-msg').value;
      if (sendTo(mon.topic, msg, el('siot-sendlog'))) {
        if (el('siot-mon-msg')) el('siot-mon-msg').value = '';
        renderMonitor();
      }
    });
    var mmsg = el('siot-mon-msg');
    if (mmsg) mmsg.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); ms && ms.click(); }
    });

    bindTables();
    renderLogin();
    refreshTopicSelect();
    /* 第八十轮：新悬浮窗 UI（拖拽 / 置顶 / 项目·主题·设备） */
    initIotUI();
  }

  /* ============================================================
   * 第八十轮：掌控IOT 悬浮窗口 + 项目管理 / 主题 / 设备 全新界面
   * ------------------------------------------------------------
   *  视图：login → projects → topics → detail / devices
   *  悬浮：标题栏可拖动、位置记忆、默认置顶、可收起
   *  数据：projects[].topics[]（主题 + 消息）、projects[].devices[]（凭据）
   * ============================================================ */
  var iot = {
    view: 'login', proj: '', topic: '',
    pinned: true, minimized: false, auto: true,
    timer: 0, pos: null, drag: null
  };
  var CRUMB = {
    login: '登录', projects: '项目管理', topics: '项目管理 » 主题管理',
    detail: '项目管理 » 主题管理 » 主题详情', devices: '项目管理 » 设备管理'
  };
  function iotToast(s) { try { ZKB.toast && ZKB.toast(s); } catch (e) { } }
  function findTopic(p, id) {
    return ((p && p.topics) || []).filter(function (t) { return t.id === id; })[0] || null;
  }
  /* 主题名自动生成（10 位混合串，形似掌控IOT 网页：42ff7mkOQj） */
  function newTopicId() { return '42ff7' + randId(5); }

  function copyDone(label) { iotToast('已复制' + (label ? '「' + label + '」' : '')); }
  function fallbackCopy(text, label) {
    try {
      var ta = document.createElement('textarea');
      ta.value = String(text); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { }
    copyDone(label);
  }
  function copyText(text, label) {
    try {
      if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
        /* 必须 catch：无授权时 writeText 返回 rejected Promise */
        navigator.clipboard.writeText(String(text)).then(function () { copyDone(label); })
          .catch(function () { fallbackCopy(text, label); });
        return;
      }
    } catch (e) { }
    fallbackCopy(text, label);
  }

  function crumbHTML() {
    var parts = Array.prototype.slice.call(arguments);
    return '<div class="iot-breadcrumb">' + parts.map(function (x, i) {
      var last = i === parts.length - 1;
      return (i ? ' <span>»</span> ' : '') + (last ? esc(x) : '<b>' + esc(x) + '</b>');
    }).join('') + '</div>';
  }

  function updateIotHead() {
    var cfg = get();
    var who = el('siot-who');
    if (who) who.textContent = cfg.loggedIn ? (cfg.user + ' 已登陆') : '未登陆';
    var cr = el('iot-crumb');
    if (cr) cr.textContent = CRUMB[iot.view] || '项目管理';
    var pin = el('iot-pin');
    if (pin) pin.classList.toggle('on', iot.pinned);
    /* 第八十一轮：顶部导航条跟随当前视图高亮 */
    $$('.iot-nav-item').forEach(function (b) {
      var n = b.getAttribute('data-iot-nav');
      b.classList.toggle('active', n === iot.view || (n === 'topics' && iot.view === 'detail'));
    });
  }

  function showView(name, proj, topic) {
    if (['login', 'projects', 'topics', 'detail', 'devices'].indexOf(name) < 0) name = 'projects';
    /* 登录门禁：未登录一律停在登录页 */
    if (name !== 'login' && !get().loggedIn) name = 'login';
    if (proj != null) iot.proj = proj;
    if (topic != null) iot.topic = topic;
    iot.view = name;
    $$('.iot-view').forEach(function (v) {
      v.classList.toggle('active', v.getAttribute('data-iot-view') === name);
    });
    updateIotHead();
    if (name === 'projects') renderIotProjects();
    else if (name === 'topics') renderIotTopics();
    else if (name === 'detail') renderIotDetail();
    else if (name === 'devices') renderIotDevices();
    if (name === 'detail') startIotAuto(); else stopIotAuto();
  }

  /* ---------------- ① 项目管理 ---------------- */
  function renderIotProjects() {
    var box = el('iot-view-projects');
    if (!box) return;
    var cfg = get();
    var cards = cfg.projects.map(function (p) {
      return '<div class="iot-proj-card" data-proj="' + esc(p.id) + '">' +
        '<button type="button" class="iot-proj-del" data-act="del-proj" title="删除项目">×</button>' +
        '<div class="iot-proj-name">' + esc(p.id) + '</div>' +
        '<div class="iot-proj-type">MQTT</div>' +
        '<div class="iot-proj-row"><span>主题：' + ((p.topics || []).length) + '个</span>' +
        '<button type="button" class="iot-mini-btn" data-act="topics">查看</button></div>' +
        '<div class="iot-proj-row"><span>设备：' + p.devices.length + '个</span>' +
        '<button type="button" class="iot-mini-btn" data-act="devices">查看</button></div>' +
        '</div>';
    }).join('');
    box.innerHTML = '<div class="iot-page-title">项目管理</div>' +
      '<button type="button" class="iot-add-card" data-act="add-proj">' +
      '<span class="iot-plus">＋</span><span>添加项目</span></button>' +
      '<div class="iot-proj-grid">' +
      (cards || '<div class="iot-empty">还没有项目，点上方「添加项目」新建一个</div>') +
      '</div>';
  }

  /* ---------------- ② 主题管理 ---------------- */
  function renderIotTopics() {
    var box = el('iot-view-topics');
    if (!box) return;
    var cfg = get(), p = findProj(cfg, iot.proj) || cfg.projects[0];
    if (!p) { box.innerHTML = '<div class="iot-empty">请先新建项目</div>'; return; }
    iot.proj = p.id;
    var rows = (p.topics || []).map(function (t) {
      return '<tr data-topic="' + esc(t.id) + '">' +
        '<td>' + esc(p.id) + '</td>' +
        '<td><span class="iot-mono">' + esc(t.id) + '</span>' +
        '<button type="button" class="iot-copy" data-act="copy" data-val="' + esc(t.id) +
        '" title="复制主题名称">⧉</button></td>' +
        '<td>' + (t.msgs || []).length + '/1000</td>' +
        '<td>' + (esc(t.note) || '—') +
        '<button type="button" class="iot-copy" data-act="edit-note" title="编辑备注">✎</button></td>' +
        '<td>' +
        '<button type="button" class="iot-link" data-act="detail">查看详情</button>' +
        '<button type="button" class="iot-link" data-act="clear-data">清空数据</button>' +
        '<button type="button" class="iot-link danger" data-act="del-topic">删 除</button>' +
        '</td></tr>';
    }).join('');
    box.innerHTML = crumbHTML('项目管理', p.id) +
      '<div class="iot-page-title">' + esc(p.id) + '</div>' +
      '<div class="iot-redtabs">' +
      '<button type="button" class="iot-redtab active" data-act="tab-topics">主题管理</button>' +
      '<button type="button" class="iot-redtab" data-act="tab-devices">设备管理</button></div>' +
      '<div class="iot-tablewrap"><table class="iot-table"><thead><tr>' +
      '<th>项目名称</th><th>主题名称</th><th>使用情况</th><th>备注</th><th>操作</th>' +
      '</tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="iot-empty">暂无主题，点下方「添加主题」自动生成</td></tr>') +
      '</tbody></table></div>' +
      '<button type="button" class="iot-add-row" data-act="add-topic">＋ 添加主题</button>' +
      '<div class="iot-pager"><button type="button">‹</button><b>1</b>' +
      '<button type="button">›</button><span>10 条/页</span></div>';
  }

  /* ---------------- ③ 主题详情：折线图 / 柱状图 / 数据表 ---------------- */
  function chartValues(msgs) {
    var vals = (msgs || []).map(function (m) {
      var n = Number(String(m.m == null ? '' : m.m).replace(/[^\d.\-]/g, ''));
      return isFinite(n) ? n : 0;
    });
    return vals.length ? vals.slice(-12) : [0];
  }
  function chartFrame(vals) {
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    if (!isFinite(max) || !isFinite(min)) { max = 1; min = 0; }
    if (max === min) max = min + 1;
    return { max: max, min: min };
  }
  function lineChartSVG(msgs) {
    var vals = chartValues(msgs), f = chartFrame(vals);
    var W = 320, H = 196, pl = 36, pr = 12, pt = 24, pb = 24;
    var iw = W - pl - pr, ih = H - pt - pb;
    var pts = vals.map(function (v, i) {
      var x = pl + (vals.length === 1 ? iw / 2 : i * iw / (vals.length - 1));
      var y = pt + ih - (v - f.min) / (f.max - f.min) * ih;
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ',' + p[1]; }).join(' ');
    var area = line + ' L' + pts[pts.length - 1][0] + ',' + (pt + ih) +
      ' L' + pts[0][0] + ',' + (pt + ih) + ' Z';
    var grid = '', i;
    for (i = 0; i <= 3; i++) {
      var gy = pt + ih * i / 3;
      var gv = Math.round((f.max - (f.max - f.min) * i / 3) * 10) / 10;
      grid += '<line x1="' + pl + '" y1="' + gy + '" x2="' + (W - pr) + '" y2="' + gy +
        '" stroke="rgba(120,70,80,.16)" stroke-width="1"/>' +
        '<text x="' + (pl - 5) + '" y="' + (gy + 3) + '" font-size="9" fill="#9c7480" ' +
        'text-anchor="end">' + gv + '</text>';
    }
    var dots = pts.map(function (p) {
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.7" fill="#fff" ' +
        'stroke="#d8455c" stroke-width="1.6"/>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + grid +
      '<path d="' + area + '" fill="rgba(216,69,92,.14)"/>' +
      '<path d="' + line + '" fill="none" stroke="#d8455c" stroke-width="2.2" ' +
      'stroke-linejoin="round" stroke-linecap="round"/>' + dots + '</svg>';
  }
  function barChartSVG(msgs) {
    var vals = chartValues(msgs), f = chartFrame(vals);
    var W = 320, H = 196, pl = 36, pr = 12, pt = 24, pb = 24;
    var iw = W - pl - pr, ih = H - pt - pb;
    var step = iw / Math.max(1, vals.length), bw = Math.max(4, Math.min(26, step * 0.62));
    var grid = '', i;
    for (i = 0; i <= 3; i++) {
      var gy = pt + ih * i / 3;
      var gv = Math.round((f.max - (f.max - f.min) * i / 3) * 10) / 10;
      grid += '<line x1="' + pl + '" y1="' + gy + '" x2="' + (W - pr) + '" y2="' + gy +
        '" stroke="rgba(50,100,150,.16)" stroke-width="1"/>' +
        '<text x="' + (pl - 5) + '" y="' + (gy + 3) + '" font-size="9" fill="#5c85a8" ' +
        'text-anchor="end">' + gv + '</text>';
    }
    var bars = vals.map(function (v, k) {
      var h = Math.max(2, (v - f.min) / (f.max - f.min) * ih);
      var x = pl + k * step + (step - bw) / 2;
      return '<rect x="' + Math.round(x * 10) / 10 + '" y="' + Math.round((pt + ih - h) * 10) / 10 +
        '" width="' + bw + '" height="' + Math.round(h * 10) / 10 +
        '" rx="2" fill="#3f9be0" opacity=".88"/>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + grid + bars + '</svg>';
  }

  /* 第八十一轮：数值/文本两种数据类型；文本只显示数据表 */
  function chartBlock(kind, label, svg, id) {
    return '<div class="iot-chart ' + kind + '" id="' + id + '" data-chart="' + kind + '">' +
      '<span class="iot-chart-label">' + label + '</span>' +
      '<div class="iot-chart-menu-wrap" data-act="chart-menu"><span class="iot-chart-menu">☰</span>' +
      '<div class="iot-chart-dropdown hidden">' +
      '<button type="button" data-act="chart-full">全屏</button>' +
      '<button type="button" data-act="chart-print">打印图表</button>' +
      '<button type="button" data-act="chart-png">下载 PNG 图片</button>' +
      '<button type="button" data-act="chart-jpeg">下载 JPEG 图片</button>' +
      '<button type="button" data-act="chart-pdf">下载 PDF 文档</button>' +
      '<button type="button" data-act="chart-svg">下载 SVG 矢量图</button>' +
      '</div></div>' + svg + '</div>';
  }
  function renderIotDetail() {
    var box = el('iot-view-detail');
    if (!box) return;
    var cfg = get(), p = findProj(cfg, iot.proj), t = findTopic(p, iot.topic);
    if (!p || !t) { showView('topics', iot.proj); return; }
    var isText = t.dataType === 'text';
    var all = (t.msgs || []).slice();
    var devs = [];
    all.forEach(function (m) {
      var d = m.dev || '本地仿真';
      if (devs.indexOf(d) < 0) devs.push(d);
    });
    var df = iot.devFilter || 'all';
    if (df !== 'all' && devs.indexOf(df) < 0) df = iot.devFilter = 'all';
    var msgs = (df === 'all' ? all : all.filter(function (m) {
      return (m.dev || '本地仿真') === df;
    })).slice(-40);
    var rows = msgs.slice().reverse().map(function (m) {
      return '<tr><td>' + esc(m.dev || '本地仿真') + '</td><td>' + fmtTime(m.t) +
        '</td><td>' + esc(m.m) + '</td></tr>';
    }).join('');
    box.innerHTML = crumbHTML('项目管理', '主题管理', '主题详情') +
      '<div class="iot-detail-bar">' +
      '<span class="iot-k">项目名称</span><span class="iot-v">' + esc(p.id) + '</span>' +
      '<span class="iot-k">主题名称</span><span class="iot-v iot-mono">' + esc(t.id) + '</span>' +
      '<span class="iot-k">使用情况</span><span class="iot-v">' + (t.msgs || []).length + '/1000</span>' +
      '<span class="iot-hsp"></span>' +
      '<button type="button" class="iot-link" data-act="clear-data">清空数据</button>' +
      '<button type="button" class="iot-link" data-act="ai">AI分析</button></div>' +
      '<div class="iot-sendrow">' +
      '<input type="text" id="iot-detail-msg" placeholder="输入内容…">' +
      '<button type="button" class="iot-send-btn" data-act="send-topic">▶ 发送</button>' +
      '<label class="iot-auto">自动更新：<span class="iot-switch ' + (iot.auto ? 'on' : '') +
      '" data-act="auto"></span></label>' +
      '<span class="iot-hsp"></span>' +
      '<label class="iot-auto">数据类型 <select id="iot-data-type">' +
      '<option value="number"' + (isText ? '' : ' selected') + '>数值</option>' +
      '<option value="text"' + (isText ? ' selected' : '') + '>文本</option></select></label>' +
      '<label class="iot-auto">选择设备 <select id="iot-dev-filter">' +
      '<option value="all"' + (df === 'all' ? ' selected' : '') + '>全部</option>' +
      devs.map(function (d) {
        return '<option value="' + esc(d) + '"' + (df === d ? ' selected' : '') + '>' + esc(d) + '</option>';
      }).join('') + '</select></label>' +
      '<button type="button" class="iot-send-btn" data-act="refresh">刷 新</button>' +
      '<button type="button" class="iot-link" data-act="download">下载数据</button>' +
      '<button type="button" class="iot-link" data-act="back-topics">‹ 返回主题管理</button></div>' +
      (isText ? '' : '<div class="iot-charts">' +
        chartBlock('line', '折线图', lineChartSVG(msgs), 'iot-line-chart') +
        chartBlock('bar', '柱状图', barChartSVG(msgs), 'iot-bar-chart') + '</div>') +
      '<div class="iot-data-title">消息数据</div>' +
      '<div class="iot-data-table"><table><thead><tr><th>设备ID</th><th>日期</th><th>数据</th>' +
      '</tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="iot-empty">暂无数据，发一条消息试试</td></tr>') +
      '</tbody></table></div>';
  }

  /* 图表右上角菜单：全屏 / 打印 / 下载 PNG·JPEG·PDF·SVG */
  function triggerDownload(href, name) {
    try {
      var a = document.createElement('a');
      a.href = href; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { }
  }
  function downloadText(text, name, mime) {
    try {
      var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      triggerDownload(URL.createObjectURL(blob), name);
    } catch (e) { iotToast('当前浏览器不支持下载'); }
  }
  function chartAction(act, node) {
    var box = node.closest ? node.closest('.iot-chart') : null;
    if (!box) return;
    var svg = box.querySelector('svg');
    if (act === 'chart-full') {
      box.classList.toggle('iot-fullscreen');
      iotToast(box.classList.contains('iot-fullscreen') ? '已全屏显示，再次点击可退出' : '已退出全屏');
      return;
    }
    var dd = box.querySelector('.iot-chart-dropdown');
    if (dd) dd.classList.add('hidden');
    if (act === 'chart-print' || act === 'chart-pdf') {
      if (act === 'chart-pdf') iotToast('在打印对话框里选择「另存为 PDF」即可');
      try { if (global.print) global.print(); } catch (e) { }
      return;
    }
    if (!svg) return;
    var svgText = '';
    try { svgText = new global.XMLSerializer().serializeToString(svg); } catch (e) {
      iotToast('当前环境不支持图表导出'); return;
    }
    if (act === 'chart-svg') {
      downloadText(svgText, iot.topic + '_' + (box.getAttribute('data-chart') || 'chart') + '.svg',
        'image/svg+xml;charset=utf-8');
      iotToast('SVG 矢量图已保存');
      return;
    }
    if (act === 'chart-png' || act === 'chart-jpeg') {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = 960; canvas.height = 580;
        var ctx = canvas.getContext('2d');
        if (!ctx) { iotToast('当前环境不支持图片导出，请用 SVG 矢量图'); return; }
        var img = new global.Image();
        img.onload = function () {
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          triggerDownload(canvas.toDataURL(act === 'chart-png' ? 'image/png' : 'image/jpeg', 0.92),
            iot.topic + '_' + (box.getAttribute('data-chart') || 'chart') +
            (act === 'chart-png' ? '.png' : '.jpg'));
          iotToast('图片已保存');
        };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
      } catch (e) { iotToast('当前环境不支持图片导出，请用 SVG 矢量图'); }
    }
  }

  /* ---------------- ④ 设备管理 ---------------- */
  function renderIotDevices() {
    var box = el('iot-view-devices');
    if (!box) return;
    var cfg = get(), p = findProj(cfg, iot.proj) || cfg.projects[0];
    if (!p) { box.innerHTML = '<div class="iot-empty">请先新建项目</div>'; return; }
    iot.proj = p.id;
    var rows = p.devices.map(function (d) {
      return '<tr data-dev="' + esc(d.name) + '">' +
        '<td>' + esc(d.name) + '</td>' +
        '<td><span class="iot-mono">' + esc(d.clientId) + '</span>' +
        '<button type="button" class="iot-copy" data-act="copy" data-val="' + esc(d.clientId) + '">⧉</button></td>' +
        '<td class="iot-dev-cred">user: <code>' + esc(d.user) + '</code>' +
        '<button type="button" class="iot-copy" data-act="copy" data-val="' + esc(d.user) + '">⧉</button><br>' +
        'password: <code>' + esc(d.password) + '</code>' +
        '<button type="button" class="iot-copy" data-act="copy" data-val="' + esc(d.password) + '">⧉</button></td>' +
        '<td><span class="iot-online' + (d.online ? ' on' : '') + '"></span></td>' +
        '<td class="iot-rule">特定消息：' + (esc(d.specificMsg) || '未设置') + '<br>' +
        '预定义消息：' + (esc(d.presetMsg) || '未设置') + '<br>' +
        '下发主题数：' + ((d.topics || []).length) + '个</td>' +
        '<td><button type="button" class="iot-link" data-act="edit-dev" title="编辑设备">✎</button> ' +
        '<button type="button" class="iot-link danger" data-act="del-dev">删 除</button></td></tr>';
    }).join('');
    box.innerHTML = crumbHTML('项目管理', p.id) +
      '<div class="iot-page-title">' + esc(p.id) + '</div>' +
      '<div class="iot-redtabs">' +
      '<button type="button" class="iot-redtab" data-act="tab-topics">主题管理</button>' +
      '<button type="button" class="iot-redtab active" data-act="tab-devices">设备管理</button></div>' +
      '<div class="iot-tablewrap"><table class="iot-table"><thead><tr>' +
      '<th>设备名称</th><th>client_id</th><th>User/Password</th><th>是否在线</th>' +
      '<th>触发规则</th><th>操作</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="iot-empty">暂无数据，点下方「添加设备」自动生成凭据</td></tr>') +
      '</tbody></table></div>' +
      '<button type="button" class="iot-add-row" data-act="add-dev">＋ 添加设备</button>';
  }

  /* ---------------- 数据操作 ---------------- */
  function addIotProject(name) {
    name = String(name || '').trim();
    if (!name) { iotToast('请输入项目名称'); return; }
    if (findProj(get(), name)) { iotToast('项目「' + name + '」已存在'); return; }
    saveCfg(function (c) { c.projects.push({ id: name, note: '', topics: [], devices: [] }); });
    renderIotProjects();
    iotToast('已添加项目「' + name + '」');
  }
  function addIotTopic(proj, note) {
    var id = newTopicId();
    saveCfg(function (c) {
      /* 同一项目下新增主题，项目名称始终不变 */
      var p = findProj(c, proj);
      if (p) {
        p.topics = p.topics || [];
        p.topics.push({ id: id, note: String(note || '').trim(), dataType: 'number', msgs: [] });
      }
    });
    iot.proj = proj;
    renderIotTopics();
    iotToast('已自动生成主题「' + id + '」');
    return id;
  }
  function addIotDevice(proj, name) {
    name = String(name || '').trim();
    if (!name) { iotToast('请输入设备名称'); return; }
    var p0 = findProj(get(), proj);
    if (p0 && findDev(p0, name)) { iotToast('设备「' + name + '」已存在'); return; }
    var cid = randId(10), usr = randId(10), pwd = randId(10);
    saveCfg(function (c) {
      var p = findProj(c, proj);
      if (p) p.devices.push({
        name: name, note: '', msgs: [],
        clientId: cid, user: usr, password: pwd, online: false
      });
    });
    renderIotDevices();
    iotToast('已添加设备「' + name + '」，client_id / User / Password 已自动生成');
    return { clientId: cid, user: usr, password: pwd };
  }
  function deleteIotProject(proj) {
    saveCfg(function (c) { c.projects = c.projects.filter(function (x) { return x.id !== proj; }); });
    renderIotProjects();
    iotToast('已删除项目「' + proj + '」');
  }
  function deleteIotTopic(proj, tid) {
    saveCfg(function (c) {
      var p = findProj(c, proj);
      if (p) p.topics = (p.topics || []).filter(function (t) { return t.id !== tid; });
    });
    renderIotTopics();
    iotToast('已删除主题「' + tid + '」');
  }
  function clearTopicData(proj, tid) {
    saveCfg(function (c) {
      var t = findTopic(findProj(c, proj), tid);
      if (t) t.msgs = [];
    });
    if (iot.view === 'detail') renderIotDetail(); else renderIotTopics();
    iotToast('已清空主题「' + tid + '」的所有数据');
  }
  function deleteIotDeviceByName(proj, name) {
    saveCfg(function (c) {
      var p = findProj(c, proj);
      if (p) p.devices = p.devices.filter(function (d) { return d.name !== name; });
    });
    renderIotDevices();
    iotToast('已删除设备「' + name + '」');
  }
  /* 第八十一轮：设备管理「编辑」弹窗 —— 特定消息 / 预定义消息 / 下发主题 */
  var devEditCtx = null;
  function openDevEdit(proj, name) {
    var p = findProj(get(), proj), d = findDev(p, name);
    if (!d) return;
    devEditCtx = { proj: proj, name: name };
    var tip = el('iot-dev-edit-tip');
    if (tip) tip.textContent = '项目：' + proj + '　设备：' + name;
    var s = el('iot-dev-specific'), pre = el('iot-dev-preset');
    if (s) s.value = d.specificMsg || '';
    if (pre) pre.value = d.presetMsg || '';
    var box = el('iot-dev-topics');
    if (box) {
      box.innerHTML = (p.topics || []).map(function (t) {
        var on = (d.topics || []).indexOf(t.id) >= 0;
        var label = t.note || t.id;   /* 备注即课堂上给主题起的名字，如「灯光」 */
        return '<button type="button" class="iot-topic-pick-btn' + (on ? ' on' : '') +
          '" data-topic="' + esc(t.id) + '" title="' + esc(t.id) + '">' + esc(label) + '</button>';
      }).join('') || '<span class="iot-empty">该项目还没有主题，请先添加主题</span>';
    }
    var mask = el('iot-dev-edit-mask');
    if (mask) mask.classList.remove('hidden');
  }
  function closeDevEdit() {
    var m = el('iot-dev-edit-mask');
    if (m) m.classList.add('hidden');
    devEditCtx = null;
  }
  function saveDevEdit() {
    if (!devEditCtx) return;
    var ctx = devEditCtx;
    var s = (el('iot-dev-specific') || {}).value || '';
    var pre = (el('iot-dev-preset') || {}).value || '';
    var picks = $$('#iot-dev-topics .iot-topic-pick-btn.on').map(function (b) {
      return b.getAttribute('data-topic');
    });
    saveCfg(function (c) {
      var d = findDev(findProj(c, ctx.proj), ctx.name);
      if (d) {
        d.specificMsg = String(s).trim();
        d.presetMsg = String(pre).trim();
        d.topics = picks;
      }
    });
    closeDevEdit();
    renderIotDevices();
    iotToast('设备设置已保存');
  }
  function renameIotDevice(proj, name, newName) {
    newName = String(newName || '').trim();
    if (!newName) return;
    saveCfg(function (c) {
      var d = findDev(findProj(c, proj), name);
      if (d) d.name = newName;
    });
    renderIotDevices();
  }
  function setTopicNote(proj, tid, note) {
    saveCfg(function (c) {
      var t = findTopic(findProj(c, proj), tid);
      if (t) t.note = note;
    });
    renderIotTopics();
    iotToast('备注已保存');
  }
  function sendIotTopic(tid, msg) {
    msg = String(msg == null ? '' : msg);
    if (!msg) { iotToast('请输入消息内容'); return false; }
    var cfg = get(), devId = cfg.clientId || 'zkb_class_01';
    if (!findTopic(findProj(cfg, iot.proj), tid)) return false;
    deliver(tid, msg);
    saveCfg(function (c) {
      var t = findTopic(findProj(c, iot.proj), tid);
      if (!t) return;
      t.msgs = t.msgs || [];
      t.msgs.push({ dev: devId, t: Date.now(), m: msg, dir: 'out' });
      if (t.msgs.length > 500) t.msgs = t.msgs.slice(-500);
    });
    renderIotDetail();
    iotToast('已发送到主题「' + tid + '」');
    return true;
  }
  /* 局域网 / 其它标签页发来的消息写进主题数据（同时段同内容不重复入库） */
  function recordTopicIncoming(topic, msg, via) {
    var cfg = get(), now = Date.now(), changed = false;
    cfg.projects.forEach(function (p) {
      (p.topics || []).forEach(function (t) {
        if (t.id !== String(topic)) return;
        var list = t.msgs || (t.msgs = []);
        var last = list[list.length - 1];
        if (last && String(last.m) === String(msg) && (now - (last.t || 0)) < 1500) return;
        list.push({
          dev: via === 'virtual' ? '局域网设备' : (via === 'real' ? '真实服务器' : '本地设备'),
          t: now, m: String(msg), dir: 'in'
        });
        if (list.length > 500) t.msgs = list.slice(-500);
        changed = true;
      });
    });
    if (changed) {
      set(cfg);
      if (iot.view === 'detail' && iot.topic === String(topic)) renderIotDetail();
    }
  }
  function downloadTopicData() {
    var t = findTopic(findProj(get(), iot.proj), iot.topic);
    var list = (t && t.msgs) || [];
    if (!list.length) { iotToast('没有可下载的数据'); return; }
    var csv = '\uFEFF设备ID,日期,数据\n' + list.map(function (m) {
      return [m.dev || '本地仿真', fmtTime(m.t), m.m].map(function (x) {
        return '"' + String(x).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');
    try {
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = iot.topic + '_数据_' + Date.now() + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      iotToast('已下载 ' + list.length + ' 条数据');
    } catch (e) { iotToast('下载失败'); }
  }
  function aiAnalyse() {
    var t = findTopic(findProj(get(), iot.proj), iot.topic);
    var list = (t && t.msgs) || [];
    var nums = chartValues(list).filter(function (v) { return v !== 0; });
    var avg = nums.length ? (nums.reduce(function (a, b) { return a + b; }, 0) / nums.length).toFixed(2) : '—';
    iotToast('本机分析：共 ' + list.length + ' 条消息，数值平均 ' + avg + '（完整 AI 分析见掌控IOT 在线版）');
  }

  function startIotAuto() {
    stopIotAuto();
    if (!iot.auto) return;
    iot.timer = setInterval(function () {
      if (iot.view !== 'detail') return;
      var mask = el('siot-mask');
      if (!mask || mask.classList.contains('hidden')) return;
      var t = findTopic(findProj(get(), iot.proj), iot.topic);
      if (t && (t.msgs || []).length !== iot._lastCount) { iot._lastCount = (t.msgs || []).length; renderIotDetail(); }
    }, 2000);
  }
  function stopIotAuto() {
    if (iot.timer) { clearInterval(iot.timer); iot.timer = 0; }
  }

  /* ---------------- 悬浮窗：拖动 / 置顶 / 收起 / 位置记忆 ---------------- */
  function loadPos() {
    try { return JSON.parse(global.localStorage.getItem(POS_KEY) || 'null'); } catch (e) { return null; }
  }
  function applyWindowPrefs() {
    var mask = el('siot-mask'), dlg = el('siot-dialog');
    if (!mask || !dlg) return;
    dlg.classList.toggle('iot-pinned', iot.pinned);
    dlg.classList.toggle('iot-minimized', iot.minimized);
    mask.style.zIndex = iot.pinned ? '2147483000' : '1200';
    var pos = iot.pos || loadPos();
    if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
      mask.style.left = Math.max(0, pos.left) + 'px';
      mask.style.top = Math.max(0, pos.top) + 'px';
      mask.style.right = 'auto';
      mask.style.bottom = 'auto';
    }
    /* 第八十一轮：窗口大小也可记忆 */
    var size = iot.size || loadSize();
    if (size && size.w > 300 && size.h > 200) {
      dlg.style.width = Math.min(size.w, global.innerWidth - 24) + 'px';
      dlg.style.height = Math.min(size.h, global.innerHeight - 24) + 'px';
    }
  }
  function loadSize() {
    try { return JSON.parse(global.localStorage.getItem(SIZE_KEY) || 'null'); } catch (e) { return null; }
  }
  /* 第八十一轮：拖拽右下角调整悬浮窗大小 */
  function initResize() {
    var dlg = el('siot-dialog'), handle = el('iot-resize');
    if (!dlg || !handle) return;
    var st = null;
    function begin(cx, cy) {
      var r = dlg.getBoundingClientRect ? dlg.getBoundingClientRect() : { width: 920, height: 660 };
      st = { sx: cx, sy: cy, w: r.width || 920, h: r.height || 660 };
    }
    function move(cx, cy) {
      if (!st) return;
      var w = Math.max(520, Math.min(global.innerWidth - 24, st.w + cx - st.sx));
      var h = Math.max(360, Math.min(global.innerHeight - 24, st.h + cy - st.sy));
      dlg.style.width = Math.round(w) + 'px';
      dlg.style.height = Math.round(h) + 'px';
      iot.size = { w: w, h: h };
    }
    function end() {
      if (!st) return;
      st = null;
      try { global.localStorage.setItem(SIZE_KEY, JSON.stringify(iot.size)); } catch (e) { }
    }
    handle.addEventListener('mousedown', function (e) {
      begin(e.clientX || 0, e.clientY || 0);
      if (e.stopPropagation) e.stopPropagation();
      if (e.preventDefault) e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) { move(e.clientX || 0, e.clientY || 0); });
    document.addEventListener('mouseup', end);
    handle.addEventListener('touchstart', function (e) {
      var t0 = e.touches && e.touches[0];
      if (t0) begin(t0.clientX, t0.clientY);
    }, { passive: true });
    handle.addEventListener('touchmove', function (e) {
      var t0 = e.touches && e.touches[0];
      if (t0) move(t0.clientX, t0.clientY);
    }, { passive: true });
    handle.addEventListener('touchend', end);
  }
  function initDrag() {
    var head = el('iot-head'), mask = el('siot-mask');
    if (!head || !mask) return;
    function begin(cx, cy) {
      var r = mask.getBoundingClientRect ? mask.getBoundingClientRect() : { left: 0, top: 0 };
      iot.drag = { sx: cx, sy: cy, lx: r.left, ly: r.top };
    }
    function move(cx, cy) {
      if (!iot.drag) return;
      var w = Math.min(mask.offsetWidth || 920, 320);
      var l = Math.max(0, Math.min(global.innerWidth - w, iot.drag.lx + cx - iot.drag.sx));
      var t = Math.max(0, Math.min(global.innerHeight - 46, iot.drag.ly + cy - iot.drag.sy));
      mask.style.left = l + 'px'; mask.style.top = t + 'px';
      mask.style.right = 'auto'; mask.style.bottom = 'auto';
      iot.pos = { left: l, top: t };
    }
    function end() {
      if (!iot.drag) return;
      iot.drag = null;
      try { global.localStorage.setItem(POS_KEY, JSON.stringify(iot.pos)); } catch (e) { }
    }
    head.addEventListener('mousedown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      begin(e.clientX || 0, e.clientY || 0);
      if (e.preventDefault) e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) { move(e.clientX || 0, e.clientY || 0); });
    document.addEventListener('mouseup', end);
    /* 触屏：单指拖动标题栏 */
    head.addEventListener('touchstart', function (e) {
      var t0 = e.touches && e.touches[0];
      if (!t0 || (e.target && e.target.closest && e.target.closest('button'))) return;
      begin(t0.clientX, t0.clientY);
    }, { passive: true });
    head.addEventListener('touchmove', function (e) {
      var t0 = e.touches && e.touches[0];
      if (!t0 || !iot.drag) return;
      move(t0.clientX, t0.clientY);
      if (e.preventDefault) e.preventDefault();
    }, { passive: false });
    head.addEventListener('touchend', end);
  }

  /* ---------------- 事件委托 ---------------- */
  function iotClick(e) {
    var node = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!node) return;
    var act = node.getAttribute('data-act');
    /* 图表菜单的六个操作独立处理 */
    if (act && act.indexOf('chart-') === 0) {
      if (act === 'chart-menu') {
        var dd0 = node.querySelector('.iot-chart-dropdown');
        var opening = dd0 && dd0.classList.contains('hidden');
        $$('.iot-chart-dropdown').forEach(function (d) { d.classList.add('hidden'); });
        if (dd0 && opening) dd0.classList.remove('hidden');
        return;
      }
      chartAction(act, node);
      return;
    }
    var card = node.closest ? node.closest('[data-proj]') : null;
    var row = node.closest ? node.closest('tr[data-topic], tr[data-dev]') : null;
    var proj = card ? card.getAttribute('data-proj') : iot.proj;
    var tid = row ? row.getAttribute('data-topic') : iot.topic;
    var devName = row ? row.getAttribute('data-dev') : null;
    var p = findProj(get(), proj), t = tid ? findTopic(p, tid) : null;

    if (act === 'add-proj') {
      openIotModal({ mode: 'input', title: '添加项目', tip: '给项目起个名字，例如「智慧教室」。',
        placeholder: '请输入项目名称！', onOk: addIotProject });
    } else if (act === 'del-proj') {
      askConfirm('删除项目', '确定删除项目(<span style="color:#e8281e">' + esc(proj) +
        '</span>)吗？<br>操作后不可恢复！', function () { deleteIotProject(proj); });
    } else if (act === 'topics') {
      showView('topics', proj);
    } else if (act === 'devices') {
      showView('devices', proj);
    } else if (act === 'tab-topics') {
      showView('topics', iot.proj);
    } else if (act === 'tab-devices') {
      showView('devices', iot.proj);
    } else if (act === 'copy') {
      copyText(node.getAttribute('data-val') || '', '');
    } else if (act === 'edit-note') {
      if (!t) return;
      askNote('编辑备注', '请填写主题备注！', t.note || '',
        function (v) { setTopicNote(proj, tid, v); });
    } else if (act === 'detail') {
      showView('detail', proj, tid);
    } else if (act === 'back-topics') {
      showView('topics', iot.proj);
    } else if (act === 'clear-data') {
      if (!t) return;
      askConfirm('清空数据', '确定清除主题(<span style="color:#e8281e">' + esc(tid) +
        '</span>)的所有数据吗？<br>操作后不可恢复！', function () { clearTopicData(proj, tid); });
    } else if (act === 'del-topic') {
      if (!t) return;
      askConfirm('删除主题', '确定删除主题(<span style="color:#e8281e">' + esc(tid) +
        '</span>)吗？<br>操作后不可恢复！', function () { deleteIotTopic(proj, tid); });
    } else if (act === 'add-topic') {
      /* 第八十一轮：点「＋添加主题」先弹窗填写主题备注 */
      openIotModal({
        mode: 'input', title: '添加主题',
        tip: '给主题写一句备注，方便区分不同课堂 / 场景（可留空）。',
        placeholder: '请填写主题备注！',
        onOk: function (v) { addIotTopic(proj, v); }
      });
    } else if (act === 'send-topic') {
      var inp = el('iot-detail-msg');
      if (inp && sendIotTopic(iot.topic, inp.value)) inp.value = '';
    } else if (act === 'auto') {
      iot.auto = !iot.auto;
      node.classList.toggle('on', iot.auto);
      if (iot.auto) startIotAuto(); else stopIotAuto();
    } else if (act === 'query' || act === 'refresh') {
      renderIotDetail(); iotToast('已刷新数据');
    } else if (act === 'download') {
      downloadTopicData();
    } else if (act === 'ai') {
      aiAnalyse();
    } else if (act === 'add-dev') {
      openIotModal({ mode: 'input', title: '添加设备', tip: '设备名称可自定义；确定后自动生成 client_id、User、Password。',
        placeholder: '请输入设备名称！', onOk: function (v) { addIotDevice(iot.proj, v); } });
    } else if (act === 'del-dev') {
      if (!devName) return;
      askConfirm('删除设备', '确定删除设备(<span style="color:#e8281e">' + esc(devName) +
        '</span>)吗？<br>操作后不可恢复！', function () { deleteIotDeviceByName(iot.proj, devName); });
    } else if (act === 'edit-dev') {
      if (!devName) return;
      openDevEdit(iot.proj, devName);
    }
  }

  function initIotUI() {
    initDrag();
    initResize();
    /* 第八十一轮：顶部导航条一键跳转 */
    var nav = el('iot-navbar');
    if (nav) nav.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-iot-nav]') : null;
      if (!b) return;
      var v = b.getAttribute('data-iot-nav');
      if ((v === 'topics' || v === 'devices') && !iot.proj) {
        var first = get().projects[0];
        if (first) iot.proj = first.id;
      }
      showView(v, iot.proj || undefined);
    });
    var pin = el('iot-pin');
    if (pin) pin.addEventListener('click', function () {
      iot.pinned = !iot.pinned;
      applyWindowPrefs();
      iotToast(iot.pinned ? '掌控IOT 已置顶显示' : '已取消置顶');
    });
    var min = el('iot-min');
    if (min) min.addEventListener('click', function () {
      iot.minimized = !iot.minimized;
      applyWindowPrefs();
      min.textContent = iot.minimized ? '▢' : '—';
    });
    var x = el('iot-close');
    if (x) x.addEventListener('click', close);
    /* 第八十一轮：设备编辑弹窗 */
    var devMask = el('iot-dev-edit-mask');
    if (devMask) devMask.addEventListener('click', function (e) {
      if (e.target === devMask) { closeDevEdit(); return; }
      var b = e.target && e.target.closest ? e.target.closest('.iot-topic-pick-btn') : null;
      if (b) b.classList.toggle('on');
    });
    var deOk = el('iot-dev-edit-ok'); if (deOk) deOk.addEventListener('click', saveDevEdit);
    var deCancel = el('iot-dev-edit-cancel');
    if (deCancel) deCancel.addEventListener('click', closeDevEdit);
    var main = el('iot-main');
    if (main) {
      main.addEventListener('click', iotClick);
      /* 第八十一轮：数据类型 / 设备筛选 */
      main.addEventListener('change', function (e) {
        var id = e.target && e.target.id;
        if (id === 'iot-data-type') {
          saveCfg(function (c) {
            var t = findTopic(findProj(c, iot.proj), iot.topic);
            if (t) t.dataType = e.target.value === 'text' ? 'text' : 'number';
          });
          renderIotDetail();
        } else if (id === 'iot-dev-filter') {
          iot.devFilter = e.target.value;
          renderIotDetail();
        }
      });
      main.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target && e.target.id === 'iot-detail-msg') {
          e.preventDefault();
          if (sendIotTopic(iot.topic, e.target.value)) e.target.value = '';
        }
      });
    }
    /* 同一局域网（BroadcastChannel / 真实服务器）来的消息写进主题数据 */
    if (ZKB.MqttBus && ZKB.MqttBus.onMessage && !ZKB.MqttBus._iotBound) {
      ZKB.MqttBus._iotBound = true;
      ZKB.MqttBus.onMessage(function (topic, msg, via) {
        recordTopicIncoming(topic, msg, via);
      });
    }
    showView(get().loggedIn ? 'projects' : 'login');
    applyWindowPrefs();
  }

  ZKB.SIoTConfig = {
    KEY: KEY, defaults: defaults, get: get, set: set,
    topics: topics, topicsOf: topicsOf, topicFor: topicFor,
    projects: function () { return get().projects; },
    addProject: addProject, addDevice: addDevice, pushMsg: pushMsg,
    recordIncoming: recordIncoming,
    deliver: deliver, sendMessage: sendMessage,
    open: open, close: close, save: save, init: init,
    showTab: function (t) { showTab(t); },
    activeTab: function () { return activeTab; },
    openMonitor: openMonitor, closeMonitor: closeMonitor,
    monitorState: function () {
      return { open: mon.open, topic: mon.topic, chart: mon.chart, auto: mon.auto };
    },
    _monMsgs: monMsgs,
    _chartSVG: chartSVG,
    askNote: askNote,
    openIotModal: openIotModal, askConfirm: askConfirm, closeIotModal: closeIotModal,
    refreshTopicSelect: refreshTopicSelect,
    refreshBlocks: refreshBlocks,
    /* 第八十轮：掌控IOT 新界面接口 */
    showView: showView,
    view: function () { return iot.view; },
    state: function () {
      return { view: iot.view, proj: iot.proj, topic: iot.topic,
        pinned: iot.pinned, minimized: iot.minimized, auto: iot.auto };
    },
    addIotProject: addIotProject,
    addIotTopic: addIotTopic,
    addIotDevice: addIotDevice,
    deleteIotTopic: deleteIotTopic,
    clearTopicData: clearTopicData,
    setTopicNote: setTopicNote,
    sendIotTopic: sendIotTopic,
    recordTopicIncoming: recordTopicIncoming,
    renderIotProjects: renderIotProjects,
    renderIotTopics: renderIotTopics,
    renderIotDetail: renderIotDetail,
    renderIotDevices: renderIotDevices,
    _newTopicId: newTopicId,
    _lineChartSVG: lineChartSVG,
    _barChartSVG: barChartSVG,
    initIotUI: initIotUI
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})(window);
