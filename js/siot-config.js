/* ============================================================
 * siot-config.js —— 第七十二轮：SIoT 物联网项目设置
 *
 * 顶栏「☁ SIoT」按钮打开设置弹窗：
 *   · 连接参数（客户端 ID / 服务器 / 用户名 / 密码）
 *   · 多个主题 Topic（可增删改）
 * 设置写入 localStorage（zkb_siot_v1），MQTT 积木的工具箱默认值
 * 与仿真连接参数都从这里读，官方参考程序里的 my_topic 为默认主题。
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
      topics: ['my_topic']
    };
  }
  function get() {
    var d = defaults();
    try {
      var raw = global.localStorage && global.localStorage.getItem(KEY);
      if (!raw) return d;
      var v = JSON.parse(raw);
      if (!v || typeof v !== 'object') return d;
      if (typeof v.clientId === 'string') d.clientId = v.clientId;
      if (typeof v.server === 'string') d.server = v.server;
      if (typeof v.user === 'string') d.user = v.user;
      if (typeof v.pwd === 'string') d.pwd = v.pwd;
      if (Array.isArray(v.topics)) {
        d.topics = v.topics.map(function (t) { return String(t || '').trim(); })
          .filter(function (t) { return !!t; });
        if (!d.topics.length) d.topics = defaults().topics;
      }
    } catch (e) { }
    return d;
  }
  function set(cfg) {
    try { if (global.localStorage) global.localStorage.setItem(KEY, JSON.stringify(cfg)); }
    catch (e) { }
    refreshBlocks();
  }
  function topics() { return get().topics.slice(); }

  /* 让已打开的 MQTT 设备分类飞出区重新生成（带新的主题默认值） */
  function refreshBlocks() {
    try {
      if (ZKB.rebuildToolbox) ZKB.rebuildToolbox();
    } catch (e) { }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function rowHTML(t) {
    return '<div class="siot-topic-row">' +
      '<input type="text" class="siot-topic" maxlength="60" value="' + esc(t) +
      '" placeholder="项目名称/设备名，如 my_topic">' +
      '<button type="button" class="siot-topic-del" title="删除这个主题">×</button></div>';
  }
  function bindTopicRows() {
    var box = document.getElementById('siot-topics');
    if (!box) return;
    box.querySelectorAll('.siot-topic-del').forEach(function (b) {
      b.onclick = function () {
        var row = b.closest('.siot-topic-row');
        if (row && box.querySelectorAll('.siot-topic-row').length > 1) row.remove();
        else if (ZKB.toast) ZKB.toast('至少保留一个主题');
      };
    });
  }
  function open() {
    var cfg = get();
    var set = function (id, v) { var e = document.getElementById(id); if (e) e.value = v; };
    set('siot-client', cfg.clientId);
    set('siot-server', cfg.server);
    set('siot-user', cfg.user);
    set('siot-pwd', cfg.pwd);
    var box = document.getElementById('siot-topics');
    if (box) {
      box.innerHTML = cfg.topics.map(rowHTML).join('');
      bindTopicRows();
    }
    var mask = document.getElementById('siot-mask');
    if (mask) mask.classList.remove('hidden');
  }
  function close() {
    var mask = document.getElementById('siot-mask');
    if (mask) mask.classList.add('hidden');
  }
  function save() {
    var val = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; };
    var box = document.getElementById('siot-topics');
    var list = [];
    if (box) {
      box.querySelectorAll('.siot-topic').forEach(function (i) {
        var t = i.value.trim();
        if (t) list.push(t);
      });
    }
    if (!list.length) { if (ZKB.toast) ZKB.toast('请至少填写一个主题'); return; }
    var cfg = {
      clientId: val('siot-client'), server: val('siot-server'),
      user: val('siot-user'), pwd: val('siot-pwd'), topics: list
    };
    set(cfg);
    close();
    if (ZKB.toast) ZKB.toast('SIoT 设置已保存：' + list.length + ' 个主题');
  }

  function init() {
    var btn = document.getElementById('btn-siot');
    if (btn) btn.addEventListener('click', open);
    var add = document.getElementById('siot-add-topic');
    if (add) add.addEventListener('click', function () {
      var box = document.getElementById('siot-topics');
      if (!box) return;
      box.insertAdjacentHTML('beforeend', rowHTML(''));
      bindTopicRows();
      var last = box.querySelector('.siot-topic-row:last-child .siot-topic');
      if (last) last.focus();
    });
    var ok = document.getElementById('siot-ok');
    if (ok) ok.addEventListener('click', save);
    var cancel = document.getElementById('siot-cancel');
    if (cancel) cancel.addEventListener('click', close);
    var mask = document.getElementById('siot-mask');
    if (mask) mask.addEventListener('click', function (e) {
      if (e.target === mask) close();
    });
  }

  ZKB.SIoTConfig = {
    KEY: KEY, defaults: defaults, get: get, set: set, topics: topics,
    open: open, close: close, save: save, init: init, refreshBlocks: refreshBlocks
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})(window);
