/* ============================================================
   数字分身 · 终端式对话 v2
   - 默认「演示模式」：本地预设答案，不联网、不需要任何 Key
   - 把 ENDPOINT 填上后自动切换为真模型（SSE 流式）
   - v2 相比 v1：中文输入法回车保护、30s 空闲超时、可中断/重试、
     出处回链、朗读开关、跨轮「会话备忘」
   ============================================================ */
(function () {
  'use strict';

  var root = document.getElementById('twin');
  if (!root) return;

  var logEl = document.getElementById('twinLog');
  var form = document.getElementById('twinForm');
  var inputEl = document.getElementById('twinText');
  var chipsEl = document.getElementById('twinChips');
  var footEl = document.getElementById('twinFoot');
  var sendEl = document.getElementById('twinSend');

  /* ------------------------------------------------------------
     配置：接后端只改这一行（2026-12-12 已换成新项目）
     ------------------------------------------------------------ */
  var ENDPOINT = 'https://gukgiytokqmrnhlsrgzl.supabase.co/functions/v1/twin-chat';

  /* 后端没部署好 / 模型挂了时，不把报错糊到访客脸上，
     而是静默退回本地预设答案，并在回答后面注明。 */
  var DEMO_FALLBACK = true;

  var HISTORY_KEY = 'twin.history.v1';
  var VOICE_KEY = 'twin.voice.v1';
  var MAX_HISTORY = 8;    // 发给模型的历史条数上限
  var MAX_SAVED = 24;     // 本地保存的消息条数上限
  var TIMEOUT_MS = 30000; // 空闲超时：这么久没有新内容就断开

  /* ============================================================
     1. 演示模式知识库（意图匹配，纯前端）
     ============================================================ */
  var FALLBACK = '这个我还真不知道。你可以直接发邮件问他：18210081017@163.com [联系我]';

  var KB = [
    { k: ['你是谁', '自我介绍', '介绍自己', '你叫什么', '名字', 'who are you'], a: '杨子江，网名 Yangtze。天津大学计算机大一，白天在梦里，晚上在终端里。' },
    { k: ['真人', '是不是人', '机器人', 'gpt', '模型', 'ai'], a: '不是真人。我是他做的 AI 分身，只会说他愿意公开的那点事。' },
    { k: ['学校', '哪个大学', '专业', '大几', '年级'], a: '天津大学，计算机科学与技术，大一。全英授课，正在努力听懂每一个单词。' },
    { k: ['python', '编程', '代码', '学什么', '技术', '数据结构'], a: '在学 Python 和数据结构基础。能跑通，但离「会」还差得远。主页上那条 5% 是真的 5%。[技能]' },
    { k: ['项目', '做过什么', '作品'], a: '目前就一个：这个个人主页。剩下的位置还空着，等有东西了再填。' },
    { k: ['曼城', '足球', '看球', 'city', '英超'], a: '曼城。曼彻斯特的天空是蓝色的 🐶 [足球]' },
    { k: ['梅西', 'messi', 'goat', 'c罗', '球王'], a: '梅西，GOAT，没有讨论空间。看球的人都懂。[足球]' },
    { k: ['陶喆', 'r&b', 'rnb', '华语'], a: '陶喆，R&B 教父。音乐是解锁回忆的钥匙。[音乐]' },
    { k: ['赵雷', '民谣'], a: '赵雷，《无法长大》。适合夜里单曲循环。[音乐]' },
    { k: ['听什么', '歌', '音乐', '演唱会'], a: '陶喆和赵雷。播放器就在上面那排卡片里，陶喆那张能点开。[音乐]' },
    { k: ['篮球'], a: '沉淀中……备战十月比赛。' },
    { k: ['几点睡', '作息', '睡觉', '熬夜', '夜猫子', '失眠'], a: '凌晨两点算早的。长江不睡觉，我也不睡。' },
    { k: ['拖延', '懒'], a: '晚期。这不正在改主页么。' },
    { k: ['联系', '邮箱', '微信', 'github', '找你', '怎么联系'], a: '邮箱 18210081017@163.com，GitHub 是 River20071017，微信 River_Y1017。[联系我]' },
    { k: ['电话', '手机号', '住哪', '地址', '身份证', '成绩', '绩点', '宿舍'], a: '这个不归我说。想找他就发邮件。' },
    { k: ['作业', '代写', '考试答案', '帮我写'], a: '不代写。我连自己的都在拖 🐶' },
    { k: ['siu'], a: 'SIUUUUU! 🐶' },
    { k: ['你好', '在吗', 'hi', 'hello', '嗨'], a: '在。夜里我都在。' },
    { k: ['谢谢', 'thanks', '谢了'], a: '不客气。' },
    { k: ['网站', '主页', '怎么做的', '技术栈'], a: '原生 HTML/CSS/JS，一行框架都没用。门厅那张图是梅西。[技能]' }
  ];

  function localReply(text) {
    var q = String(text).toLowerCase();
    var best = null;
    var bestScore = 0;
    for (var i = 0; i < KB.length; i++) {
      var hit = 0;
      for (var j = 0; j < KB[i].k.length; j++) {
        if (q.indexOf(KB[i].k[j].toLowerCase()) !== -1) hit++;
      }
      if (hit > bestScore) { bestScore = hit; best = KB[i]; }
    }
    return best ? best.a : FALLBACK;
  }

  /* ============================================================
     2. 出处：回答里的 [足球] 之类标签 → 可点、可回链、目标闪烁
     ============================================================ */
  var TAG_TARGET = {
    '足球': '#hobbies',
    '音乐': '#hobbies',
    '联系我': '#contact',
    '技能': '#hero'
  };

  function jumpTo(selector) {
    var el = document.querySelector(selector);
    if (!el) return;
    if (el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.remove('twin-flash');
    void el.offsetWidth;          // 强制重排，让动画能重播
    el.classList.add('twin-flash');
    setTimeout(function () { el.classList.remove('twin-flash'); }, 1600);
  }

  function makeTag(label, selector) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'twin-tag';
    btn.textContent = label;
    btn.title = '跳到对应区块';
    btn.addEventListener('click', function () { jumpTo(selector); });
    return btn;
  }

  function renderBotText(body, text) {
    body.textContent = '';
    var parts = String(text).split(/\[([^\]]{1,8})\]/g);
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (i % 2 === 1) {
        var target = TAG_TARGET[part];
        if (target) body.appendChild(makeTag(part, target));
        else body.appendChild(document.createTextNode('[' + part + ']'));
      } else if (part) {
        body.appendChild(document.createTextNode(part));
      }
    }
  }

  // 把标签抽出来，做成一行「出处」
  function addSources(body, text) {
    var re = /\[([^\]]{1,8})\]/g;
    var m, seen = {}, tags = [];
    while ((m = re.exec(String(text)))) {
      if (TAG_TARGET[m[1]] && !seen[m[1]]) { seen[m[1]] = 1; tags.push(m[1]); }
    }
    if (!tags.length) return;

    var row = document.createElement('div');
    row.className = 'twin-src';

    var lbl = document.createElement('span');
    lbl.className = 'twin-src-lbl';
    lbl.textContent = '出处';
    row.appendChild(lbl);

    tags.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'twin-src-btn';
      b.textContent = t;
      b.addEventListener('click', function () { jumpTo(TAG_TARGET[t]); });
      row.appendChild(b);
    });

    body.appendChild(row);
  }

  /* ============================================================
     3. 渲染
     ============================================================ */
  function addRow(role) {
    var row = document.createElement('div');
    row.className = 'twin-msg twin-msg--' + (role === 'user' ? 'user' : 'bot');

    if (role !== 'user') {
      var p = document.createElement('span');
      p.className = 'twin-prefix';
      p.setAttribute('aria-hidden', 'true');
      p.textContent = '›';
      row.appendChild(p);
    }

    var body = document.createElement('div');
    body.className = 'twin-body';
    row.appendChild(body);
    logEl.appendChild(row);
    scrollToEnd();
    return row;
  }

  function bodyOf(row) { return row.querySelector('.twin-body'); }

  function scrollToEnd() { logEl.scrollTop = logEl.scrollHeight; }

  function addUser(text) { bodyOf(addRow('user')).textContent = text; }

  function addBotStatic(text) {
    var body = bodyOf(addRow('bot'));
    renderBotText(body, text);
    addSources(body, text);
  }

  /* ============================================================
     4. 流式
     ============================================================ */
  // 模型偶尔会把 [技能] 这类跳转标签混进正文，显示前统一抹掉
  var TAG_RE = /\[(足球|音乐|联系我|技能)\]/g;
  function stripTags(t) {
    return String(t || '')
      .replace(TAG_RE, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{2,}/g, '\n')
      .replace(/^\n+/, '')
      .replace(/\s+$/, '');
  }

  function createStreamer(body) {
    var cursor = document.createElement('span');
    cursor.className = 'twin-cursor';
    var buffer = '';
    body.appendChild(cursor);

    return {
      push: function (delta) {
        if (!delta) return;
        buffer += delta;
        body.textContent = buffer;
        body.appendChild(cursor);
        scrollToEnd();
      },
      end: function () {
        if (cursor.parentNode) cursor.parentNode.removeChild(cursor);
        var clean = stripTags(buffer);
        if (clean) renderBotText(body, clean);
        return clean;
      },
      fail: function (msg) {
        if (cursor.parentNode) cursor.parentNode.removeChild(cursor);
        body.textContent = msg;
        scrollToEnd();
      }
    };
  }

  function fakeStream(full, streamer) {
    return new Promise(function (resolve) {
      var i = 0;
      var step = Math.max(1, Math.round(full.length / 80));
      setTimeout(function () {
        (function tick() {
          if (i >= full.length) { resolve(); return; }
          streamer.push(full.slice(i, i + step));
          i += step;
          setTimeout(tick, 18);
        })();
      }, 260);
    });
  }

  var activeAbort = null;

  function askReal(messages, streamer, memo) {
    activeAbort = new AbortController();

    var timer = null;
    function arm() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        try { activeAbort.abort(); } catch (e) { /* 已结束 */ }
      }, TIMEOUT_MS);
    }
    function disarm() {
      if (timer) { clearTimeout(timer); timer = null; }
    }
    arm();

    var payload = { messages: messages };
    if (memo) payload.memo = memo;

    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: activeAbort.signal
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      if (!res.body || !res.body.getReader) throw new Error('浏览器不支持流式响应');

      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buf = '';
      var finished = false;

      function pump() {
        return reader.read().then(function (r) {
          if (r.done || finished) return;
          arm();                       // 有内容进来就复位超时
          buf += decoder.decode(r.value, { stream: true });

          var lines = buf.split('\n');
          buf = lines.pop();           // 最后一行可能被切断，留到下一轮

          for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (line.indexOf('data:') !== 0) continue;
            var data = line.slice(5).trim();
            if (data === '[DONE]') { finished = true; break; }
            try {
              var json = JSON.parse(data);
              var delta = json && json.choices && json.choices[0] &&
                          json.choices[0].delta && json.choices[0].delta.content;
              if (delta) streamer.push(delta);
            } catch (e) { /* 半截 JSON，跳过 */ }
          }
          if (finished) return;
          return pump();
        });
      }
      return pump();
    }).then(function (v) {
      disarm();
      return v;
    }, function (err) {
      disarm();
      throw err;
    });
  }

  /* ============================================================
     5. 会话状态
     ============================================================ */
  var history = [];   // [{ role, content }]
  var busy = false;
  var composing = false;
  var endpointDown = false;   // 后端失败一次后，本次会话不再重试

  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return null;
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : null;
    } catch (e) { return null; }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-MAX_SAVED)));
    } catch (e) { /* 隐私模式 / 配额满，忽略 */ }
  }

  // 把被挤出上下文窗口的早期对话压成一行备忘，避免分身「失忆」
  var TOPICS = [
    ['学校/专业', ['学校', '大学', '专业', '大一', '天大', '天津大学']],
    ['编程学习', ['python', '代码', '编程', '数据结构', '学什么', '技术栈']],
    ['足球', ['曼城', '足球', '梅西', '英超', 'c罗', '看球', 'goat']],
    ['音乐', ['陶喆', '赵雷', '音乐', '歌', '演唱会', '民谣']],
    ['作息', ['几点睡', '作息', '熬夜', '夜猫子', '失眠', '睡觉']],
    ['联系方式', ['联系', '邮箱', '微信', 'github', '邮件']],
    ['主页', ['网站', '主页', '怎么做的', '页面']],
    ['篮球', ['篮球']]
  ];

  function buildMemo() {
    var older = history.slice(0, Math.max(0, history.length - MAX_HISTORY));
    if (older.length < 2) return '';

    var text = older.filter(function (m) { return m.role === 'user'; })
      .map(function (m) { return m.content; })
      .join(' ')
      .toLowerCase()
      .replace(/[\r\n]+/g, ' ')
      .replace(/[\[\]]/g, '');

    var topics = [];
    TOPICS.forEach(function (t) {
      for (var i = 0; i < t[1].length; i++) {
        if (text.indexOf(t[1][i]) !== -1) { topics.push(t[0]); return; }
      }
    });
    if (!topics.length) return '';
    return '本次会话早先聊过：' + topics.join('、') + '。不要重复展开，除非他又问起。';
  }

  function finish(hadError) {
    busy = false;
    activeAbort = null;
    root.classList.remove('is-busy');
    logEl.setAttribute('aria-busy', 'false');
    if (sendEl) {
      sendEl.textContent = '↑';
      sendEl.title = '发送';
      sendEl.removeAttribute('data-mode');
    }
    if (!hadError && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputEl.focus();   // 手机上不自动聚焦，免得键盘反复弹起
    }
  }

  function setBusy(v) {
    busy = v;
    root.classList.toggle('is-busy', v);
    logEl.setAttribute('aria-busy', v ? 'true' : 'false');
    if (sendEl) {
      sendEl.textContent = v ? '■' : '↑';
      sendEl.title = v ? '停止生成' : '发送';
      if (v) sendEl.setAttribute('data-mode', 'stop');
      else sendEl.removeAttribute('data-mode');
    }
  }

  /* ============================================================
     6. 出错时的文案与重试
     ============================================================ */
  function friendlyError(err) {
    var m = (err && err.message) ? err.message : '';
    if (!navigator.onLine) return '网络断了。等连上再试。';
    if (/HTTP 429/.test(m)) return '今天聊得有点多，明天再来。';
    if (/HTTP 40[13]/.test(m)) return '后端拒绝了这次请求（密钥或来源配置有问题）。';
    if (/HTTP 5/.test(m)) return '后端出了点问题，过一会儿再试。';
    if (/不支持流式/.test(m)) return '这个浏览器不支持流式响应，换 Chrome / Edge 试试。';
    if (err && err.name === 'AbortError') return '等太久，先断了。';
    return '连接不上后端了。可以先刷新页面，或者直接发邮件给他：18210081017@163.com';
  }

  function showRetry(body, text, row) {
    var wrap = document.createElement('div');
    wrap.className = 'twin-retry-row';
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'twin-retry';
    b.textContent = '重试';
    b.addEventListener('click', function () {
      if (row && row.parentNode) row.parentNode.removeChild(row);
      startAnswer(text);
    });
    wrap.appendChild(b);
    body.appendChild(wrap);
    scrollToEnd();
  }

  /* ============================================================
     7. 朗读（Web Speech API）
     ============================================================ */
  var voiceOn = false;
  try { voiceOn = localStorage.getItem(VOICE_KEY) === '1'; } catch (e) { /* ignore */ }

  var canSpeak = typeof window.speechSynthesis !== 'undefined' &&
                 typeof window.SpeechSynthesisUtterance !== 'undefined';

  function speakIfOn(text) {
    if (!voiceOn || !canSpeak) return;
    var clean = String(text).replace(/\[[^\]]{1,8}\]/g, '').trim();
    if (!clean) return;
    try {
      window.speechSynthesis.cancel();
      var u = new window.SpeechSynthesisUtterance(clean);
      u.lang = 'zh-CN';
      u.rate = 1.05;
      window.speechSynthesis.speak(u);
    } catch (e) { /* 静默失败，不影响对话 */ }
  }

  // 页面里的音乐会盖过人声：一有音频播放就停朗读
  document.addEventListener('play', function () {
    if (!canSpeak) return;
    try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  }, true);

  function paintMode() {
    if (!footEl) return;
    var el = footEl.querySelector('.twin-mode');
    if (!el) return;
    if (endpointDown) {
      el.textContent = '后端暂时不可用，正在用本地预设回答。';
    } else if (ENDPOINT) {
      el.textContent = '由模型生成，可能出错。答不了就直接给他留言。';
    } else {
      el.textContent = '演示模式：回答来自本地预设，未调用模型。';
    }
  }

  function buildFoot() {
    if (!footEl) return;
    footEl.textContent = '';

    var mode = document.createElement('span');
    mode.className = 'twin-mode';
    mode.textContent = '';
    footEl.appendChild(mode);
    paintMode();

    if (!canSpeak) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'twin-speak';
    function paint() {
      btn.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
      btn.textContent = voiceOn ? '朗读：开' : '朗读：关';
    }
    btn.addEventListener('click', function () {
      voiceOn = !voiceOn;
      try { localStorage.setItem(VOICE_KEY, voiceOn ? '1' : '0'); } catch (e) { /* ignore */ }
      if (!voiceOn) {
        try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
      } else {
        // 打开时立刻读最后一句，让人知道生效了
        var last = history.length && history[history.length - 1];
        if (last && last.role === 'assistant') speakIfOn(last.content);
      }
      paint();
    });
    paint();
    footEl.appendChild(btn);
  }

  /* ============================================================
     8. 发送
     ============================================================ */
  function startAnswer(text) {
    setBusy(true);

    var row = addRow('bot');
    var body = bodyOf(row);
    var streamer = createStreamer(body);

    var task = (ENDPOINT && !endpointDown)
      ? askReal(history.slice(-MAX_HISTORY), streamer, buildMemo())
      : fakeStream(localReply(text), streamer);

    task.then(function () {
      var answer = streamer.end();
      if (answer) {
        addSources(body, answer);
        history.push({ role: 'assistant', content: answer });
        saveHistory();
        speakIfOn(answer);
      }
      finish(false);
    }).catch(function (err) {
      if (err && err.name === 'AbortError') {
        var partial = streamer.end();      // 手动停下来的，保留已生成的部分
        if (partial) {
          addSources(body, partial);
          history.push({ role: 'assistant', content: partial });
          saveHistory();
        }
        finish(false);
        return;
      }

      console.error('[twin] 请求失败：', err);

      // 后端不可用时，静默退回本地预设：访客至少还能得到回答
      if (ENDPOINT && DEMO_FALLBACK) {
        endpointDown = true;
        paintMode();
        streamer.end();                    // 先清掉光标
        body.textContent = '';

        var local = localReply(text);
        var retryStreamer = createStreamer(body);
        fakeStream(local, retryStreamer).then(function () {
          var ans = retryStreamer.end();
          addSources(body, ans);

          var note = document.createElement('span');
          note.className = 'twin-fallback';
          note.textContent = ' · 后端暂不可用，这是本地预设回答';
          body.appendChild(note);

          history.push({ role: 'assistant', content: ans });
          saveHistory();
          finish(false);
        });
        return;
      }

      streamer.fail(friendlyError(err));
      showRetry(body, text, row);
      finish(true);
    });
  }

  function send(text) {
    text = String(text || '').trim();
    if (!text || busy) return;

    hideChips();
    addUser(text);
    history.push({ role: 'user', content: text });
    inputEl.value = '';
    startAnswer(text);
  }

  function stop() {
    if (!busy) return;
    if (activeAbort) {
      try { activeAbort.abort(); } catch (e) { /* ignore */ }
    }
  }

  /* ============================================================
     9. 预设问题
     ============================================================ */
  var CHIPS = ['你是谁', '为什么喜欢梅西', 'Python 学到哪了', '怎么联系你'];

  function buildChips() {
    CHIPS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'twin-chip';
      b.textContent = t;
      b.addEventListener('click', function () { send(t); });
      chipsEl.appendChild(b);
    });
  }

  function hideChips() {
    if (!chipsEl.hidden) chipsEl.hidden = true;
  }

  /* ============================================================
     10. 启动
     ============================================================ */
  var GREETING = '我是 Yangtze 的分身。问点具体的：他在学什么、为什么喜欢梅西、或者怎么联系他。';

  function boot() {
    buildChips();
    buildFoot();

    var saved = loadHistory();
    if (saved && saved.length) {
      saved.forEach(function (m) {
        if (m.role === 'user') addUser(m.content);
        else addBotStatic(m.content);
      });
      history = saved.slice(-MAX_SAVED);
      hideChips();
    } else {
      addBotStatic(GREETING);
    }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;                 // 生成中回车不做任何事，避免误发
    send(inputEl.value);
  });

  // 生成中，发送键就是「停止」
  if (sendEl) {
    sendEl.addEventListener('click', function (e) {
      if (busy) { e.preventDefault(); stop(); }
    });
  }

  // 中文输入法：选字时的回车不能当成发送
  inputEl.addEventListener('compositionstart', function () { composing = true; });
  inputEl.addEventListener('compositionend', function () { composing = false; });
  inputEl.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    if (composing || e.isComposing || e.keyCode === 229) e.preventDefault();
  });

  // 手机上点输入框，把整张卡滚进可视区，别被键盘盖住
  inputEl.addEventListener('focus', function () {
    setTimeout(function () {
      if (root.scrollIntoView) root.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  });

  boot();
})();
