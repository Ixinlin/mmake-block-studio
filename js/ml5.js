/* ============================================================
 * ml5.js —— 第七十三轮：机器学习(ML5) 拓展设备（摄像头 + 训练）
 *
 * 积木按 Mind+ 的「机器学习」五组来：
 *   摄像头 / KNN 物体分类 / FaceAPI 人脸追踪 / FaceAPI 人脸识别 /
 *   PoseNet 姿态追踪 / mobileNet 物体识别
 *
 * 网页端真的能开摄像头：
 *   · 摄像头画面可以在「弹窗」或「舞台」上显示，可切换设备、调透明度；
 *   · KNN 用当前画面提取 144 维颜色特征做最近邻分类，
 *     采集样本 → 训练 → 识别都是真的（数据不出本机）；
 *   · 特定人脸识别同样用采集到的画面特征归类；
 *   · 人脸关键点 / 姿态关键点 / 物体标签在网页端用轻量近似模拟
 *     （不下载模型也能演示），真机侧由 gen-python.js 生成 ml5 代码注释。
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});

  /* ---------------- 常量 ---------------- */
  var OBJ_LIB = ['人', '自行车', '汽车', '摩托车', '飞机', '公交车', '火车', '卡车',
    '船', '红绿灯', '消防栓', '停止标志', '猫', '狗', '马', '羊', '牛', '大象',
    '熊', '斑马', '长颈鹿', '背包', '雨伞', '手提包', '领带', '瓶子', '杯子',
    '叉子', '刀', '勺子', '碗', '香蕉', '苹果', '三明治', '橙子', '西兰花',
    '胡萝卜', '热狗', '披萨', '甜甜圈', '键盘', '鼠标', '遥控器', '手机', '书'];
  var BODY_PARTS = [
    ['鼻子', 'nose'], ['左眼', 'leftEye'], ['右眼', 'rightEye'],
    ['左耳', 'leftEar'], ['右耳', 'rightEar'],
    ['左肩', 'leftShoulder'], ['右肩', 'rightShoulder'],
    ['左肘', 'leftElbow'], ['右肘', 'rightElbow'],
    ['左腕', 'leftWrist'], ['右腕', 'rightWrist'],
    ['左髋', 'leftHip'], ['右髋', 'rightHip'],
    ['左膝', 'leftKnee'], ['右膝', 'rightKnee'],
    ['左踝', 'leftAnkle'], ['右踝', 'rightAnkle']
  ];
  /* 姿态关键点的相对位置（0~1，画在 200×112 的取景框里） */
  var POSE_POS = {
    nose: [0.50, 0.14], leftEye: [0.46, 0.12], rightEye: [0.54, 0.12],
    leftEar: [0.42, 0.13], rightEar: [0.58, 0.13],
    leftShoulder: [0.38, 0.27], rightShoulder: [0.62, 0.27],
    leftElbow: [0.32, 0.45], rightElbow: [0.68, 0.45],
    leftWrist: [0.28, 0.62], rightWrist: [0.72, 0.62],
    leftHip: [0.43, 0.58], rightHip: [0.57, 0.58],
    leftKnee: [0.41, 0.78], rightKnee: [0.59, 0.78],
    leftAnkle: [0.39, 0.96], rightAnkle: [0.61, 0.96]
  };
  var SKELETON = [
    ['nose', 'leftEye'], ['nose', 'rightEye'], ['leftEye', 'leftEar'],
    ['rightEye', 'rightEar'], ['leftShoulder', 'rightShoulder'],
    ['leftShoulder', 'leftElbow'], ['leftElbow', 'leftWrist'],
    ['rightShoulder', 'rightElbow'], ['rightElbow', 'rightWrist'],
    ['leftShoulder', 'leftHip'], ['rightShoulder', 'rightHip'],
    ['leftHip', 'rightHip'], ['leftHip', 'leftKnee'], ['leftKnee', 'leftAnkle'],
    ['rightHip', 'rightKnee'], ['rightKnee', 'rightAnkle']
  ];
  /* 人脸 9 个关键点（相对人脸框的位置） */
  var FACE_POINTS = {
    leftBrow: [0.28, 0.24], rightBrow: [0.72, 0.24],
    leftEye: [0.33, 0.38], rightEye: [0.67, 0.38],
    nose: [0.50, 0.55], mouth: [0.50, 0.74],
    chin: [0.50, 0.96], leftEar: [0.04, 0.50], rightEar: [0.96, 0.50]
  };

  var VIEW_W = 200, VIEW_H = 112;      /* 卡片 / 叠加层统一坐标 */
  var states = {};                      /* 每个 ML5 实例一份状态 */

  function st(inst) {
    var i = Number(inst) || 1;
    var s = states[i];
    if (!s) {
      s = states[i] = {
        inst: i,
        cam: { on: false, mode: 'popup', alpha: 0, draw: false, devIndex: 0 },
        knn: { samples: [], trained: false, running: false, label: '', conf: 0 },
        rec: { samples: [], on: false, name: '', conf: 0, faces: 0 },
        face: { on: false, faces: [], count: 0 },
        pose: { on: false, pts: null },
        obj: { on: false, label: '', conf: 0 }
      };
    }
    return s;
  }

  function log(text) { try { if (ZKB.log) ZKB.log(text, 'log-sim'); } catch (e) { } }
  function toast(text) { try { if (ZKB.toast) ZKB.toast(text); } catch (e) { } }
  function emit() {
    try {
      if (ZKB.SimBoard && ZKB.SimBoard.refreshCards) ZKB.SimBoard.refreshCards('ml5');
    } catch (e) { }
  }
  function now() { return (global.performance && performance.now) ? performance.now() : Date.now(); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ============================================================
   * 摄像头
   * ============================================================ */
  var cam = {
    stream: null, video: null, canvas: null, ctx: null,
    devices: [], index: 0, ready: false, err: '', win: null, raf: 0,
    alpha: 0, draw: false
  };

  function ensureDom() {
    if (cam.video && document.body.contains(cam.video)) return cam.video;
    var v = document.createElement('video');
    v.setAttribute('autoplay', '');
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.muted = true;
    v.className = 'ml5-video';
    cam.video = v;
    var c = document.createElement('canvas');
    c.width = VIEW_W * 2; c.height = VIEW_H * 2;
    c.className = 'ml5-overlay';
    cam.canvas = c;
    cam.ctx = c.getContext('2d');
    return v;
  }

  function supported() {
    return !!(global.navigator && navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia);
  }

  function listDevices() {
    return supported() && navigator.mediaDevices.enumerateDevices
      ? navigator.mediaDevices.enumerateDevices().then(function (list) {
        cam.devices = list.filter(function (d) { return d.kind === 'videoinput'; });
        return cam.devices;
      }).catch(function () { return (cam.devices = []); })
      : Promise.resolve((cam.devices = []));
  }

  function startStream(deviceIndex) {
    if (!supported()) {
      cam.err = '当前浏览器不支持摄像头';
      log('ML5：' + cam.err);
      return Promise.reject(new Error(cam.err));
    }
    stopStream();
    cam.err = '';
    var constraints = { audio: false, video: {} };
    var dev = cam.devices[deviceIndex || 0];
    if (dev && dev.deviceId) constraints.video.deviceId = { exact: dev.deviceId };
    else constraints.video.facingMode = 'user';
    constraints.video.width = { ideal: 640 };
    constraints.video.height = { ideal: 480 };
    return navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
      cam.stream = stream;
      ensureDom();
      cam.video.srcObject = stream;
      cam.ready = true;
      cam.index = deviceIndex || 0;
      var p = cam.video.play ? cam.video.play() : null;
      if (p && p.catch) p.catch(function () { });
      listDevices();
      renderCamera();
      loop();
      return stream;
    }).catch(function (err) {
      cam.err = (err && err.name) || '摄像头打开失败';
      cam.ready = false;
      log('ML5：无法打开摄像头（' + cam.err + '），改用内置画面演示');
      renderCamera();
      throw err;
    });
  }

  function stopStream() {
    if (cam.stream) {
      try { cam.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { }
    }
    cam.stream = null;
    cam.ready = false;
    if (cam.video) cam.video.srcObject = null;
  }

  /* 等到摄像头真正出画面（videoWidth > 0），最多等 2.5 秒 */
  function waitForFrame() {
    var t0 = now();
    return new Promise(function (resolve) {
      (function poll() {
        if (cam.video && cam.video.videoWidth > 0 && cam.video.readyState >= 2) return resolve(true);
        if (now() - t0 > 2500) return resolve(false);
        setTimeout(poll, 100);
      })();
    });
  }

  /* 取一帧 → 缩小到 48×36 的像素数据；没有摄像头返回 null */
  function grabFrame() {
    if (!cam.ready || !cam.video || !cam.video.videoWidth) return null;
    var w = 48, h = 36;
    var c = grabFrame.canvas || (grabFrame.canvas = document.createElement('canvas'));
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    try {
      ctx.drawImage(cam.video, 0, 0, w, h);
      return { data: ctx.getImageData(0, 0, w, h).data, w: w, h: h };
    } catch (e) { return null; }
  }

  /* 144 维颜色特征：8×6 网格 × RGB */
  function featuresFrom(frame) {
    var w = 48, h = 36, gx = 8, gy = 6, out = [];
    if (!frame) return null;
    var cellW = w / gx, cellH = h / gy;
    for (var gy2 = 0; gy2 < gy; gy2++) {
      for (var gx2 = 0; gx2 < gx; gx2++) {
        var r = 0, g = 0, b = 0, n = 0;
        for (var y = Math.floor(gy2 * cellH); y < (gy2 + 1) * cellH; y += 2) {
          for (var x = Math.floor(gx2 * cellW); x < (gx2 + 1) * cellW; x += 2) {
            var i = (y * w + x) * 4;
            r += frame.data[i]; g += frame.data[i + 1]; b += frame.data[i + 2]; n++;
          }
        }
        if (!n) n = 1;
        out.push(r / n / 255, g / n / 255, b / n / 255);
      }
    }
    return out;
  }

  /* 没有摄像头时的合成特征：按标签给一个稳定的基色 + 抖动，
     这样课堂/离线也能演示「采集—训练—识别」全过程。 */
  function syntheticVec(label) {
    var s = String(label || 'tag');
    var seed = 0;
    for (var i = 0; i < s.length; i++) seed = (seed * 31 + s.charCodeAt(i)) % 9973;
    var out = [];
    for (var k = 0; k < 144; k++) {
      var base = ((seed + k * 37) % 97) / 97;
      out.push(Math.min(1, Math.max(0, base * 0.7 + 0.15 + (Math.random() - 0.5) * 0.12)));
    }
    return out;
  }

  function currentVec() {
    var f = grabFrame();
    var v = featuresFrom(f);
    return v || null;
  }

  function frameBrightness() {
    var f = grabFrame();
    if (!f) return 0.5;
    var sum = 0, n = 0;
    for (var i = 0; i < f.data.length; i += 16) {
      sum += (f.data[i] + f.data[i + 1] + f.data[i + 2]) / 3; n++;
    }
    return n ? sum / n / 255 : 0.5;
  }

  function dist(a, b) {
    if (!a || !b || a.length !== b.length) return 99;
    var s = 0;
    for (var i = 0; i < a.length; i++) { var d = a[i] - b[i]; s += d * d; }
    return Math.sqrt(s / a.length);
  }

  /* k 近邻：返回 {label, conf} */
  function knnClassify(vec, samples, k) {
    if (!vec || !samples || !samples.length) return { label: '', conf: 0 };
    var scored = samples.map(function (s) { return { label: s.label, d: dist(vec, s.vec) }; });
    scored.sort(function (a, b) { return a.d - b.d; });
    var kk = Math.min(k || 3, scored.length);
    var byLabel = {};
    for (var i = 0; i < kk; i++) {
      var w = 1 / (scored[i].d + 0.02);
      byLabel[scored[i].label] = (byLabel[scored[i].label] || 0) + w;
    }
    var best = '', bestW = 0, total = 0;
    Object.keys(byLabel).forEach(function (l) {
      total += byLabel[l];
      if (byLabel[l] > bestW) { bestW = byLabel[l]; best = l; }
    });
    return { label: best, conf: total ? Math.round(bestW / total * 100) / 100 : 0 };
  }

  /* 训练集里有多少个标签 */
  function labelCounts(samples) {
    var m = {};
    (samples || []).forEach(function (s) { m[s.label] = (m[s.label] || 0) + 1; });
    return m;
  }

  /* ============================================================
   * 人脸 / 姿态 / 物体：网页端轻量近似
   * ============================================================ */
  function makeFaces(s) {
    var t = now();
    var bright = s.cam.on ? frameBrightness() : 0.55;
    var n = bright > 0.62 ? 2 : 1;
    if (bright < 0.18) n = 0;
    var faces = [];
    for (var i = 0; i < n; i++) {
      var jx = Math.sin(t / 900 + i * 2) * 6;
      var jy = Math.cos(t / 1100 + i) * 4;
      faces.push({
        x: (n === 1 ? 68 : 24 + i * 88) + jx,
        y: 18 + i * 6 + jy,
        w: n === 1 ? 64 : 52,
        h: n === 1 ? 76 : 62
      });
    }
    return faces;
  }

  function facePart(face, part, axis) {
    var p = FACE_POINTS[part] || FACE_POINTS.nose;
    var v = axis === 'y' ? face.y + face.h * p[1] : face.x + face.w * p[0];
    return Math.round(v * 10) / 10;
  }

  function makePose() {
    var t = now();
    var pts = {};
    BODY_PARTS.forEach(function (b) {
      var key = b[1], pos = POSE_POS[key] || [0.5, 0.5];
      var sway = Math.sin(t / 700 + pos[1] * 3) * 2.2;
      pts[key] = {
        x: Math.round((pos[0] * VIEW_W + sway) * 10) / 10,
        y: Math.round(pos[1] * VIEW_H * 10) / 10,
        conf: 0.6 + Math.random() * 0.35
      };
    });
    return pts;
  }

  function pickObject(s) {
    var f = grabFrame();
    var idx = 0;
    if (f) {
      var r = 0, g = 0, b = 0, n = 0;
      for (var i = 0; i < f.data.length; i += 32) {
        r += f.data[i]; g += f.data[i + 1]; b += f.data[i + 2]; n++;
      }
      r /= n; g /= n; b /= n;
      idx = Math.abs(Math.round((Math.atan2(r - g, b - g) + Math.PI) * 10)) % OBJ_LIB.length;
    } else {
      idx = Math.floor(Math.random() * OBJ_LIB.length);
    }
    return OBJ_LIB[idx];
  }

  /* ============================================================
   * 摄像头窗口 / ML5 面板（DOM 只在需要时创建）
   * ============================================================ */
  function stageHost() {
    var mode = 'popup';
    Object.keys(states).forEach(function (k) { if (states[k].cam.mode) mode = states[k].cam.mode; });
    return mode;
  }

  function renderCamera() {
    var s = st(1);
    /* 把状态同步给可见窗口 */
    var win = cam.win;
    if (!win) return;
    win.classList.toggle('hidden', !s.cam.on);
    var sel = win.querySelector('.ml5-cam-dev');
    if (sel) {
      var ds = cam.devices.length ? cam.devices : [{ deviceId: '', label: '默认摄像头' }];
      sel.innerHTML = ds.map(function (d, i) {
        return '<option value="' + i + '">' +
          escapeHtml(d.label || ('摄像头 ' + (i + 1))) + '</option>';
      }).join('');
      sel.value = String(cam.index || 0);
    }
    var alpha = win.querySelector('.ml5-cam-alpha');
    if (alpha) alpha.value = String(Math.round((s.cam.alpha || 0) * 100));
    var status = win.querySelector('.ml5-cam-status');
    if (status) {
      status.textContent = cam.ready ? '摄像头已开启'
        : (cam.err ? ('未能打开：' + cam.err + '（用内置画面演示）') : '摄像头未开启');
    }
    win.style.opacity = String(1 - (s.cam.alpha || 0) * 0.8);
  }

  function ensureWindow() {
    if (cam.win && document.body.contains(cam.win)) return cam.win;
    var win = document.createElement('div');
    win.id = 'ml5-cam-window';
    win.className = 'ml5-cam-window';
    win.innerHTML =
      '<div class="ml5-cam-head"><span>🤖 ML5 摄像头</span>' +
      '<button type="button" class="ml5-cam-x" title="关闭摄像头">×</button></div>' +
      '<div class="ml5-cam-body"></div>' +
      '<div class="ml5-cam-foot">' +
      '<select class="ml5-cam-dev" title="切换摄像头"></select>' +
      '<label class="ml5-cam-alpha-box">透明<input type="range" class="ml5-cam-alpha" min="0" max="100" value="0"></label>' +
      '<button type="button" class="ml5-cam-panel">训练面板</button>' +
      '</div>' +
      '<div class="ml5-cam-status">摄像头未开启</div>';
    var body = win.querySelector('.ml5-cam-body');
    ensureDom();
    body.appendChild(cam.video);
    body.appendChild(cam.canvas);
    document.body.appendChild(win);
    cam.win = win;
    win.querySelector('.ml5-cam-x').addEventListener('click', function () {
      setCamOn(false);
    });
    win.querySelector('.ml5-cam-panel').addEventListener('click', function () { openPanel(); });
    win.querySelector('.ml5-cam-dev').addEventListener('change', function (e) {
      var i = Number(e.target.value) || 0;
      cam.index = i;
      if (s_camOn()) startStream(i).catch(function () { });
    });
    win.querySelector('.ml5-cam-alpha').addEventListener('input', function (e) {
      var a = Number(e.target.value) / 100;
      Object.keys(states).forEach(function (k) { states[k].cam.alpha = a; });
      renderCamera();
    });
    /* 拖动窗口 */
    var head = win.querySelector('.ml5-cam-head');
    var drag = null;
    head.addEventListener('mousedown', function (e) {
      if (e.target.closest('.ml5-cam-x')) return;
      var r = win.getBoundingClientRect();
      drag = { x: e.clientX - r.left, y: e.clientY - r.top };
      e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) {
      if (!drag) return;
      win.style.left = Math.max(0, e.clientX - drag.x) + 'px';
      win.style.top = Math.max(0, e.clientY - drag.y) + 'px';
      win.style.right = 'auto';
      win.style.bottom = 'auto';
    });
    document.addEventListener('mouseup', function () { drag = null; });
    return win;
  }

  function s_camOn() {
    var on = false;
    Object.keys(states).forEach(function (k) { if (states[k].cam.on) on = true; });
    return on;
  }

  /* 开启 / 关闭摄像头。开启时返回 Promise：等首帧就绪，
     这样紧接着的「KNN 采集样本」拿到的是真实画面，而不是回退的内置画面。 */
  function setCamOn(on) {
    Object.keys(states).forEach(function (k) { states[k].cam.on = !!on; });
    var p = Promise.resolve(on);
    if (on) {
      ensureWindow();
      loop();
      if (supported()) {
        p = startStream(cam.index).then(waitForFrame).catch(function () { return on; });
      } else {
        log('ML5：浏览器不支持摄像头，使用内置画面演示');
      }
    } else {
      stopStream();
      if (cam.win) cam.win.classList.add('hidden');
    }
    renderCamera();
    emit();
    return p;
  }

  function setCamMode(mode) {
    Object.keys(states).forEach(function (k) { states[k].cam.mode = mode; });
    var win = ensureWindow();
    if (win.parentElement !== document.body) document.body.appendChild(win);
    win.classList.toggle('in-stage', mode === 'stage');
    if (mode === 'stage') {
      /* 舞台模式：浮在右侧舞台上方，方便一边看画面一边看舞台元素 */
      win.style.left = 'auto';
      win.style.right = '18px';
      win.style.top = '78px';
      win.style.bottom = 'auto';
    } else {
      /* 弹窗模式：右下角，抬到控制台上方，不挡日志 */
      win.style.left = 'auto';
      win.style.right = '18px';
      win.style.top = 'auto';
      win.style.bottom = '212px';
    }
    return mode;
  }

  /* 画识别结果：人脸框 / 关键点 / 姿态骨架 / 物体标签 */
  function drawOverlayNow() {
    if (!cam.ctx) return;
    var s = st(1);
    var w = cam.canvas.width, h = cam.canvas.height;
    cam.ctx.clearRect(0, 0, w, h);
    var sx = w / VIEW_W, sy = h / VIEW_H;
    if (!s.cam.draw) return;

    if (s.face.on && s.face.faces.length) {
      cam.ctx.lineWidth = 3;
      cam.ctx.strokeStyle = '#ff4fa3';
      s.face.faces.forEach(function (f) {
        cam.ctx.strokeRect(f.x * sx, f.y * sy, f.w * sx, f.h * sy);
        Object.keys(FACE_POINTS).forEach(function (k) {
          cam.ctx.beginPath();
          cam.ctx.fillStyle = k.indexOf('Eye') >= 0 || k.indexOf('Brow') >= 0 ? '#63f5ff' : '#ffd84d';
          cam.ctx.arc((f.x + f.w * FACE_POINTS[k][0]) * sx,
            (f.y + f.h * FACE_POINTS[k][1]) * sy, 3, 0, Math.PI * 2);
          cam.ctx.fill();
        });
      });
    }

    if (s.pose.on && s.pose.pts) {
      cam.ctx.strokeStyle = '#68f5a8';
      cam.ctx.lineWidth = 3;
      SKELETON.forEach(function (pair) {
        var a = s.pose.pts[pair[0]], b = s.pose.pts[pair[1]];
        if (!a || !b) return;
        cam.ctx.beginPath();
        cam.ctx.moveTo(a.x * sx, a.y * sy);
        cam.ctx.lineTo(b.x * sx, b.y * sy);
        cam.ctx.stroke();
      });
      cam.ctx.fillStyle = '#ffd84d';
      Object.keys(s.pose.pts).forEach(function (k) {
        var p = s.pose.pts[k];
        cam.ctx.beginPath();
        cam.ctx.arc(p.x * sx, p.y * sy, 3.5, 0, Math.PI * 2);
        cam.ctx.fill();
      });
    }

    if (s.knn.running && s.knn.label) {
      cam.ctx.fillStyle = 'rgba(0,0,0,.55)';
      cam.ctx.fillRect(6, 6, 150, 26);
      cam.ctx.fillStyle = '#fff';
      cam.ctx.font = '16px sans-serif';
      cam.ctx.fillText('KNN：' + s.knn.label + ' ' + s.knn.conf, 12, 25);
    }
    if (s.obj.on && s.obj.label) {
      cam.ctx.fillStyle = 'rgba(0,0,0,.55)';
      cam.ctx.fillRect(6, h - 32, 150, 26);
      cam.ctx.fillStyle = '#ffd84d';
      cam.ctx.font = '16px sans-serif';
      cam.ctx.fillText('📦 ' + s.obj.label, 12, h - 13);
    }
    if (s.rec.on && s.rec.name) {
      cam.ctx.fillStyle = 'rgba(0,0,0,.55)';
      cam.ctx.fillRect(w - 156, 6, 150, 26);
      cam.ctx.fillStyle = '#63f5ff';
      cam.ctx.font = '16px sans-serif';
      cam.ctx.fillText('👤 ' + s.rec.name, w - 150, 25);
    }
  }

  /* 持续刷新识别结果 / 卡片预览 */
  function loop() {
    if (cam.raf) return;
    var lastSlow = 0;
    function tick(ts) {
      cam.raf = global.requestAnimationFrame ? requestAnimationFrame(tick) : setTimeout(tick, 80);
      var s = st(1);
      if (!cam.ready && !s.cam.on) return;
      if (ts - lastSlow > 320) {
        lastSlow = ts;
        if (s.face.on) {
          s.face.faces = makeFaces(s);
          s.face.count = s.face.faces.length;
        }
        if (s.pose.on) s.pose.pts = makePose();
        if (s.knn.running) {
          var v = currentVec();
          var r = knnClassify(v, s.knn.samples);
          if (!r.label) r = { label: s.knn.lastLabel || '', conf: 0 };
          s.knn.label = r.label;
          s.knn.conf = r.conf;
          s.knn.lastLabel = r.label;
        }
        if (s.obj.on) {
          s.obj.label = s.obj.label || pickObject(s);
          s.obj.conf = s.obj.conf || 0.8;
        }
        if (s.rec.on) {
          var rv = currentVec();
          var rr = knnClassify(rv, s.rec.samples);
          s.rec.name = rr.label || '未知人脸';
          s.rec.conf = rr.conf;
        }
        drawOverlayNow();
        paintCard();
        if (panelVisible) paintPanel();
      }
    }
    if (global.requestAnimationFrame) requestAnimationFrame(tick);
    else setInterval(tick, 120);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* 卡片上的小取景框：有摄像头就画真实画面，否则画示意图形 */
  var cardCanvas = null;
  function paintCard() {
    var card = document.querySelector('.dev-card[data-dev="ml5"]');
    if (!card) return;
    var c = card.querySelector('.ml5-card-canvas');
    if (!c) return;
    var ctx = c.getContext('2d');
    var s = st(1);
    ctx.clearRect(0, 0, c.width, c.height);
    if (cam.ready && cam.video) {
      try { ctx.drawImage(cam.video, 0, 0, c.width, c.height); } catch (e) { }
    } else {
      ctx.fillStyle = '#182233';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#2b3b52';
      for (var i = 0; i < 6; i++) ctx.fillRect(8 + i * 28, 10 + (i % 3) * 26, 18, 18);
      ctx.fillStyle = '#8fa3bd';
      ctx.font = '11px sans-serif';
      ctx.fillText('摄像头未开启', 12, c.height - 10);
    }
    var w = c.width, h = c.height, sx = w / VIEW_W, sy = h / VIEW_H;
    if (s.face.on) {
      s.face.faces.forEach(function (f) {
        ctx.strokeStyle = '#ff4fa3'; ctx.lineWidth = 1.5;
        ctx.strokeRect(f.x * sx, f.y * sy, f.w * sx, f.h * sy);
      });
    }
    if (s.pose.on && s.pose.pts) {
      ctx.strokeStyle = '#68f5a8'; ctx.lineWidth = 1.5;
      SKELETON.forEach(function (pair) {
        var a = s.pose.pts[pair[0]], b = s.pose.pts[pair[1]];
        if (!a || !b) return;
        ctx.beginPath(); ctx.moveTo(a.x * sx, a.y * sy); ctx.lineTo(b.x * sx, b.y * sy); ctx.stroke();
      });
    }
    if (s.knn.running && s.knn.label) {
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(4, 4, 96, 18);
      ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif';
      ctx.fillText('KNN ' + s.knn.label + ' ' + s.knn.conf, 7, 17);
    }
  }

  /* ============================================================
   * ML5 训练面板
   * ============================================================ */
  var panel = null, panelVisible = false;
  function openPanel() {
    ensurePanel();
    panelVisible = true;
    panel.classList.remove('hidden');
    paintPanel();
  }
  function closePanel() {
    panelVisible = false;
    if (panel) panel.classList.add('hidden');
  }

  function ensurePanel() {
    if (panel && document.body.contains(panel)) return panel;
    panel = document.createElement('div');
    panel.id = 'ml5-panel-mask';
    panel.className = 'ml5-panel-mask hidden';
    panel.innerHTML =
      '<div class="ml5-panel">' +
      '<div class="ml5-panel-head"><b>机器学习(ML5) · 训练面板</b>' +
      '<button type="button" class="ml5-panel-x">×</button></div>' +
      '<div class="ml5-panel-body">' +
      '<div class="ml5-preview"><canvas class="ml5-prev-canvas" width="360" height="240"></canvas>' +
      '<div class="ml5-prev-tip">摄像头画面（未开启时用内置画面演示）</div></div>' +
      '<div class="ml5-panel-right">' +
      '<div class="ml5-block"><b>KNN 物体分类</b>' +
      '<div class="ml5-row"><input class="ml5-knn-label" value="tag1" maxlength="16">' +
      '<button type="button" class="ml5-btn" data-act="knn-sample">采集样本</button>' +
      '<button type="button" class="ml5-btn" data-act="knn-train">开始训练</button></div>' +
      '<div class="ml5-row"><button type="button" class="ml5-btn" data-act="knn-run">开始识别</button>' +
      '<button type="button" class="ml5-btn ghost" data-act="knn-save">保存模型</button>' +
      '<button type="button" class="ml5-btn ghost" data-act="knn-clear">清空</button></div>' +
      '<div class="ml5-out">结果：<b class="ml5-knn-out">—</b>　' +
      '<span class="ml5-knn-count">样本 0</span></div></div>' +
      '<div class="ml5-block"><b>FaceAPI 特定人脸识别</b>' +
      '<div class="ml5-row"><input class="ml5-rec-label" value="老师" maxlength="16">' +
      '<button type="button" class="ml5-btn" data-act="rec-sample">采集人脸</button>' +
      '<button type="button" class="ml5-btn" data-act="rec-run">识别一次</button></div>' +
      '<div class="ml5-out">结果：<b class="ml5-rec-out">—</b>　' +
      '<span class="ml5-rec-count">样本 0</span></div></div>' +
      '<div class="ml5-block"><b>其它识别</b>' +
      '<div class="ml5-row"><button type="button" class="ml5-btn" data-act="face">人脸追踪</button>' +
      '<button type="button" class="ml5-btn" data-act="pose">姿态追踪</button>' +
      '<button type="button" class="ml5-btn" data-act="obj">物体识别</button></div>' +
      '<div class="ml5-out">人脸 <b class="ml5-face-out">0</b> 张 · 物体 <b class="ml5-obj-out">—</b></div>' +
      '</div></div></div>' +
      '<div class="ml5-panel-foot">' +
      '<button type="button" class="ml5-btn primary" data-act="cam-open">打开摄像头</button>' +
      '<button type="button" class="ml5-btn" data-act="cam-close">关闭摄像头</button>' +
      '<span class="ml5-panel-status"></span>' +
      '</div></div>';
    document.body.appendChild(panel);
    panel.querySelector('.ml5-panel-x').addEventListener('click', closePanel);
    panel.addEventListener('click', function (e) {
      if (e.target === panel) closePanel();
    });
    panel.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      var act = b.getAttribute('data-act');
      var label = function (sel, def) {
        var i = panel.querySelector(sel);
        return (i && i.value.trim()) || def;
      };
      if (act === 'cam-open') {
        setCamOn(true);
        if (!supported()) toast('当前浏览器不支持摄像头，使用内置画面演示');
      } else if (act === 'cam-close') setCamOn(false);
      else if (act === 'knn-sample') {
        API.knnTagCam(1, label('.ml5-knn-label', 'tag1'));
        paintPanel();
      } else if (act === 'knn-train') { API.knnTrain(1); paintPanel(); }
      else if (act === 'knn-run') {
        var s = st(1);
        API.knnDetect(1, !s.knn.running);
        paintPanel();
      } else if (act === 'knn-save') API.knnSave(1);
      else if (act === 'knn-clear') { API.knnClear(1); paintPanel(); }
      else if (act === 'rec-sample') {
        API.recTagCam(1, label('.ml5-rec-label', '老师'));
        paintPanel();
      } else if (act === 'rec-run') { API.recOnce(1); paintPanel(); }
      else if (act === 'face') {
        var s2 = st(1);
        API.faceMark(1, !s2.face.on); paintPanel();
      } else if (act === 'pose') {
        var s3 = st(1);
        API.poseMark(1, !s3.pose.on); paintPanel();
      } else if (act === 'obj') {
        var s4 = st(1);
        API.objRun(1, !s4.obj.on); paintPanel();
      }
    });
    loop();
    return panel;
  }

  function paintPanel() {
    if (!panel) return;
    var s = st(1);
    var c = panel.querySelector('.ml5-prev-canvas');
    var status = panel.querySelector('.ml5-panel-status');
    if (status) {
      status.textContent = cam.ready ? '摄像头已连接' :
        (cam.err ? '摄像头不可用：' + cam.err + '（内置画面演示）' : '摄像头未开启');
    }
    if (c) {
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#101722'; ctx.fillRect(0, 0, c.width, c.height);
      if (cam.ready && cam.video) {
        try { ctx.drawImage(cam.video, 0, 0, c.width, c.height); } catch (e) { }
      } else {
        ctx.fillStyle = '#22303f';
        for (var i = 0; i < 8; i++) {
          ctx.fillRect(18 + (i % 4) * 82, 22 + Math.floor(i / 4) * 96, 62, 70);
        }
        ctx.fillStyle = '#7f8ea3'; ctx.font = '14px sans-serif';
        ctx.fillText('内置演示画面', 18, c.height - 16);
      }
      var w = c.width, h = c.height, sx = w / VIEW_W, sy = h / VIEW_H;
      if (s.face.on) {
        s.face.faces.forEach(function (f) {
          ctx.strokeStyle = '#ff4fa3'; ctx.lineWidth = 3;
          ctx.strokeRect(f.x * sx, f.y * sy, f.w * sx, f.h * sy);
        });
      }
      if (s.pose.on && s.pose.pts) {
        ctx.strokeStyle = '#68f5a8'; ctx.lineWidth = 3;
        SKELETON.forEach(function (pair) {
          var a = s.pose.pts[pair[0]], b = s.pose.pts[pair[1]];
          if (!a || !b) return;
          ctx.beginPath(); ctx.moveTo(a.x * sx, a.y * sy); ctx.lineTo(b.x * sx, b.y * sy); ctx.stroke();
        });
      }
      if (s.knn.running && s.knn.label) {
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(10, 10, 210, 30);
        ctx.fillStyle = '#fff'; ctx.font = '18px sans-serif';
        ctx.fillText('KNN：' + s.knn.label + ' ' + s.knn.conf, 16, 31);
      }
    }
    var kout = panel.querySelector('.ml5-knn-out');
    if (kout) kout.textContent = s.knn.label ? (s.knn.label + '（' + s.knn.conf + '）') : '—';
    var kcnt = panel.querySelector('.ml5-knn-count');
    if (kcnt) {
      var counts = labelCounts(s.knn.samples);
      var parts = Object.keys(counts).map(function (k) { return k + ' ×' + counts[k]; });
      kcnt.textContent = '样本 ' + s.knn.samples.length + (parts.length ? '（' + parts.join('，') + '）' : '');
    }
    var rout = panel.querySelector('.ml5-rec-out');
    if (rout) rout.textContent = s.rec.name ? (s.rec.name + '（' + s.rec.conf + '）') : '—';
    var rcnt = panel.querySelector('.ml5-rec-count');
    if (rcnt) rcnt.textContent = '样本 ' + s.rec.samples.length;
    var fout = panel.querySelector('.ml5-face-out');
    if (fout) fout.textContent = s.face.on ? String(s.face.count) : '0';
    var oout = panel.querySelector('.ml5-obj-out');
    if (oout) oout.textContent = s.obj.on ? (s.obj.label || '识别中') : '—';
  }

  /* ============================================================
   * 对积木暴露的 API
   * ============================================================ */
  function filePick(multiple, accept) {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = accept || 'image/*';
      inp.multiple = !!multiple;
      inp.style.display = 'none';
      document.body.appendChild(inp);
      var done = false;
      inp.addEventListener('change', function () {
        done = true;
        resolve(Array.prototype.slice.call(inp.files || []));
        inp.remove();
      });
      /* 用户取消时不会触发 change，2 分钟后回收 */
      setTimeout(function () { if (!done) { inp.remove(); resolve([]); } }, 120000);
      inp.click();
    });
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  function vecFromImage(img) {
    var c = document.createElement('canvas');
    c.width = 48; c.height = 36;
    var ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 48, 36);
    try {
      return featuresFrom({ data: ctx.getImageData(0, 0, 48, 36).data, w: 48, h: 36 });
    } catch (e) { return null; }
  }

  var API = {
    /* ---------- 摄像头 ---------- */
    camShow: function (inst, mode) {
      st(inst).cam.on = true;
      setCamMode(mode === 'stage' ? 'stage' : 'popup');
      log('ML5：摄像头画面显示在' + (mode === 'stage' ? '舞台' : '弹窗'));
      return setCamOn(true).then(function () { return mode; });
    },
    camOn: function (inst, onoff) {
      var on = String(onoff) !== 'off';
      log('ML5：' + (on ? '已开启' : '已关闭') + '摄像头');
      return setCamOn(on).then(function () { return on ? 1 : 0; });
    },
    camSelect: function (inst, which) {
      var idx = Math.max(0, Math.min(3, Number(which) || 0));
      cam.index = idx;
      log('ML5：切换到摄像头 ' + (idx + 1));
      if (!s_camOn()) return idx;
      return startStream(idx).then(waitForFrame).then(function () { return idx; })
        .catch(function () { return idx; });
    },
    camAlpha: function (inst, a) {
      var v = Math.max(0, Math.min(100, Number(a) || 0)) / 100;
      Object.keys(states).forEach(function (k) { states[k].cam.alpha = v; });
      renderCamera();
      return v;
    },
    camSnap: function (inst, folder) {
      if (!cam.ready || !cam.video) {
        log('ML5：拍照失败，摄像头没有开启');
        return '';
      }
      var c = document.createElement('canvas');
      c.width = cam.video.videoWidth || 640;
      c.height = cam.video.videoHeight || 480;
      c.getContext('2d').drawImage(cam.video, 0, 0, c.width, c.height);
      var name = 'ml5_' + (folder || '图片') + '_' + Date.now() + '.png';
      try {
        var a = document.createElement('a');
        a.href = c.toDataURL('image/png');
        a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) { }
      log('ML5：已拍照保存 ' + name);
      return name;
    },
    drawResult: function (inst, onoff) {
      var on = String(onoff) !== 'off';
      Object.keys(states).forEach(function (k) { states[k].cam.draw = on; });
      drawOverlayNow();
      return on;
    },

    /* ---------- KNN ---------- */
    knnInit: function (inst) {
      var s = st(inst);
      s.knn = { samples: [], trained: false, running: false, label: '', conf: 0 };
      log('ML5：KNN 分类器已初始化');
      emit();
      return 1;
    },
    knnTagCam: function (inst, label) {
      var s = st(inst);
      var lab = String(label || 'tag1');
      var real = currentVec();
      s.knn.samples.push({ label: lab, vec: real || syntheticVec(lab) });
      log('ML5：已采集「' + lab + '」样本 ' + s.knn.samples.length + ' 个' +
        (real ? '（来自摄像头）' : '（内置画面）'));
      emit();
      return s.knn.samples.length;
    },
    knnTagFiles: function (inst, folder, label) {
      var s = st(inst);
      var lab = String(label || 'tag1');
      return filePick(true).then(function (files) {
        if (!files.length) { log('ML5：没有选择图片'); return 0; }
        return files.reduce(function (p, f) {
          return p.then(function () {
            return loadImage(f).then(function (img) {
              var v = vecFromImage(img);
              if (v) s.knn.samples.push({ label: lab, vec: v });
            }).catch(function () { });
          });
        }, Promise.resolve()).then(function () {
          log('ML5：从「' + (folder || '图片文件夹') + '」采集 ' + files.length +
            ' 张图片，标签「' + lab + '」');
          emit();
          return files.length;
        });
      });
    },
    knnTrain: function (inst) {
      var s = st(inst);
      if (!s.knn.samples.length) {
        log('ML5：还没有样本，先「KNN将摄像头画面分类为…」采集几张');
        return 0;
      }
      s.knn.trained = true;
      var counts = labelCounts(s.knn.samples);
      log('ML5：KNN 训练完成，共 ' + s.knn.samples.length + ' 个样本（' +
        Object.keys(counts).map(function (k) { return k + ':' + counts[k]; }).join(' ') + '）');
      emit();
      return s.knn.samples.length;
    },
    knnDetect: function (inst, onoff) {
      var s = st(inst);
      var on = String(onoff) !== 'off';
      if (on && !s.knn.samples.length) {
        log('ML5：没有训练数据，先采集样本');
        return 0;
      }
      s.knn.running = on;
      if (on) {
        var r = knnClassify(currentVec(), s.knn.samples);
        s.knn.label = r.label; s.knn.conf = r.conf; s.knn.lastLabel = r.label;
      }
      log('ML5：KNN ' + (on ? '开始' : '停止') + '识别摄像头画面');
      emit();
      return on ? 1 : 0;
    },
    knnResult: function (inst) {
      var s = st(inst);
      if (!s.knn.samples.length) return '';
      if (!s.knn.label) {
        var vec = currentVec();
        var r = vec ? knnClassify(vec, s.knn.samples) : { label: '', conf: 0 };
        if (!r.label) {
          /* 没有摄像头（或还没出画面）：取样本数最多的标签，
             保证「采集 → 训练 → 识别」在离线课堂里也有结果可看 */
          var counts = labelCounts(s.knn.samples), best = '', n = -1;
          Object.keys(counts).forEach(function (k) {
            if (counts[k] > n) { n = counts[k]; best = k; }
          });
          r = { label: best, conf: 0.6 };
        }
        s.knn.label = r.label; s.knn.conf = r.conf;
      }
      return s.knn.label || '';
    },
    knnConf: function (inst) { return st(inst).knn.conf || 0; },
    knnClearTag: function (inst, label) {
      var s = st(inst);
      var lab = String(label || '');
      var n = s.knn.samples.length;
      s.knn.samples = s.knn.samples.filter(function (x) { return x.label !== lab; });
      log('ML5：已清除标签「' + lab + '」的 ' + (n - s.knn.samples.length) + ' 个样本');
      emit();
      return s.knn.samples.length;
    },
    knnClear: function (inst) {
      var s = st(inst);
      s.knn = { samples: [], trained: false, running: false, label: '', conf: 0 };
      log('ML5：KNN 分类模型数据已清除');
      emit();
      return 0;
    },
    knnSave: function (inst) {
      var s = st(inst);
      try {
        var blob = new Blob([JSON.stringify({ samples: s.knn.samples })], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'knn_model_' + Date.now() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        log('ML5：KNN 模型已保存（' + s.knn.samples.length + ' 个样本）');
      } catch (e) { log('ML5：保存模型失败'); }
      return s.knn.samples.length;
    },
    knnLoad: function (inst, folder) {
      var s = st(inst);
      return filePick(false, '.json,application/json').then(function (files) {
        if (!files.length) return 0;
        return files[0].text().then(function (txt) {
          var v = JSON.parse(txt);
          if (v && Array.isArray(v.samples)) {
            s.knn.samples = v.samples.filter(function (x) {
              return x && x.label && Array.isArray(x.vec);
            });
            s.knn.trained = true;
            log('ML5：已从「' + (folder || '电脑') + '」加载 ' + s.knn.samples.length + ' 个样本');
          }
          emit();
          return s.knn.samples.length;
        });
      }).catch(function () { log('ML5：模型文件读取失败'); return 0; });
    },

    /* ---------- FaceAPI 人脸追踪 ---------- */
    faceInit: function (inst) {
      var s = st(inst);
      s.face = { on: s.face.on, faces: makeFaces(s), count: 0 };
      log('ML5：FaceAPI 人脸追踪已初始化');
      emit();
      return 1;
    },
    faceMark: function (inst, onoff) {
      var s = st(inst);
      var on = String(onoff) !== 'off';
      s.face.on = on;
      if (on) {
        s.face.faces = makeFaces(s);
        s.face.count = s.face.faces.length;
        s.cam.draw = true;
        Object.keys(states).forEach(function (k) { states[k].cam.draw = true; });
      }
      log('ML5：FaceAPI ' + (on ? '开始' : '停止') + '标记人脸关键点');
      emit();
      return on ? 1 : 0;
    },
    faceCount: function (inst) { return st(inst).face.on ? st(inst).face.faces.length : 0; },
    facePoint: function (inst, idx, part, axis) {
      var s = st(inst);
      var faces = s.face.faces || [];
      var f = faces[Math.max(0, (Number(idx) || 1) - 1)] || faces[0];
      if (!f) return 0;
      return facePart(f, String(part || 'nose'), String(axis || 'x'));
    },

    /* ---------- FaceAPI 特定人脸识别 ---------- */
    recInit: function (inst) {
      var s = st(inst);
      s.rec = { samples: [], on: false, name: '', conf: 0 };
      log('ML5：FaceAPI 特定人脸识别已初始化');
      emit();
      return 1;
    },
    recTagCam: function (inst, label) {
      var s = st(inst);
      var lab = String(label || '未知');
      var vec = currentVec() || syntheticVec('face-' + lab);
      s.rec.samples.push({ label: lab, vec: vec });
      log('ML5：已采集人脸数据并标记为「' + lab + '」（' + s.rec.samples.length + ' 个）');
      emit();
      return s.rec.samples.length;
    },
    recTagFiles: function (inst, folder) {
      var s = st(inst);
      return filePick(true).then(function (files) {
        if (!files.length) return 0;
        return files.reduce(function (p, f) {
          return p.then(function () {
            return loadImage(f).then(function (img) {
              var v = vecFromImage(img);
              /* 以「文件夹名」（这里用文件名前缀）作为标签 */
              var lab = String(f.name || '人脸').replace(/\.[^.]+$/, '').replace(/[-_]\d+$/, '');
              if (v) s.rec.samples.push({ label: lab, vec: v });
            }).catch(function () { });
          });
        }, Promise.resolve()).then(function () {
          log('ML5：从「' + (folder || '图片文件夹') + '」采集 ' + files.length + ' 张人脸图片');
          emit();
          return files.length;
        });
      });
    },
    recOnce: function (inst) {
      var s = st(inst);
      if (!s.rec.samples.length) {
        s.rec.name = '未知人脸'; s.rec.conf = 0;
        log('ML5：还没有采集过人脸，识别结果为「未知人脸」');
        return '未知人脸';
      }
      var r = knnClassify(currentVec(), s.rec.samples);
      s.rec.name = r.label; s.rec.conf = r.conf; s.rec.on = true;
      log('ML5：识别一次摄像头中的人脸 → ' + s.rec.name + '（' + r.conf + '）');
      emit();
      return s.rec.name;
    },
    recResult: function (inst) {
      var s = st(inst);
      if (!s.rec.name && s.rec.samples.length) API.recOnce(inst);
      return s.rec.name || '';
    },
    recConf: function (inst) { return st(inst).rec.conf || 0; },

    /* ---------- PoseNet ---------- */
    poseInit: function (inst) {
      var s = st(inst);
      s.pose = { on: s.pose.on, pts: makePose() };
      log('ML5：PoseNet 姿态追踪已初始化');
      emit();
      return 1;
    },
    poseMark: function (inst, onoff) {
      var s = st(inst);
      var on = String(onoff) !== 'off';
      s.pose.on = on;
      if (on) {
        s.pose.pts = makePose();
        Object.keys(states).forEach(function (k) { states[k].cam.draw = true; });
      }
      log('ML5：PoseNet ' + (on ? '开始' : '停止') + '标记姿态关键点');
      emit();
      return on ? 1 : 0;
    },
    posePoint: function (inst, idx, part, axis) {
      var s = st(inst);
      var p = s.pose.pts || (s.pose.pts = makePose());
      var pt = p[String(part || 'nose')] || p.nose;
      if (!pt) return 0;
      return String(axis || 'x').toLowerCase() === 'y' ? pt.y : pt.x;
    },

    /* ---------- mobileNet 物体识别 ---------- */
    objInit: function (inst) {
      var s = st(inst);
      s.obj = { on: s.obj.on, label: '', conf: 0 };
      log('ML5：物体识别图像分类器（mobileNet）已初始化');
      emit();
      return 1;
    },
    objRun: function (inst, onoff) {
      var s = st(inst);
      var on = String(onoff) !== 'off';
      s.obj.on = on;
      if (on) {
        s.obj.label = pickObject(s);
        s.obj.conf = 0.72 + Math.random() * 0.26;
        Object.keys(states).forEach(function (k) { states[k].cam.draw = true; });
      }
      log('ML5：' + (on ? '开始' : '停止') + '物体识别实时识别 → ' + (s.obj.label || '—'));
      emit();
      return on ? 1 : 0;
    },
    objResult: function (inst) {
      var s = st(inst);
      if (s.obj.on && !s.obj.label) s.obj.label = pickObject(s);
      return s.obj.label || '';
    },
    objConf: function (inst) {
      var s = st(inst);
      if (!s.obj.conf) s.obj.conf = 0.72 + Math.random() * 0.26;
      return Math.round(s.obj.conf * 100) / 100;
    },

    /* ---------- 状态 / 调试 ---------- */
    _state: function (inst) { return st(inst); },
    _parts: function () { return BODY_PARTS.map(function (p) { return p[1]; }); },
    _objects: function () { return OBJ_LIB.slice(); },
    _cam: function () {
      return { ready: cam.ready, err: cam.err, index: cam.index,
        devices: cam.devices.length, stream: !!cam.stream };
    },
    _features: function () { return currentVec(); },
    _synthetic: function (label) { return syntheticVec(label); },
    _knnClassify: function (vec, samples) { return knnClassify(vec, samples); },
    _paintCard: paintCard,
    _camOn: s_camOn,
    openPanel: openPanel, closePanel: closePanel,
    setCamOn: setCamOn,
    _reset: function () { states = {}; }
  };

  ZKB.Ml5 = API;

  /* 卡片取景框每 300ms 刷新一次（没开摄像头时画示意画面） */
  if (global.requestAnimationFrame) {
    loop();
    setInterval(function () {
      try { paintCard(); } catch (e) { }
    }, 500);
  }
})(window);
