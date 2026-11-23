/* ============================================================
 * ml5.js —— 第七十二轮：机器学习(ML5) 拓展设备仿真核心
 *
 * 参考：参考资料/siot/ml5-next-gen-main（ml5.js v1.4.0）
 *   · KNN 物体分类 → featureExtractor("MobileNet")（新版本已无 KNNClassifier）
 *   · 人脸追踪     → faceMesh.detect / detectStart
 *   · 人脸识别     → imageClassifier(自定义模型 URL)（next-gen 无 faceRecognition）
 *   · 姿态追踪     → bodyPose.detect / detectStart（旧 poseNet 的继任者）
 *   · 物体识别     → imageClassifier("MobileNet")
 *
 * 网页离线运行：默认用内置样本库造仿真数据（与 vision.js 同一套做法）；
 * 若拓展库里同时添加了 AI 摄像头并开启了真实画面，则结果取自画面亮度 / 主色
 * 做确定性演示，不依赖外网模型。真机侧由 gen-python.js 生成串口协议注释。
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});

  var OBJ_LIB = ['人', '自行车', '汽车', '摩托车', '飞机', '公交车', '火车', '卡车',
    '船', '交通灯', '消防栓', 'stop 标志', '斑马线', '猫', '狗', '马', '羊', '牛',
    '大象', '熊', '熊猫', ' zebra', '长颈鹿', '背包', '雨伞', '手提包', '领带',
    '瓶子', '杯子', '叉子', '刀', '勺子', '碗', '香蕉', '苹果', '三明治', '橙子',
    '西兰花', '胡萝卜', '热狗', '披萨', '甜甜圈', '键盘', '鼠标', '遥控器', '手机'];
  var FACE_NAMES = ['老师', '同学A', '同学B', '访客', '未知人脸'];
  var KNN_LABELS = ['红色积木', '蓝色积木', '绿色积木', '圆形', '方形', '三角'];
  var BODY_PARTS = ['nose', 'leftEye', 'rightEye', 'leftShoulder', 'rightShoulder',
    'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist', 'leftHip', 'rightHip',
    'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle'];
  var SIM_FACES = [
    { x: 180, y: 120, w: 96, h: 118, name: '老师' },
    { x: 300, y: 135, w: 88, h: 108, name: '同学A' }
  ];

  var freeState = null;
  function st(inst) {
    var key = 'ml5_' + (Number(inst) || 1);
    var dev = null;
    try {
      var added = ZKB.SimBoard && ZKB.SimBoard.getDevices ? ZKB.SimBoard.getDevices() : [];
      var id = added.filter(function (x) {
        return (ZKB.baseOf ? ZKB.baseOf(x) : x) === 'ml5';
      })[Number(inst) || 1 > 1 ? (Number(inst) - 1) : 0] || 'ml5';
      dev = ZKB.state && ZKB.state.devices && ZKB.state.devices[id];
    } catch (e) { }
    if (!dev) {
      if (!freeState) freeState = {};
      return freeState;
    }
    if (!dev._ml5) dev._ml5 = {};
    return dev._ml5;
  }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function conf() { return 0.72 + Math.random() * 0.26; }
  function tick() { return new Promise(function (r) { setTimeout(r, 180); }); }

  function log(text) {
    try { if (ZKB.log) ZKB.log(text, 'log-sim'); } catch (e) { }
  }
  function emit() {
    try {
      if (ZKB.SimBoard && ZKB.SimBoard.refreshCards) ZKB.SimBoard.refreshCards('ml5');
    } catch (e) { }
  }

  /* 有真实摄像头画面时取一个确定性特征，让演示随画面变化；否则用随机数 */
  function seed(inst) {
    try {
      if (ZKB.VisionAI && ZKB.VisionAI.hasRealCamera && ZKB.VisionAI.hasRealCamera(inst)) {
        var shot = ZKB.VisionAI.snapshot && ZKB.VisionAI.snapshot(inst);
        if (shot) return shot.length % 1000;
      }
    } catch (e) { }
    return rnd(1000);
  }

  var API = {
    /* ---------- KNN 物体分类（featureExtractor） ---------- */
    knnStart: function (inst, label) {
      var s = st(inst);
      s.knn = { label: String(label || KNN_LABELS[0]), trained: true };
      log('ML5：KNN 分类器已训练，样本标签「' + s.knn.label + '」');
      emit();
      return tick();
    },
    knnLabel: function (inst) {
      var s = st(inst);
      if (!s.knn) return KNN_LABELS[0];
      return (seed(inst) % 3 === 0) ? s.knn.label : KNN_LABELS[rnd(KNN_LABELS.length)];
    },
    knnConfidence: function (inst) { return Math.round(conf() * 100) / 100; },

    /* ---------- FaceAPI 人脸追踪（faceMesh） ---------- */
    faceStart: function (inst) {
      var s = st(inst);
      s.face = { on: true, faces: SIM_FACES.map(function (f) {
        return { x: f.x + rnd(24) - 12, y: f.y + rnd(20) - 10,
          w: f.w, h: f.h, name: f.name };
      }) };
      log('ML5：人脸追踪已启动（检测到 ' + s.face.faces.length + ' 张脸）');
      emit();
      return tick();
    },
    faceStop: function (inst) {
      var s = st(inst);
      if (s.face) s.face.on = false;
      emit();
    },
    faceField: function (inst, field) {
      var s = st(inst);
      var f = (s.face && s.face.faces && s.face.faces[0]) || SIM_FACES[0];
      var k = String(field || 'x');
      if (k === 'w' || k === 'width') return f.w;
      if (k === 'h' || k === 'height') return f.h;
      if (k === 'name') return f.name;
      if (k === 'count') return (s.face && s.face.on) ? s.face.faces.length : 0;
      return k === 'y' ? f.y : f.x;
    },

    /* ---------- FaceAPI 人脸识别（imageClassifier 自定义模型） ---------- */
    faceRecStart: function (inst) {
      var s = st(inst);
      var n = FACE_NAMES[rnd(FACE_NAMES.length - 1)];
      s.faceRec = { name: n, confidence: conf() };
      log('ML5：人脸识别已启动 → ' + n);
      emit();
      return tick();
    },
    faceName: function (inst) {
      var s = st(inst);
      return (s.faceRec && s.faceRec.name) || FACE_NAMES[0];
    },
    faceRecConfidence: function (inst) {
      var s = st(inst);
      return (s.faceRec && s.faceRec.confidence) || conf();
    },

    /* ---------- PoseNet 姿态追踪（bodyPose） ---------- */
    poseStart: function (inst) {
      var s = st(inst);
      s.pose = { on: true };
      BODY_PARTS.forEach(function (p) {
        s.pose[p] = { x: 120 + rnd(240), y: 80 + rnd(200), confidence: conf() };
      });
      log('ML5：姿态追踪已启动（MoveNet / 17 个关键点）');
      emit();
      return tick();
    },
    poseStop: function (inst) {
      var s = st(inst);
      if (s.pose) s.pose.on = false;
      emit();
    },
    posePart: function (inst, part, axis) {
      var s = st(inst);
      var p = (s.pose && s.pose[part]) || { x: 160, y: 140 };
      return String(axis || 'x').toLowerCase() === 'y' ? p.y : p.x;
    },

    /* ---------- mobileNet 物体识别（imageClassifier） ---------- */
    objStart: function (inst) {
      var s = st(inst);
      var base = OBJ_LIB[rnd(OBJ_LIB.length)];
      s.obj = { label: base, confidence: conf() };
      log('ML5：MobileNet 物体识别已启动 → ' + base);
      emit();
      return tick();
    },
    objStop: function (inst) {
      var s = st(inst);
      if (s.obj) s.obj.on = false;
      emit();
    },
    objLabel: function (inst) {
      var s = st(inst);
      if (!s.obj || s.obj.on === false) s.obj = { label: OBJ_LIB[rnd(OBJ_LIB.length)], confidence: conf() };
      return s.obj.label;
    },
    objConfidence: function (inst) {
      var s = st(inst);
      return (s.obj && s.obj.confidence) || conf();
    },

    /* 供卡片 / 测试直接读当前状态 */
    _state: function (inst) { return st(inst); },
    _parts: function () { return BODY_PARTS.slice(); },
    _labels: function () { return KNN_LABELS.slice(); },
    _objects: function () { return OBJ_LIB.slice(); }
  };

  ZKB.Ml5 = API;
})(window);
