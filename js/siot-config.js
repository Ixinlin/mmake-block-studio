/* ============================================================
 * siot-config.js —— 第七十三轮：SIoT 物联网项目设置（四页签）
 *
 * 顶栏「☁ SIoT」按钮打开弹窗，结构与 SIoT 网页端一致：
 *   ① SIoT       —— 帐号 / 密码 / 服务器 IP / 客户端 ID 登陆
 *   ② 项目列表   —— 项目ID（主题第一级）、备注，可新建 / 删除 / 查看设备
 *   ③ 设备列表   —— 项目ID + 设备名（主题第二级），可查看消息 / 清空 / 删除
 *   ④ 发送消息   —— 选主题（项目ID/设备名）发消息，直接投递给正在运行的仿真程序
 *
 * 数据写入 localStorage（zkb_siot_v1）。MQTT 积木的默认参数、默认主题
 * 都从这里读；主题 = 项目ID（无设备）/ 项目ID/设备名（有设备）。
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
      /* SIoT 里「项目」就是主题第一级，设备是第二级。
         默认给一个 DFRobot / Seifer，和 SIoT 网页端截图一致，方便学生照抄。 */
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
          msgs: (Array.isArray(d && d.msgs) ? d.msgs : []).slice(-50)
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

  /* 让已打开的 MQTT 设备分类飞出区重新生成（带新的默认值） */
  function refreshBlocks() {
    try { if (ZKB.rebuildToolbox) ZKB.rebuildToolbox(); } catch (e) { }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function el(id) { return document.getElementById(id); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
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
    if (name === 'projects') renderProjects();
    if (name === 'devices') renderDevices();
    if (name === 'send') renderSend();
    if (name === 'login') renderLogin();
  }

  function renderLogin() {
    var cfg = get();
    var setV = function (id, v) { var e = el(id); if (e) e.value = v; };
    setV('siot-user', cfg.user);
    setV('siot-pwd', cfg.pwd);
    setV('siot-server', cfg.server);
    setV('siot-client', cfg.clientId);
    var who = el('siot-who');
    if (who) who.textContent = cfg.loggedIn ? (cfg.user + ' 已登陆') : '未登陆';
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
      return '<tr data-proj="' + esc(p.id) + '">' +
        '<td class="mono">' + esc(p.id) + '</td>' +
        '<td class="dim">' + (esc(p.note) || '—') + '</td>' +
        '<td class="ops">' +
        '<a href="javascript:;" data-act="devices">查看设备列表</a>' +
        '<a href="javascript:;" data-act="note">添加备注</a>' +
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

  /* ---------------- 发送消息 ---------------- */
  function renderSend() {
    var cfg = get();
    var list = el('siot-topic-list');
    if (list) {
      list.innerHTML = topicsOf(cfg).map(function (t) {
        return '<option value="' + esc(t) + '"></option>';
      }).join('');
    }
    var inp = el('siot-send-topic');
    if (inp && !inp.value) inp.value = topicsOf(cfg)[0];
  }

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
      if (d.msgs.length > 50) d.msgs = d.msgs.slice(-50);
    });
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

  function sendMessage() {
    var topic = (el('siot-send-topic') && el('siot-send-topic').value || '').trim();
    var msg = (el('siot-send-msg') && el('siot-send-msg').value || '');
    if (!topic) { ZKB.toast && ZKB.toast('请填写主题（项目ID/设备名）'); return; }
    if (!msg) { ZKB.toast && ZKB.toast('请填写要发送的消息'); return; }
    var parts = topic.split('/');
    var proj = parts[0], dev = parts.slice(1).join('/');
    deliver(topic, msg);
    if (dev) pushMsg(proj, dev, msg, 'out');
    var log = el('siot-sendlog');
    if (log) {
      var row = document.createElement('div');
      row.className = 'siot-sendlog-row';
      row.innerHTML = '<span class="mono">' + esc(topic) + '</span>' +
        '<span class="dim">' + new Date().toLocaleTimeString('zh-CN', { hour12: false }) + '</span>' +
        '<b>' + esc(msg) + '</b>';
      log.insertBefore(row, log.firstChild);
    }
    ZKB.toast && ZKB.toast('已发送到「' + topic + '」');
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
    ZKB.toast && ZKB.toast('已登陆 SIoT：' + u);
  }

  function logout() {
    saveCfg(function (c) { c.loggedIn = false; });
    renderLogin();
    ZKB.toast && ZKB.toast('已退出登陆');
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
      } else if (act === 'note') {
        var cfg = get(), p = findProj(cfg, id);
        var note = global.prompt ? global.prompt('给项目「' + id + '」加备注', (p && p.note) || '') : null;
        if (note == null) return;
        saveCfg(function (c) { var pp = findProj(c, id); if (pp) pp.note = String(note); });
        renderProjects();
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
        var cfg = get(), p = findProj(cfg, proj), d = findDev(p, dev);
        var box = el('siot-msgs');
        if (!box) return;
        box.classList.remove('hidden');
        if (el('siot-msgs-title')) {
          el('siot-msgs-title').textContent = '消息 · ' + proj + '/' + dev +
            '（' + ((d && d.msgs) || []).length + ' 条）';
        }
        var body = el('siot-msgs-body');
        if (body) {
          var msgs = (d && d.msgs) || [];
          body.innerHTML = msgs.length ? msgs.map(function (m) {
            return '<div class="siot-msg-row"><span class="dim mono">' +
              new Date(m.t).toLocaleTimeString('zh-CN', { hour12: false }) +
              '</span><span>' + esc(m.m) + '</span></div>';
          }).join('') : '<div class="siot-empty">暂无消息</div>';
        }
      } else if (act === 'clear') {
        saveCfg(function (c) {
          var pp = findProj(c, proj), dd = findDev(pp, dev);
          if (dd) dd.msgs = [];
        });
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
        var note2 = global.prompt ? global.prompt('给设备「' + dev + '」加备注', (d2 && d2.note) || '') : null;
        if (note2 == null) return;
        saveCfg(function (c) {
          var pp = findProj(c, proj), dd = findDev(pp, dev);
          if (dd) dd.note = String(note2);
        });
        renderDevices();
      }
    });
  }

  /* ---------------- 打开 / 关闭 ---------------- */
  function open(tab) {
    renderLogin();
    showTab(tab || activeTab || 'login');
    var mask = el('siot-mask');
    if (mask) mask.classList.remove('hidden');
  }
  function close() {
    var mask = el('siot-mask');
    if (mask) mask.classList.add('hidden');
  }
  /* 兼容旧接口：保存并关闭 */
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
      t.addEventListener('click', function () { showTab(t.getAttribute('data-tab')); });
    });
    var x = el('siot-close');
    if (x) x.addEventListener('click', close);
    var mask = el('siot-mask');
    if (mask) mask.addEventListener('click', function (e) { if (e.target === mask) close(); });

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
    var mc = el('siot-msgs-close');
    if (mc) mc.addEventListener('click', function () {
      var box = el('siot-msgs'); if (box) box.classList.add('hidden');
    });
    bindTables();
    renderLogin();
  }

  ZKB.SIoTConfig = {
    KEY: KEY, defaults: defaults, get: get, set: set,
    topics: topics, topicsOf: topicsOf, topicFor: topicFor,
    projects: function () { return get().projects; },
    addProject: addProject, addDevice: addDevice, pushMsg: pushMsg,
    deliver: deliver, sendMessage: sendMessage,
    open: open, close: close, save: save, init: init,
    showTab: function (t) { showTab(t); },
    activeTab: function () { return activeTab; },
    refreshBlocks: refreshBlocks
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})(window);
