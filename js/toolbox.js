/* ============================================================
 * toolbox.js —— 积木工具箱（动态生成：通用分类常驻，设备分类按需加载）
 * 变量 / 列表 / 自制积木 使用动态飞出分类（回调在 app.js 注册）：
 *   custom="ZKB_VARIABLE" / "ZKB_LIST" / "ZKB_PROC"
 * ============================================================ */
(function (global) {
  'use strict';
  var ZKB = global.ZKB || (global.ZKB = {});
  var C = ZKB.COLORS;

  function cat(name, colour, blocksXml, extra) {
    return '<category name="' + name + '" colour="' + colour + '" ' + (extra || '') + '>' + blocksXml + '</category>';
  }
  /* 第六十五轮：分组类别标题（掌控板 / 控制模块共用）。
     web-class 会被 Blockly 挂到 flyout 的 label 元素上，样式见 css/style.css。 */
  function grp(text) {
    return '<label text="' + text + '" web-class="zk-board-group"></label>';
  }
  /* 第六十六轮：预置下拉值的积木（如「跳出循环」「继续下一轮循环」各一块） */
  function bf(type, fields) {
    var inner = Object.keys(fields).map(function (k) {
      return '<field name="' + k + '">' + fields[k] + '</field>';
    }).join('');
    return '<block type="' + type + '">' + inner + '</block>';
  }

  /* ============================================================
   * 预置数值默认值的积木（影子块写在工具箱 XML 里）
   *
   * Blockly 原生做法：把 <shadow> 作为 <value> 子节点写进积木 XML，
   * 拖出来就自带可编辑的数字（点一下即可改 0~255）。
   *
   * ⚠ 不能在 init() 里用 connection.setShadowDom() 预置：
   *   那样影子块没有真正的父积木，Blockly 的行内渲染器取不到
   *   field.getSvgRoot()，在无头环境（jsdom）里会直接抛异常。
   * ============================================================ */
  var SHADOW_XML = {
    zk_rgb_strip: [['I', '1'], ['R', '255'], ['G', '0'], ['B', '0']],
    zk_rgb_strip_all: [['R', '255'], ['G', '0'], ['B', '0']],
    zk_rgb_strip_off: [['I', '1']],
    zk_rgb_strip_rainbow: [['START', '1'], ['N', '8'], ['MS', '100']],
    /* 第三十五轮：层级积木的数字输入也改由工具箱带出
       （积木 init() 里不能用 setShadowDom，会让 Zelos 渲染崩溃） */
    zk_look_layern: [['N', '1']],
    /* 第三十六轮：运动模块「面向 N 度方向」的角度输入同样改由工具箱带出 */
    zk_mv_pointdir: [['D', '90']],
    /* 第三十六轮：拓展设备新积木的数值输入 */
    zk_motor_set: [['S', '60']],
    zk_ultra_near: [['CM', '30']],
    zk_strip_get: [['I', '1']],
    zk_mp3_volume: [['V', '15']],
    /* 第一百零六轮：官方 bluebit MP3 积木的默认输入（音量 10、第 1 首） */
    zk_mp3_set_volume: [['V', '10']],
    zk_mp3_play_song: [['N', '1']],
    zk_parrot_led_bright: [['B', '50']],
    /* 第三十六轮：补充官方 API 能力的数值输入 */
    zk_music_pitch: [['P', '0']],
    /* 第六十六轮：官方 radio.config(channel) 是 1~13，默认给 13（广播示例用的频道） */
    zk_radio_group: [['G', '13']],
    /* 第三十七轮：LED 模块的亮度输入。
       zk_led_brightness / zk_led_bright_set 的 V 口是 input_value，
       但工具箱没带影子块，拖出来是个空口，学生没法直接填 0~100 的亮度，
       必须先去别处拖一块数字积木进来才能用。
       这里给它们带上 math_number 影子块，拖出即可点数字直接改。 */
    zk_led_brightness: [['V', '60']],
    zk_led_bright_set: [['V', '60']],
    /* 第三十六轮：逻辑「大小判断」积木的两侧。
       原来 Blockly 内置的 logic_compare 从工具箱拖出来时 A / B 是两个空口，
       学生必须先去别处找一块数字积木拖进去才能填数，
       课堂上经常卡在这里。给它带上 math_number 影子块，
       拖出来就能直接点数字改。 */
    logic_compare: [['A', '0'], ['B', '0']],
    /* 第四十五轮：把「拖出来是空口、必须再拖一块数字积木进去才能填」
       的积木一次性补齐 —— 学生拖出来就能直接点数字改。
       （影子块写在工具箱 XML 里，拖出来自带可编辑的默认值） */

    /* 控制模块：「重复执行 N 次」的次数
       controls_repeat_ext 的次数口是 input_value（空口），要带影子块；
       controls_repeat 用的是 field_number，本身就能直接点数字改，不用管。 */
    controls_repeat_ext: [['TIMES', '10']],

    /* 屏幕显示模块：绘图类积木的坐标 / 尺寸
       （口名以各积木定义里的 name 为准：
         横线用 W 表示长度、竖线用 L 表示长度、
         三角形用 X0/Y0/X1/Y1/X2/Y2、进度条用 P 表示进度、
         柱状条用 W 表示宽度） */
    zk_oled_text: [['T', '你好 掌控板', 'text'], ['X', '0'], ['Y', '0']],
    zk_oled_line: [['X1', '0'], ['Y1', '0'], ['X2', '60'], ['Y2', '30']],
    zk_oled_rect: [['X', '0'], ['Y', '0'], ['W', '40'], ['H', '20']],
    zk_oled_circle: [['X', '64'], ['Y', '32'], ['R', '16']],
    zk_oled_roundrect: [['X', '0'], ['Y', '0'], ['W', '40'], ['H', '20'], ['R', '4']],
    zk_oled_hline: [['X', '0'], ['Y', '32'], ['W', '60']],
    zk_oled_vline: [['X', '64'], ['Y', '0'], ['L', '32']],
    zk_oled_triangle: [['X0', '0'], ['Y0', '0'], ['X1', '30'], ['Y1', '0'], ['X2', '15'], ['Y2', '25']],
    zk_oled_progress: [['X', '0'], ['Y', '0'], ['W', '60'], ['H', '6'], ['P', '50']],
    zk_oled_stripbar: [['X', '0'], ['Y', '0'], ['W', '40'], ['H', '8'], ['P', '50']],
    zk_oled_pixel: [['X', '0'], ['Y', '0']],
    zk_oled_text_color_do: [['T', '你好', 'text'], ['X', '0'], ['Y', '0']],

    /* 掌控板模块：朗读内容 */
    zk_speech_speak: [['TEXT', '你好，我是掌控板', 'text']],
    /* 第四十六轮：逻辑模块的两个数值口积木。
       math_random_int 的口是 FROM / TO，
       math_constrain 的口是 VALUE / LOW / HIGH，
       全是 Blockly 内置积木，默认拖出来是三个空口，
       学生必须先去别处拖数字积木才能用。
       这里带上 math_number 影子块，拖出即可点数字直接改。 */
    math_random_int: [['FROM', '1'], ['TO', '10']],
    math_constrain: [['VALUE', '50'], ['LOW', '0'], ['HIGH', '100']],

    /* 第四十六轮：zk_constrain（把变量限制在最低值与最高值之间）
       第一个口是变量下拉（field_variable），不需要影子块；
       后两个口是数字口，带影子块让拖出来就能直接点数字改。 */
    zk_constrain: [['LOW', '0'], ['HIGH', '100']],

    /* 第四十六轮：拓展板（parrot）电机速度 / 灯亮度。
       它们的数值口是 input_value，工具箱没带影子块，
       拖出来是空口，学生没法直接填速度 / 亮度。 */
    zk_parrot_speed: [['SPD', '50']],
    zk_parrot_led: [['BR', '50']],

    /* 其它板载可输入数值的积木 */
    zk_tone: [['F', '440'], ['D', '0.5']],
    zk_music_tempo: [['BPM', '120']],
    zk_music_pitch: [['P', '0']],

    /* 第六十轮：画笔（Scratch pen）的数值口 */
    zk_pen_color_add: [['N', '10']],
    zk_pen_color_set: [['N', '50']],
    zk_pen_size_add: [['N', '1']],
    zk_pen_size_set: [['N', '5']],

    /* 第六十轮：SIoT / MQTT（湘教版八年级示例的四个参数口） */
    zk_siot_init: [
      ['CLIENT_ID', 'userA', 'text'], ['SERVER', '192.168.1.150', 'text'],
      ['IOT_USER', 'siot', 'text'], ['IOT_PWD', 'zhangkong', 'text']
    ],
    zk_mqtt_connect: [['HOST', 'mqtt.example.cn', 'text'], ['PORT', '1883']],
    zk_mqtt_pub: [['TOPIC', 'classroom/light', 'text'], ['MSG', 'on', 'text']],
    zk_when_mqtt: [['TOPIC', 'classroom/light', 'text']],
    zk_mqtt_sub: [['ADD0', '求助/1', 'text']],
    zk_when_mqtt_msg: [['MSG', '危害发生', 'text']],

    /* 第六十轮：蓝牙键盘名称 / 输入框提问 */
    zk_ble_hid: [['NAME', 'mpy_hid', 'text']],
    zk_ask: [['V', '本次消费多少元？', 'text']],

    /* 第六十轮：等待直到（条件口由学生自己接判断积木，不带影子块） */
    zk_wait_until: [],
    /* 第九十四轮：屏幕按行显示，文字口自带「你好」影子块 */
    zk_oled_text_line: [['T', '你好', 'text']],
    /* 第九十九轮：掌控板 3.0 离线语音 AI + 彩屏 5 行制 */
    zk_asr3_init: [['wakeup_word', '我在', 'text'], ['timeout', '6000']],
    zk_asr3_add: [['pinyin', 'kai deng', 'text'], ['id', '1']],
    zk_tts3_say: [['text', '你好，我是掌控板 3.0', 'text']],
    zk_tft_text_line: [['T', '你好', 'text']]
  };

  /* ============================================================
   * 第一百零四轮：屏幕显示积木的默认坐标随主控切换。
   * 掌控板（2.0）单色 OLED 是 128×64，掌控板 3.0 全彩 TFT 是 320×172；
   * 绘图积木的默认值必须落在各自屏幕的可见范围里（例如「画圆」的
   * 圆心要取屏幕中心，否则 3.0 下学生拖出来会画在左上角一小块）。
   * 这里只覆盖坐标 / 尺寸类的影子块，文字与进度等非坐标默认值沿用上表。
   * ============================================================ */
  var SHADOW_XML_3 = {
    zk_oled_text: [['T', '你好 掌控板', 'text'], ['X', '0'], ['Y', '0']],
    zk_oled_line: [['X1', '0'], ['Y1', '0'], ['X2', '160'], ['Y2', '86']],
    zk_oled_rect: [['X', '0'], ['Y', '0'], ['W', '100'], ['H', '50']],
    zk_oled_circle: [['X', '160'], ['Y', '86'], ['R', '40']],
    zk_oled_roundrect: [['X', '0'], ['Y', '0'], ['W', '100'], ['H', '50'], ['R', '10']],
    zk_oled_hline: [['X', '0'], ['Y', '86'], ['W', '160']],
    zk_oled_vline: [['X', '160'], ['Y', '0'], ['L', '86']],
    zk_oled_triangle: [['X0', '0'], ['Y0', '0'], ['X1', '80'], ['Y1', '0'], ['X2', '40'], ['Y2', '70']],
    zk_oled_progress: [['X', '0'], ['Y', '0'], ['W', '150'], ['H', '14'], ['P', '50']],
    zk_oled_stripbar: [['X', '0'], ['Y', '0'], ['W', '100'], ['H', '20'], ['P', '50']],
    zk_oled_pixel: [['X', '0'], ['Y', '0']],
    zk_oled_text_color_do: [['T', '你好', 'text'], ['X', '0'], ['Y', '0']]
  };
  /* buildToolboxXml 每次重建工具箱时写入，b() 据此选影子块表 */
  var curBoard = '';
  function screenLabel() {
    return curBoard === 'mpython3' ? '屏幕显示 · 坐标 320×172' : '屏幕显示 · 坐标 128×64';
  }
  /* 第七十二轮：工具箱里插入用户可配置的文本（SIoT 主题 / 服务器地址）时转义 */
  function escapeAttr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function b(type) {
    /* 第六十八轮：参考图里「输出」积木的口里默认就是「MQTT 收到的消息内容」，
       拖出来即可运行，不用再去别处找值块。 */
    if (type === 'zk_mqtt_output') {
      return '<block type="zk_mqtt_output"><value name="MSG">' +
        '<block type="zk_mqtt_msg"></block></value></block>';
    }
    /* 第七十二轮：MQTT 积木的默认参数 / 主题从顶栏「☁ SIoT」设置读取。
       设置里可以新建多个 Topic，这里取第一个作为拖出即用的默认值。 */
    var siot = (ZKB.SIoTConfig && ZKB.SIoTConfig.get) ? ZKB.SIoTConfig.get() : null;
    /* 第七十三轮：主题由「项目列表 / 设备列表」推导（项目ID/设备名） */
    var topic0 = 'my_topic';
    try {
      if (ZKB.SIoTConfig && ZKB.SIoTConfig.topics) topic0 = ZKB.SIoTConfig.topics()[0] || topic0;
    } catch (e) { }
    var textShadow = function (name, val) {
      return '<value name="' + name + '"><shadow type="text"><field name="TEXT">' +
        escapeAttr(val) + '</field></shadow></value>';
    };
    if (type === 'zk_siot_init') {
      return '<block type="zk_siot_init">' +
        textShadow('CLIENT_ID', siot ? siot.clientId : 'zkb_class_01') +
        textShadow('SERVER', siot ? siot.server : '127.0.0.1') +
        textShadow('IOT_USER', siot ? siot.user : 'siot') +
        textShadow('IOT_PWD', siot ? siot.pwd : 'dfrobot') + '</block>';
    }
    if (type === 'zk_when_mqtt_topic') {
      return bf('zk_when_mqtt_topic', { TOPIC: topic0 });
    }
    if (type === 'zk_when_mqtt_msg') {
      return '<block type="zk_when_mqtt_msg"><field name="TOPIC">' + escapeAttr(topic0) +
        '</field>' + textShadow('MSG', 'on') + '</block>';
    }
    if (type === 'zk_mqtt_pub') {
      return '<block type="zk_mqtt_pub">' + textShadow('TOPIC', topic0) +
        textShadow('MSG', 'on') + '</block>';
    }
    if (type === 'zk_mqtt_sub') {
      return '<block type="zk_mqtt_sub"><mutation items="1"/>' +
        textShadow('ADD0', topic0) + '</block>';
    }
    if (type === 'zk_mqtt_print') {
      return '<block type="zk_mqtt_print"><value name="MSG">' +
        '<block type="zk_mqtt_msg"></block></value></block>';
    }
    /* 第八十六轮：舵机初始化 / 设置角度默认接变量 sv，和官方示例一致 */
    if (type === 'zk_servo_init' || type === 'zk_servo_set') {
      var nameVal = '<block type="variables_get"><field name="VAR">sv</field></block>';
      if (type === 'zk_servo_init') {
        return '<block type="zk_servo_init"><field name="PIN">1</field>' +
          '<value name="NAME">' + nameVal + '</value></block>';
      }
      return '<block type="zk_servo_set"><value name="NAME">' + nameVal + '</value></block>';
    }
    /* 第八十轮：掌控IOT 平台积木
       · CLIENT_ID / USER / PASSWORD 自动带入「设备管理」生成的凭据
       · 主题默认取掌控IOT 窗口里复制出来的第一个主题 */
    if (type === 'zk_iot_setup') {
      var cred = { clientId: '', user: '', password: '' };
      try {
        var ps = (siot && siot.projects) || [];
        for (var ci = 0; ci < ps.length; ci++) {
          var d0 = ps[ci].devices && ps[ci].devices[0];
          if (!d0) continue;
          cred.clientId = d0.clientId || '';
          cred.user = d0.user || '';
          cred.password = d0.password || '';
          break;
        }
      } catch (e) { }
      return '<block type="zk_iot_setup">' +
        textShadow('CLIENT_ID', cred.clientId) +
        textShadow('USER', cred.user) +
        textShadow('PASSWORD', cred.password) + '</block>';
    }
    if (type === 'zk_iot_publish') {
      return '<block type="zk_iot_publish">' + textShadow('MSG', 'hello') +
        textShadow('TOPIC', topic0) + '</block>';
    }
    if (type === 'zk_iot_received') {
      return bf('zk_iot_received', { TOPIC: escapeAttr(topic0) });
    }
    if (type === 'zk_iot_print') {
      return '<block type="zk_iot_print"><value name="MSG">' +
        '<block type="zk_iot_message"></block></value></block>';
    }
    if (type === 'zk_iot_last_will') {
      return '<block type="zk_iot_last_will">' + textShadow('TOPIC', topic0) +
        textShadow('MSG', 'set it before connected') + '</block>';
    }
    /* 第七十轮：逻辑模块的「文本判断」预置组合。
       内置 logic_compare 的两个口本身不限类型，但工具箱里拖出来是「0 = 0」，
       学生要判断 MQTT 消息 / 文本得先删掉两块数字、再去别处找文本块，
       课堂上很容易卡住。这里直接给出参考图里的成品组合。 */
    if (type === 'logic_compare_text') {
      return '<block type="logic_compare"><field name="OP">EQ</field>' +
        '<value name="A"><block type="zk_mqtt_msg"></block></value>' +
        '<value name="B"><shadow type="text"><field name="TEXT">on</field></shadow></value>' +
        '</block>';
    }
    /* 第七十九轮：原来预置「abc = abc」像两句废话，学生不知道怎么用。
       改成左口留空（提示把「MQTT 收到的消息内容」或其它文本块接进来），
       右口给一个常用值；同时补一块「不等于」，两个运算符一步拖出。 */
    if (type === 'logic_compare_text2') {
      return '<block type="logic_compare"><field name="OP">EQ</field>' +
        '<value name="A"><shadow type="text"><field name="TEXT"></field></shadow></value>' +
        '<value name="B"><shadow type="text"><field name="TEXT">on</field></shadow></value>' +
        '</block>';
    }
    if (type === 'logic_compare_text_ne') {
      return '<block type="logic_compare"><field name="OP">NEQ</field>' +
        '<value name="A"><shadow type="text"><field name="TEXT"></field></shadow></value>' +
        '<value name="B"><shadow type="text"><field name="TEXT">off</field></shadow></value>' +
        '</block>';
    }
    if (type === 'text') return bf('text', { TEXT: 'on' });
    /* 第一百零六轮：官方 MP3 初始化默认 TX=P16、RX 不接、串口 1 */
    if (type === 'zk_mp3_init') return bf('zk_mp3_init', { TX: '16', RX: '-', COMNUM: '1' });
    /* 第一百零四轮：3.0 用 320×172 坐标下的默认值 */
    var sh = (curBoard === 'mpython3' && SHADOW_XML_3[type]) || SHADOW_XML[type];
    if (!sh) return '<block type="' + type + '"></block>';
    var inner = sh.map(function (p) {
      /* p = [口名, 默认值, 影子块类型(可选)] */
      var st = p[2] || 'math_number';
      var fld = st === 'math_number' ? '<field name="NUM">' + p[1] + '</field>'
        : (st === 'text' ? '<field name="TEXT">' + p[1] + '</field>'
          : '<field name="BOOL">' + p[1] + '</field>');
      return '<value name="' + p[0] + '"><shadow type="' + st + '">' +
        fld + '</shadow></value>';
    }).join('');
    return '<block type="' + type + '">' + inner + '</block>';
  }

  /* ============================================================
 * 分类结构（顺序即左侧显示顺序）：
 *   1. 控制     —— 运行入口 / 条件判断 / 等待 / 循环 / 循环控制 / 停止 / 打印
 *   2. 逻辑     —— 比较 / 文本判断 / 文本 / 数学运算
 *   3. 屏幕显示 —— OLED 绘图 + 屏幕图片/表情
 *   4. 运动     —— 舞台元素位移 / 方向（Scratch motion）
 *   5. 外观     —— 舞台背景 + 元素显示 / 大小 / 特效 / 层级
 *   6. 变量     —— 变量 + 列表（动态飞出）
 *   7. 掌控板   —— 事件 / 彩灯 / 板载传感器 / 声音与音乐 / 语音 / 引脚
 *   8. 高级     —— 数据集合 / 文件串口 / 自制积木（默认折叠，点击展开）
 *
 *   第七十一轮：文本从高级移入逻辑；MQTT 消息块退回 MQTT 设备分类；
 *   「如果…否则」移到控制；掌控板事件类积木全部回到掌控板分类；
 *   控制分类新增「当点击运行按钮时」入口。
 *
 *   第六十三轮：按用户指定的完整顺序重排为
 *     控制 → 逻辑 → 屏幕显示 → 运动 → 外观 → 变量 → 掌控板 → 高级
 *   第六十五轮：掌控板不再拆成 6 个折叠子分类，改回单分类 + 分组标签。
 * ============================================================ */

  /* 通用分类（常驻） */
  /* 第九十九轮：主控 = 掌控板 3.0 时，掌控板分类正下方追加
     「离线语音AI」分类（官方 esp32s3ASR* / esp32s3TTS* 的等价积木）。 */
  function offlineAICategory() {
    return cat('离线语音AI', C.offlineAI,
      grp('语音识别') +
      b('zk_asr3_init') + b('zk_asr3_add') + b('zk_asr3_clear') +
      b('zk_asr3_update') + b('zk_asr3_id') +
      grp('语音合成') +
      b('zk_tts3_init') + b('zk_tts3_say'));
  }

  function commonCategories(board) {
    var is3 = board === 'mpython3';
    return '' +
      /* ---- 1. 控制 ----
         第六十六轮：按类别给每组积木上方加标题（与掌控板同一套 grp()），
         并把掌控板里重复的「事件程序」隐藏、把「按键被按下 / 按键被触摸」迁到这里。
         第六十七轮：无线广播积木从控制模块移回拓展设备分类 ——
         只有先在拓展库添加「无线广播」设备，积木区才出现那 7 块积木。
         第七十一轮：掌控板事件类积木迁回掌控板分类，这里改为网页运行入口
         「当点击运行按钮时」；「如果…否则」也从逻辑模块移到这里。 */
      cat('控制', C.control,
        /* 第七十一轮：掌控板的四个事件帽子与「按键/触摸被按下？」都移到掌控板分类。
           这里只留网页运行入口「当点击运行按钮时」——点右上角 ▶ 即执行它下面的程序。 */
        grp('事件程序') +
        b('zk_when_run') +
        /* 「如果…否则」从逻辑模块移来，和循环 / 等待等控制流放在一起更好找 */
        grp('条件判断') +
        b('controls_if') + b('controls_ifelse') +
        grp('等待') +
        b('zk_wait_sec') + b('zk_wait_ms') + b('zk_wait_until') +
        grp('循环') +
        b('controls_repeat_ext') + b('controls_forever') +
        /* 第八十七轮：默认「重复直到条件满足」，仍可在积木里下拉切换 */
        bf('controls_whileUntil', { MODE: 'UNTIL' }) + b('controls_for') +
        grp('循环控制') +
        /* 原来只放一块默认「跳出循环」，学生不知道下拉里还有「继续下一轮循环」；
           现在两块都预置好，直接拖即可。 */
        bf('controls_flow_statements', { FLOW: 'BREAK' }) +
        bf('controls_flow_statements', { FLOW: 'CONTINUE' }) +
        grp('停止') +
        b('zk_stop_all') +
        grp('输出与计时') +
        b('zk_print') + b('zk_time_tick')) +

      /* ---- 2. 逻辑（含文本与数学运算） ----
         第七十一轮：文本积木从「高级 → 文本」整体搬到这里；
         MQTT 消息相关积木（zk_mqtt_msg 与嵌套它的成品组合）退回 MQTT 设备分类；
         controls_if / controls_ifelse 移到控制模块。 */
      cat('逻辑', C.logic,
        grp('条件与判断') +
        b('logic_compare') + b('logic_operation') +
        b('logic_negate') + b('logic_boolean') + b('logic_null') + b('logic_ternary') +
        /* 第七十轮：比较积木也能比文本。保留纯文本比较组合，
           下拉里的 = ≠ < ≤ > ≥ 来自内置 logic_compare。 */
        grp('文本判断') +
        b('logic_compare_text2') + b('logic_compare_text_ne') +
        /* 第七十一轮：原高级分类「文本」里的 7 块整体移入逻辑模块 */
        grp('文本') +
        b('text') + b('text_join') + b('text_append') + b('text_length') +
        b('text_isEmpty') + b('text_charAt') + b('text_indexOf') +
        grp('数学运算') +
        b('math_number') + b('math_arithmetic') + b('math_random_int') +
        /* 第四十六轮：「把（）限制在最低（）到最高（）之间」改用自建的
           zk_constrain —— 第一个口是**变量下拉**（不是数字口），
           后面两个口才可以直接输入数字。
           内置的 math_constrain 三个口全是数字口，改不了结构，
           它的定义仍保留（兼容老工程与官方 mxml 的 hunan_map）。 */
        b('zk_constrain') +
        /* 第四十九轮：区间映射（教材六年级「按量自动投喂器 / 声光贺卡」用） */
        b('zk_map_value') +
        b('math_modulo') + b('math_round') +
        b('math_number_property') + b('math_trig') + b('math_constant')) +

      /* ---- 3. 屏幕显示（含图片与表情） ---- */
      cat('屏幕显示', C.oled,
        /* 第一百零四轮：分类里先写清当前主控的逻辑坐标，
           学生填 x/y 时不会把 3.0 的 320×172 当成 128×64 */
        grp(screenLabel()) +
        /* 第四十八轮：把「清空屏幕」和「全屏 点亮/熄灭」合成一块
           「屏幕 %1」，下拉里有 清空 / 全亮 / 黑底 / 白底 四个选项。
           旧的两块积木定义仍在 blocks-defs 里（兼容老工程与官方 mxml），
           只是不再显示在工具箱。 */
        b('zk_oled_screen') +
        b('zk_oled_text') +
        /* 第九十四轮：按行显示 / 按行清除（2.0 单色 OLED 最多 4 行）
           第九十九轮：3.0 全彩 TFT 换成 1~5 行 + 颜色下拉的专属积木 */
        (is3 ? b('zk_tft_text_line') + b('zk_tft_clear_line')
          : b('zk_oled_text_line') + b('zk_oled_clear_line')) +
        b('zk_oled_pixel') + b('zk_oled_line') + b('zk_oled_rect') +
        b('zk_oled_circle') + b('zk_oled_invert') + b('zk_oled_show') +
        b('zk_oled_text_color') + b('zk_oled_text_color_do') +
        b('zk_oled_roundrect') + b('zk_oled_hline') + b('zk_oled_vline') +
        b('zk_oled_triangle') + b('zk_oled_progress') + b('zk_oled_stripbar') +
        /* 图片 / 表情（原「屏幕图片」分类，已合并） */
        b('zk_oled_image') + b('zk_oled_face')) +

      /* ---- 4. 运动（第三十轮，对齐 Scratch motion） ----
         方向 0°正上 / 90°正右 / 180°正下 / 270°正左，坐标以舞台中心为原点 */
      cat('运动', C.stage_motion,
        /* 位移（第三十五轮：前进 / 后退两块已删除，用「移动步数」+「方向设为」组合） */
        b('zk_mv_steps') +
        b('zk_mv_goto') + b('zk_mv_random') + b('zk_mv_glide') +
        /* 坐标读写 */
        b('zk_mv_changex') + b('zk_mv_changey') +
        b('zk_mv_setx') + b('zk_mv_sety') +
        b('zk_mv_x') + b('zk_mv_y') +
        /* 转向（第三十五轮：带方向盘的 zk_mv_face 已删除） */
        b('zk_mv_turnright') + b('zk_mv_turnleft') +
        b('zk_mv_pointdir') + b('zk_mv_pointto') + b('zk_mv_dir') +
        b('zk_mv_bounce')) +

      /* ---- 5. 外观（第三十轮，对齐 Scratch looks） ---- */
      cat('外观', C.stage_looks,
        /* 第六十二轮：舞台背景（纯白等），放在外观最前面 ——
           画几何图形 / 做白底课件第一步就是先把背景刷白 */
        b('zk_bg_color') + b('zk_bg_preset') + b('zk_bg_image') +
        b('zk_look_show') + b('zk_look_hide') + b('zk_look_visible') +
        b('zk_look_setsize') + b('zk_look_chsize') + b('zk_look_size') +
        b('zk_look_opacity') + b('zk_look_ghost') +
        b('zk_look_colorfx') + b('zk_look_cleareffects') +
        /* 叠放层级（第三十二轮从控制模块迁来，第三十五轮四块融合为一块下拉） */
        b('zk_look_layerop') + b('zk_look_layern') +
        b('zk_look_layer') + b('zk_look_layercount')) +

      /* ---- 6. 变量（含列表，动态飞出） ---- */
      '<category name="变量" colour="' + C.variable + '" custom="ZKB_VARIABLE"></category>' +

      /* ---- 7. 掌控板（单分类，积木上方显示类别）----
         第六十五轮：不再折叠显示，所有积木放回**同一个分类**平铺，
         每组上方用 <label> 标出类别；第七十一轮按用户要求把
         「当启动时 / 当按键按下 / 当触摸 / 当摇晃 / 按键被按下？/ 触摸被触摸？」
         六块全部迁回这里，现为 事件程序 / 彩灯 / 板载传感器 / 声音与音乐 /
         语音识别与朗读 / 引脚与 ADC 共 6 组。
         顺序仍是 控制→逻辑→屏幕显示→运动→外观→变量→掌控板→高级。 */
      cat('掌控板', C.rgb,
        /* 第七十一轮：按用户要求，掌控板专属的事件帽子与「按键 / 触摸被按下？」
           全部回到掌控板分类；控制模块只留网页运行入口。 */
        grp('事件程序') +
        b('zk_when_start') + b('zk_when_btn') + b('zk_when_touch') + b('zk_when_shake') +
        b('zk_is_btn') + b('zk_is_touch') +
        grp('彩灯') +
        b('zk_rgb_one') + b('zk_rgb_rgb') + b('zk_rgb_off_one') +
        b('zk_rgb_brightness') + b('zk_rgb_get') + b('zk_rgb_get_brightness') +
        grp('板载传感器') +
        b('zk_light') + b('zk_sound') + b('zk_accel') + b('zk_tilt') +
        b('zk_is_shake') +
        grp('声音与音乐') +
        b('zk_note') + b('zk_tone') + b('zk_music_stop') +
        b('zk_music_tempo') + b('zk_music_get_tempo') +
        b('zk_music_pitch') + b('zk_music_reset') + b('zk_music_play') +
        b('zk_music_melody') +
        grp('语音识别与朗读') +
        b('zk_speech_recognize') + b('zk_speech_text') +
        b('zk_speech_conf') + b('zk_speech_is') +
        b('zk_speech_speak') + b('zk_speech_stop') +
        b('zk_speech_speaking') + b('zk_speech_done') +
        grp('引脚与 ADC') +
        b('zk_pin_dout') + b('zk_pin_pwm') + b('zk_pin_din') + b('zk_pin_ain') +
        b('zk_adc_read')) +

      /* ---- 7.5 离线语音AI（仅掌控板 3.0；紧跟掌控板分类下方）---- */
      (is3 ? offlineAICategory() : '') +

      /* ---- 8. 高级（文本 / 数据集合 / 文件串口 / 自制积木）----
         子分类始终存在于工具箱 XML 中（Blockly 不支持运行时动态插入分类），
         由 app.js 通过 zk-adv-child 标记 + CSS 控制显示/隐藏，
         这样展开/折叠都是纯样式切换，稳定可靠。 */
      '<category name="高级" colour="' + C.advanced + '" custom="ZKB_ADVANCED"></category>' +
      advancedChildren();
  }

  /* 高级分组展开后显示的子分类 */
  function advancedChildren() {
    return '' +
      /* 第七十一轮：文本积木已整体移入「逻辑」分类，高级里不再重复出现 */
      '<category name="数据集合" colour="' + C.data + '" custom="ZKB_DATA" zk-adv-child="1"></category>' +
      '<category name="文件串口" colour="' + C.file + '" custom="ZKB_FILE" zk-adv-child="1"></category>' +
      '<category name="自制积木" colour="' + C.procedure + '" custom="ZKB_PROC" zk-adv-child="1"></category>';
  }

  /* 设备分类（按 id 取对应颜色与积木） */
  var DEVICE_CAT = {
    dht: { name: '温湿度', colour: C.dht, types: ['zk_dht_measure', 'zk_dht_val',
      'zk_dht_temp', 'zk_dht_hum', 'zk_dht_dew', 'zk_dht_ok',
      /* 第三十六轮：DS18B20 单总线温度传感器 */
      'zk_ds18_temp', 'zk_ds18_ok'] },
    ultrasonic: { name: '超声波', colour: C.ultra, types: ['zk_ultra', 'zk_ultra_cm',
      'zk_ultra_mm', 'zk_ultra_near'] },
    /* 第八十六轮：educore 官方舵机三件套（初始化 / 设置角度 / 读角度 / 停止） */
    servo: { name: '舵机', colour: C.servo, types: ['zk_servo_init', 'zk_servo_set',
      'zk_servo', 'zk_servo_get', 'zk_servo_off'] },
    ir: { name: '红外', colour: C.ir, types: ['zk_ir', 'zk_when_ir'] },
    /* 第三十六轮：人体红外传感器（PIR） */
    pir: { name: '人体红外', colour: C.ir, types: ['zk_pir', 'zk_pir_count', 'zk_pir_reset'] },
    heater: { name: '加热元件', colour: C.heater, types: ['zk_heat', 'zk_heat_power'] },
    /* 第二十二轮：探测/行人相关积木一并归入「小车」分类，
       「控制」里只保留位置/层级/大小/方向四个舞台元素通用积木 */
    /* 第二十二轮：只保留「探测前方元素」；
       「让元素从上往下走 / 元素走到终点了吗」已移出（改用控制模块的
       「把元素移动到 x,y」调整 Y 坐标实现上下移动）。
       注意：blocks-defs / gen-sim 仍保留这两个块的定义，
       以便旧工程里的积木能正常打开（只是不再显示在积木区）。 */
    car: {
      name: '小车', colour: C.car,
      types: ['zk_car', 'zk_car_wheels', 'zk_car_dist', 'zk_front_has']
    },
    /* 巡线小车（第十四轮）：电机 + 循迹器 + 超声波，仅在拓展库添加后显示 */
    traceCar: { name: '巡线小车', colour: C.car, types: ['zk_trace_motor', 'zk_trace_auto', 'zk_trace_line', 'zk_trace_dist'] },
    /* 机器人（巡线/送餐）：仅在拓展库添加「机器人」模型后显示 */
    robot: { name: '机器人', colour: C.robot, types: ['zk_robot_go', 'zk_robot_speed', 'zk_robot_ground', 'zk_robot_dist', 'zk_robot_cam', 'zk_robot_asr'] },
    motor: { name: '直流电机', colour: C.motor, types: ['zk_motor', 'zk_motor_stop',
      'zk_motor_get_speed', 'zk_motor_set',
      /* 第三十六轮：恢复拓展板 parrot 官方 API 积木
         （第二十六轮曾移除，本轮按「完善电机/马达积木」的需求加回）
         第四十六轮：拓展板「灯」相关的两块移到了 LED 模块分类，
         这里只留电机相关的（转速 / 读取 / 停止）。 */
      'zk_parrot_speed', 'zk_parrot_get', 'zk_parrot_stop'] },
    pump: { name: '水泵', colour: C.pump, types: ['zk_pump', 'zk_pump_power',
      'zk_pump_on', 'zk_pump_get_power', 'zk_pump_flow'] },
    color: { name: '颜色识别', colour: C.color, types: ['zk_color_rgb', 'zk_color_seen'] },
    camera: {
      name: 'AI 摄像头', colour: C.camera, types: ['zk_camera_result', 'zk_camera_seen'],
      /* 第二十三轮：AI 视觉三大能力（文字 / 人脸 / 物体），
         仅在已添加「AI 摄像头」设备时出现 */
      children: [
        { name: '文字识别', colour: '#37474f', types: [
          'zk_vision_ocr_start', 'zk_vision_ocr_text', 'zk_vision_ocr_number'
        ] },
        { name: '人脸识别', colour: '#5d4037', types: [
          'zk_vision_face_register', 'zk_vision_face_verify',
          'zk_vision_face_name', 'zk_vision_face_gender', 'zk_vision_face_bio',
          'zk_vision_face_emotion', 'zk_vision_face_emotion_text'
        ] },
        { name: '物体识别', colour: '#33691e', types: [
          'zk_vision_obj_start', 'zk_vision_obj_car', 'zk_vision_obj_animal',
          'zk_vision_obj_plant', 'zk_vision_obj_dish', 'zk_vision_obj_fruit',
          'zk_vision_confidence'
        ] },
        /* 第三十五轮：场景 / 手写 / 速算 / 人脸属性 */
        { name: '场景与手写', colour: '#00695c', types: [
          'zk_vision_scene_start', 'zk_vision_scene_result',
          'zk_vision_handwrite_start', 'zk_vision_handwrite_text',
          'zk_vision_calc_start', 'zk_vision_calc_text',
          'zk_vision_calc_answer', 'zk_vision_calc_correct',
          'zk_vision_face_count', 'zk_vision_face_attr'
        ] },
        /* 第三十五轮：K210 板上预置模型（本地推理，不依赖网络） */
        { name: '板上模型', colour: '#4527a0', types: [
          'zk_k210_kpu_load', 'zk_k210_face_detect', 'zk_k210_face_num',
          'zk_k210_face_x', 'zk_k210_face_y', 'zk_k210_face_w', 'zk_k210_face_h',
          'zk_k210_face_value', 'zk_k210_obj_detect', 'zk_k210_obj_label',
          'zk_k210_obj_count', 'zk_k210_obj_value', 'zk_k210_digit'
        ] }
      ]
    },
    mic: { name: '麦克风', colour: C.mic, types: ['zk_mic'] },
    lightExt: { name: '光线传感器', colour: C.light, types: ['zk_ambient',
      'zk_light_raw', 'zk_light_pct', 'zk_light_bright'] },
    soil: { name: '土壤湿度', colour: C.soil, types: ['zk_soil', 'zk_soil_pct',
      'zk_soil_wet', 'zk_soil_raw'] },
    pm25: { name: 'PM2.5', colour: C.pm25, types: ['zk_pm25', 'zk_pm25_level',
      'zk_pm25_value', 'zk_pm25_good', 'zk_pm25_harm'] },
    baro: { name: '气压传感器', colour: C.baro, types: ['zk_pressure', 'zk_altitude',
      'zk_pressure_pa', 'zk_temp', 'zk_pressure_hpa'] },
    button: { name: '按键模块', colour: C.extbtn, types: ['zk_ext_btn', 'zk_ext_btn_pressed',
      'zk_ext_btn_count', 'zk_ext_btn_reset'] },
    fan: { name: '风扇', colour: C.fan, types: ['zk_fan', 'zk_fan_power'] },
    /* —— DFRobot 新增硬件 —— */
    tracker: { name: '巡线传感器', colour: C.dht, types: ['zk_tracker_read', 'zk_tracker_state'] },
    powerMeter: { name: '数字功率计', colour: C.dht, types: ['zk_power_read'] },
    gravity: { name: 'AS7341 颜色', colour: C.color, types: ['zk_gravity_read'] },
    angle: { name: '角度传感器', colour: C.analog, types: ['zk_angle_read'] },
    irTx: { name: '红外发射', colour: C.ir, types: ['zk_ir_send'] },
    irRx: { name: '红外接收', colour: C.ir, types: ['zk_ir_receive'] },
    relay: { name: '数字继电器', colour: C.heater, types: ['zk_relay'] },
    ledModule: {
      name: 'LED 模块', colour: C.heater,
      types: ['zk_led_brightness', 'zk_led_on', 'zk_led_off',
        'zk_led_bright_set', 'zk_led_is_on', 'zk_led_get_bright',
        /* 第四十六轮：把拓展板「灯」积木（原在直流电机分类）挪到这里。
           拓展板电机口当灯用（parrot.led_on / led_off）本质是 LED 控制，
           放在 LED 模块分类里学生更好找。 */
        'zk_parrot_led', 'zk_parrot_led_bright']
    },
    rgbStrip: { name: 'RGB 灯带', colour: C.rgb, types: ['zk_rgb_strip', 'zk_rgb_strip_all',
      'zk_rgb_strip_off', 'zk_rgb_strip_rainbow', 'zk_strip_count', 'zk_strip_get',
      'zk_strip_all_off', 'zk_strip_rainbow_stop'] },
    /* 第三十六轮：MP3 模块（DFRobot UART 音乐模块）
       第一百零六轮：补上官方 bluebit MP3 的 5 块积木（初始化 / 音量 /
       播放第 N 首 / 播放控制 / 播放模式），并把它们排在最前面。 */
    mp3: { name: 'MP3 模块', colour: C.music, types: [
      'zk_mp3_init', 'zk_mp3_set_volume', 'zk_mp3_play_song',
      'zk_mp3_cmd', 'zk_mp3_play_mode',
      'zk_mp3_play', 'zk_mp3_stop',
      'zk_mp3_volume', 'zk_mp3_playing'] },
    remote: { name: '红外遥控器', colour: C.ir, types: ['zk_remote_key', 'zk_remote_dir', 'zk_buzzer'] },
    /* —— 通讯网络 —— */
    /* 第六十七轮：无线广播积木回到设备分类 —— 在拓展库添加「无线广播」后，
       左侧才出现该分类及其 7 块积木（控制模块不再常驻，避免重复）。 */
    radio: {
      name: '无线广播', colour: C.net,
      types: ['zk_radio_on', 'zk_radio_group', 'zk_radio_send',
        'zk_when_radio', 'zk_when_radio_msg', 'zk_radio_msg', 'zk_radio_receive']
    },
    wifi: { name: 'WiFi', colour: C.net, types: ['zk_wifi_connect', 'zk_wifi_ok'] },
    ntp: { name: 'NTP 网络时间', colour: C.net, types: ['zk_ntp_sync', 'zk_time_now'] },
    /* 第七十三轮：按参考图收敛为 7 块常用积木 + 1 个「MQTT 消息」值块。
       直连写法 zk_mqtt_connect、旧版 zk_when_mqtt（值口版主题）、
       语句版 zk_mqtt_msg_do、弹窗版 zk_mqtt_output 都不再出现在积木区，
       但定义仍保留 —— 老工程打开时积木不会变成「未定义」。 */
    mqtt: {
      name: 'MQTT', colour: C.net,
      types: ['zk_siot_init', 'zk_mqtt_do_connect', 'zk_mqtt_ok',
        'zk_mqtt_sub', 'zk_mqtt_pub', 'zk_when_mqtt_topic', 'zk_when_mqtt_msg',
        'zk_mqtt_msg',
        /* 第七十四轮：打印 MQTT 消息（参考图「打印 [MQTT消息]」） */
        'zk_mqtt_print']
    },
    /* 第八十轮：掌控IOT 平台（拓展库「通讯网络 → 掌控IOT」） */
    iot: {
      name: '掌控IOT', colour: C.iot,
      types: ['zk_iot_setup', 'zk_iot_connect', 'zk_iot_connected',
        'zk_iot_publish', 'zk_iot_received', 'zk_iot_message',
        'zk_iot_print', 'zk_iot_disconnect', 'zk_iot_last_will']
    },
    /* 第六十轮：蓝牙（BLE HID 键盘/鼠标，无线，不需要接线） */
    ble: {
      name: '蓝牙', colour: C.net,
      types: ['zk_ble_hid', 'zk_ble_connected', 'zk_ble_key', 'zk_ble_mouse']
    },
    asr: { name: 'WiFi语音识别', colour: C.net, types: ['zk_asr_text'] },
    weather: { name: '天气', colour: C.net, types: ['zk_weather_init', 'zk_weather'] },
    /* —— 第二十九轮：八年级新增硬件 —— */
    magnetic: {
      name: '磁场传感器', colour: C.onboard,
      types: ['zk_magnetic_init', 'zk_magnetic_calibrate', 'zk_magnetic_peeling', 'zk_magnetic_heading']
    },
    gps: {
      name: '卫星定位', colour: C.net,
      types: ['zk_gps_init', 'zk_gps_parse', 'zk_gps_data', 'zk_gps_ready']
    },
    qrcode: { name: '二维码', colour: C.oled, types: ['zk_qrcode'] },
    /* 第八十六轮：初始化 / 阻塞·非阻塞读取 / 等待秒数读取 / 取序列号 */
    rfid: { name: 'RFID 射频卡', colour: C.color, types: ['zk_rfid_init', 'zk_rfid_scan',
      'zk_rfid_scan_wait', 'zk_rfid_id'] },
    /* 第九十四轮：心率血氧模块（MAX30102 / bluebit） */
    heartRate: {
      name: '心率血氧模块', colour: C.heart,
      types: ['zk_hr_init', 'zk_hr_measure', 'zk_hr_result']
    },
    speech2: { name: '离线语音识别', colour: C.mic, types: ['zk_speech2_init', 'zk_speech2_result'] },
    /* 第六十轮：画笔（拓展库「其他」类别里的设备，非硬件）。
       分类名用「画笔」，与 Scratch 一致；积木只作用于舞台。 */
    /* 第六十八轮：水质监测两件套（模拟量，接到 P0 / P1 后由引脚积木读值） */
    tds: {
      name: 'TDS 水质传感器', colour: C.analog,
      types: ['zk_pin_ain', 'zk_tds_read']
    },
    oxygen: {
      name: '溶解氧传感器', colour: C.analog,
      types: ['zk_pin_ain', 'zk_oxygen_read']
    },
    /* 第六十二轮：雨滴传感器（AO 模拟量接 P0，用引脚积木读雨量） */
    rain: {
      name: '雨滴传感器', colour: C.analog,
      types: ['zk_pin_ain', 'zk_rain_read', 'zk_rain_wet']
    },
    /* 第七十轮：水位传感器 / 旋钮电位器 / 有源蜂鸣器 */
    water: {
      name: '水位传感器', colour: C.analog,
      types: ['zk_pin_ain', 'zk_water_read', 'zk_water_pct']
    },
    knob: {
      name: '旋钮电位器', colour: C.analog,
      types: ['zk_pin_ain', 'zk_knob_read', 'zk_knob_pct']
    },
    activeBuzzer: {
      name: '有源蜂鸣器', colour: C.key,
      types: ['zk_pin_dout', 'zk_active_buzzer_on',
        'zk_active_buzzer_off', 'zk_active_buzzer_state']
    },
    /* 第七十三轮：机器学习(ML5) —— 摄像头 + 五类视觉能力（按 Mind+ 分组） */
    ml5: {
      name: '机器学习(ML5)', colour: C.ml5, types: [],
      children: [
        { name: '摄像头', colour: '#d81b60', types: [
          'zk_ml5_cam_show', 'zk_ml5_cam_onoff', 'zk_ml5_cam_select',
          'zk_ml5_cam_alpha', 'zk_ml5_cam_snap', 'zk_ml5_draw'
        ] },
        { name: 'KNN物体分类', colour: '#c2185b', types: [
          'zk_ml5_knn_init', 'zk_ml5_knn_tag_cam', 'zk_ml5_knn_tag_files',
          'zk_ml5_knn_train', 'zk_ml5_knn_detect', 'zk_ml5_knn_result',
          'zk_ml5_knn_clear_tag', 'zk_ml5_knn_clear',
          'zk_ml5_knn_load', 'zk_ml5_knn_save'
        ] },
        { name: 'FaceAPI人脸追踪', colour: '#e6357a', types: [
          'zk_ml5_face_init', 'zk_ml5_face_mark', 'zk_ml5_face_count',
          'zk_ml5_face_point'
        ] },
        { name: 'FaceAPI人脸识别', colour: '#ad1457', types: [
          'zk_ml5_rec_init', 'zk_ml5_rec_cam', 'zk_ml5_rec_files',
          'zk_ml5_rec_once', 'zk_ml5_rec_result', 'zk_ml5_rec_conf'
        ] },
        { name: 'PoseNet姿态追踪', colour: '#8e24aa', types: [
          'zk_ml5_pose_init', 'zk_ml5_pose_mark', 'zk_ml5_pose_point'
        ] },
        { name: 'mobileNet物体识别', colour: '#6a1b9a', types: [
          'zk_ml5_obj_init', 'zk_ml5_obj_run', 'zk_ml5_obj_result',
          'zk_ml5_obj_conf'
        ] }
      ]
    },
    pen: {
      name: '画笔', colour: C.pen,
      types: ['zk_when_run', 'zk_pen_clear', 'zk_pen_stamp',
        'zk_pen_down', 'zk_pen_up', 'zk_pen_color_to',
        'zk_pen_color_add', 'zk_pen_color_set',
        'zk_pen_size_add', 'zk_pen_size_set']
    }
  };

  function deviceCategory(id) {
    var base = (ZKB.baseOf ? ZKB.baseOf(id) : id);
    var info = DEVICE_CAT[base];
    if (!info) return '';
    /* 第十四轮：每类设备只允许添加 1 个，分类名与积木均不再带序号 */
    /* 第六十六轮：types 为空表示积木已常驻通用分类，不再生成空设备分类 */
    if (!info.types.length && !(info.children && info.children.length)) return '';
    var blocks = info.types.map(b).join('');
    /* 第二十三轮：有子分类的设备（如 AI 摄像头）展开为飞出层 */
    if (info.children && info.children.length) {
      var kids = info.children.map(function (c) {
        return cat(c.name, c.colour, c.types.map(b).join(''));
      }).join('');
      return cat(info.name, info.colour, kids);
    }
    return cat(info.name, info.colour, blocks);
  }

  /* 分类名 → 主色 映射：作为取色兜底，保证任何环境下都能取到分类色。
   与各分类实际使用的 colour 保持同源（见下方 buildToolboxXml 的 colour 值）。 */
  ZKB.CAT_PALETTE = (function () {
    var m = {};
    /* 通用分类（当前结构） */
    ['控制', '逻辑', '屏幕显示', '变量', '掌控板', '离线语音AI', '高级',
      '运动', '外观',
      '文本', '数据集合', '文件串口', '自制积木'].forEach(function (n) {
        m[n] = null;   /* 运行时由 buildToolboxXml 的 colour 填充 */
      });
    /* 设备分类 */
    Object.keys(DEVICE_CAT).forEach(function (id) {
      m[DEVICE_CAT[id].name] = DEVICE_CAT[id].colour;
      /* 子分类（如 AI 摄像头的文字/ 人脸 / 物体识别）也登记 */
      var kids = DEVICE_CAT[id].children;
      if (kids && kids.length) kids.forEach(function (c) { m[c.name] = c.colour; });
    });
    return m;
  })();

  /* 高级分组展开后需要插入的子分类 XML */
  ZKB.buildAdvancedXml = function () {
    return advancedChildren();
  };

  /**
   * 根据已添加的设备列表生成完整工具箱 XML
   * @param {string[]} devices 已添加的设备 id 列表
   * @param {string} board 当前主控（'mpython3' = 掌控板 3.0）
   */
  ZKB.buildToolboxXml = function (devices, board) {
    curBoard = board || '';
    var body = commonCategories(board);
    (devices || []).forEach(function (id) {
      body += deviceCategory(id);
    });
    /* 同步填充分类调色板（供取色兜底） */
    var re = /<category name="([^"]+)" colour="([^"]+)"/g, m2;
    while ((m2 = re.exec(body)) !== null) ZKB.CAT_PALETTE[m2[1]] = m2[2];
    /* 高级子分类也登记调色板 */
    var reA = /<category name="([^"]+)" colour="([^"]+)"/g, m3;
    var adv = advancedChildren();
    while ((m3 = reA.exec(adv)) !== null) ZKB.CAT_PALETTE[m3[1]] = m3[2];
    return '<xml id="zkToolbox" style="display:none">' + body + '</xml>';
  };

  // 默认工具箱（无拓展设备）
  ZKB.TOOLBOX_XML = ZKB.buildToolboxXml([]);

  /* ============================================================
   * 分类配色同步
   * Blockly 默认给分类行的左侧图标上色（.blocklyTreeIcon 的行内
   * background-color），但行背景仍是用 CSS 渐变画的灰白色，
   * 导致「色条」与「文字下方填充色」两套颜色各走各的。
   * 这里统一以图标色为唯一数据源：读取每行图标色 → 派生出行背景
   * 与飞出层背景，并随工具箱重建 / 选中切换自动重刷。
   * ============================================================ */

  /* ---- 颜色工具：hex → rgb / rgb → hex / 混合 / 亮度判断 ---- */
  function parseHex(c) {
    if (!c) return null;
    c = String(c).trim();
    var m3 = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
    if (m3) return [parseInt(m3[1] + m3[1], 16), parseInt(m3[2] + m3[2], 16), parseInt(m3[3] + m3[3], 16)];
    var m6 = /^#?([0-9a-f]{6})$/i.exec(c);
    if (m6) {
      var n = parseInt(m6[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    var m8 = /^#?([0-9a-f]{8})$/i.exec(c);
    if (m8) {
      var n8 = parseInt(m8[1].slice(0, 6), 16);
      return [(n8 >> 16) & 255, (n8 >> 8) & 255, n8 & 255];
    }
    return null;
  }
  function toHex(rgb) {
    return '#' + rgb.map(function (v) {
      var s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
      return s.length < 2 ? '0' + s : s;
    }).join('');
  }
  /* 与白色按比例混合：t=0 纯原色，t=1 纯白 */
  function tint(rgb, t) {
    return toHex([rgb[0] + (255 - rgb[0]) * t, rgb[1] + (255 - rgb[1]) * t, rgb[2] + (255 - rgb[2]) * t]);
  }
  /* 感知亮度（用于决定叠加文字/描边的深浅） */
  function luma(rgb) { return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255; }

  /**
   * 把「图标色 → 行背景 → 飞出层背景」统一起来。
   * 幂等，可重复调用；工具箱重建后需再次调用。
   *
   * 注意：Blockly 10 并不会把 colour 写到 .blocklyTreeIcon 的
   * background-color 上，而是把颜色编码进分类项 div 的
   * border-left-color（行内样式，形如 border-left: 8px solid rgb(...)）。
   * 因此这里按优先级依次尝试多种来源，保证一定能取到主色：
   *   1) 行内 border-left-color / borderColor
   *   2) 图标的 background-color
   *   3) 分类 XML 中声明的 colour（兜底）
   */
  function pickCategoryColour(row, icon) {
    if (icon) {
      var bg = icon.style.backgroundColor || icon.style.background;
      var rgb = parseHex(bg);
      if (rgb) return rgb;
    }
    /* Blockly 把分类色写在 border-left-color 上 */
    if (row.style) {
      var bl = row.style.borderLeftColor || row.style.borderColor ||
        (/border-left:[^;]*?solid\s+([^;]+)/i.exec(row.getAttribute('style') || '') || [])[1];
      var r2 = parseHex(bl);
      if (r2) return r2;
    }
    /* 兜底：从分类名反查调色板 */
    var lb = row.querySelector('.blocklyTreeLabel');
    var nm = lb ? (lb.textContent || '').trim() : '';
    if (nm && ZKB.CAT_PALETTE && ZKB.CAT_PALETTE[nm]) return parseHex(ZKB.CAT_PALETTE[nm]);
    return null;
  }

  function applyCategoryColours() {
    var toolbox = document.querySelector('.blocklyToolboxDiv');
    if (!toolbox) return;
    var rows = toolbox.querySelectorAll('.blocklyTreeRow');
    var activeRgb = null;

    rows.forEach(function (row) {
      var icon = row.querySelector('.blocklyTreeIcon');
      var rgb = pickCategoryColour(row, icon);
      /* 图标未着色（自定义分类未设 colour）时跳过，保留默认样式 */
      if (!rgb) return;

      /* 行内 CSS 变量：色条保持原色，文字下方填充用同色浅底 */
      row.style.setProperty('--zk-cat', toHex(rgb));
      row.style.setProperty('--zk-cat-soft', tint(rgb, 0.86));
      row.style.setProperty('--zk-cat-soft2', tint(rgb, 0.72));

      row.setAttribute('data-cat-colour', toHex(rgb));
      if (row.classList.contains('blocklyTreeSelected')) activeRgb = rgb;
    });

    /* 飞出层：背景用当前分类色的极浅底，标题栏用浅一档 */
    if (activeRgb) {
      var fly = document.querySelector('.blocklyFlyout');
      if (fly) {
        fly.style.setProperty('--zk-fly-bg', tint(activeRgb, 0.95));
        fly.style.setProperty('--zk-fly-title', tint(activeRgb, 0.78));
      }
      document.body.setAttribute('data-active-cat', toHex(activeRgb));
    }
  }

  /* 选中项切换时重刷飞出层配色（Blockly 在 selectCategory 后触发） */
  var lastSelName = '';
  function watchSelection() {
    var toolbox = document.querySelector('.blocklyToolboxDiv');
    if (!toolbox) return;
    var sel = toolbox.querySelector('.blocklyTreeSelected .blocklyTreeLabel');
    var name = sel ? sel.textContent.trim() : '';
    if (name !== lastSelName) {
      lastSelName = name;
      applyCategoryColours();
    }
  }
  /* 供 app.js 在重建工具箱后调用：延迟若干帧直到 Blockly 完成 DOM 构建 */
  ZKB.syncCategoryColours = function () {
    applyCategoryColours();
    [60, 200, 600].forEach(function (d) { setTimeout(function () { applyCategoryColours(); watchSelection(); }, d); });
  };

})(window);
