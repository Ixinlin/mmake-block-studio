/* ============================================================
 * siot-config.js —— 第七十四轮：SIoT 物联网项目设置（四页签 + 消息监控）
 *
 * 对齐 SIoT 网页端（参考资料 siot-readthedocs / SIoT-master）：
 *   ① SIoT       —— 帐号 siot / 密码 dfrobot 登陆，服务器 IP、客户端 ID
 *   ② 项目列表   —— 项目ID（主题第一级）+ 备注，可新建 / 删除 / 查看设备
 *   ③ 设备列表   —— 项目ID + 设备名（主题第二级），可查看消息 / 清空 / 删除
 *      └ 查看消息 → 消息监控：时间筛选、查询、导出 CSV、显示/隐藏图表、
 *        自动刷新、就地发送消息、Topic/消息/时间表格
 *   ④ 发送消息   —— 主题下拉（随项目/设备自动更新）+ 消息，直接投递给仿真
 *
 * 数据存 localStorage（zkb_siot_v1）。主题 = 项目ID/设备名。
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});
  var KEY = 'zkb_siot_v1';

  function defaults() {
    return {
      clientId: 'zkb_class_01',
      server: '127.0.0.1',
      user: 'siot',
      pwd: 'dfrobot',
      loggedIn: false,
      projects: [{
        id: 'DFRobot', note: '', devices: [{ name: 'Seifer', note: '', msgs: [] }]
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
          msgs: (Array.isArray(d && d.msgs) ? d.msgs : []).slice(-200)
        });
      });
      out.push({ id: id, note: String(p.note || ''), devices: devs });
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

  /* 所有可用主题：项目/设备 + 单级项目 + 兜底 my_topic */
  function topicsOf(cfg) {
    var list = [];
    (cfg || get()).projects.forEach(function (p) {
      p.devices.forEach(function (d) { list.push(p.id + '/' + d.name); });
      if (!p.devices.length) list.push(p.id);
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
    ZKB.toast && ZKB.toast('已登陆 SIoT：' + u + '，项目 / 设备 / 发送消息已解锁');
  }

  function logout() {
    saveCfg(function (c) { c.loggedIn = false; });
    renderLogin();
    if (activeTab !== 'login') showTab('login');
    ZKB.toast && ZKB.toast('已退出登陆，项目 / 设备 / 发送消息已锁定');
  }

  /* ---------------- 添加备注（自定义弹窗） ---------------- */
  var noteCtx = null;
  function askNote(title, tip, value, cb) {
    noteCtx = cb || null;
    var t = el('siot-note-title'), p = el('siot-note-tip'), i = el('siot-note-input');
    if (t) t.textContent = title || '添加备注';
    if (p) p.textContent = tip || '备注只保存在本机，方便记住这个项目/设备的用途。';
    if (i) i.value = value || '';
    var mask = el('siot-note-mask');
    if (mask) mask.classList.remove('hidden');
    if (i) setTimeout(function () { i.focus(); i.select && i.select(); }, 30);
  }
  function closeNote() {
    var mask = el('siot-note-mask');
    if (mask) mask.classList.add('hidden');
    noteCtx = null;
  }
  function saveNote() {
    var v = (el('siot-note-input') && el('siot-note-input').value || '').trim();
    var cb = noteCtx;
    closeNote();
    if (cb) cb(v);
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
    var mask = el('siot-mask');
    if (mask) mask.classList.remove('hidden');
  }
  function close() {
    stopAuto();
    var mask = el('siot-mask');
    if (mask) mask.classList.add('hidden');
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
    if (btn) btn.addEventListener('click', function () { open('login'); });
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
    refreshTopicSelect: refreshTopicSelect,
    refreshBlocks: refreshBlocks
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})(window);
