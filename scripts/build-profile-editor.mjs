// 把 docs/profile.md 转成可编辑的本地网页 profile-editor.html
// 用法：node scripts/build-profile-editor.mjs
// 以后改了 profile.md 想重新灌一次数据，再跑一遍就行（会覆盖编辑器里没导出的改动）

import { readFileSync, writeFileSync } from 'node:fs';

const md = readFileSync('docs/profile.md', 'utf8');
const sections = [];
let cur = null;

for (const line of md.split(/\r?\n/)) {
  const h = line.match(/^##\s+(.+?)\s*$/);
  if (h) {
    cur = { title: h[1].replace(/[★（(].*$/, '').trim(), fields: [] };
    sections.push(cur);
    continue;
  }
  if (!cur) continue;
  const m = line.match(/^-\s*(★)?\s*(.+?)\s*→\s*(.*)$/);
  if (!m) continue;
  cur.fields.push({ star: !!m[1], label: m[2].trim(), value: m[3].trim() });
}

// 时效性：改得最勤，放最上面。如果 profile.md 里已经写了这一段，就用 md 里的，别再插一份
const hasTime = sections.some(function (s) { return s.title.indexOf('时效性') === 0; });
if (!hasTime) {
  sections.unshift({
    title: '时效性（常改）',
    fields: [
      { star: true, label: '最近在循环什么歌', value: '' },
      { star: true, label: '最近在看什么比赛', value: '' },
      { star: true, label: '手头在忙什么', value: '' },
      { star: false, label: '此刻状态（一句话）', value: '' },
    ],
  });
}

const seed = JSON.stringify(sections, null, 2);

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>个人事实 · 编辑器</title>
<style>
  :root{
    --bg:#0a1126; --panel:#101a33; --line:rgba(255,255,255,.10);
    --text:#eef1f6; --muted:#9aa6bd; --acc:#7c69eb; --acc2:#4a76f7;
  }
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:var(--bg);color:var(--text);font:15px/1.65 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
  a{color:inherit}
  .bar{position:sticky;top:0;z-index:20;display:flex;gap:14px;align-items:center;flex-wrap:wrap;
       padding:12px 20px;background:rgba(8,14,30,.9);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
  .bar h1{font-size:15px;font-weight:700;letter-spacing:.02em}
  .bar .sp{flex:1}
  .stat{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
  .stat b{color:var(--text);font-weight:600}
  button{font:inherit;font-size:13px;cursor:pointer;color:var(--text);background:rgba(255,255,255,.07);
         border:1px solid var(--line);border-radius:10px;padding:7px 13px;transition:.15s}
  button:hover{background:rgba(255,255,255,.13);border-color:rgba(255,255,255,.24)}
  button.primary{background:linear-gradient(135deg,var(--acc),var(--acc2));border-color:transparent;font-weight:600}
  button.primary:hover{filter:brightness(1.1)}
  .wrap{display:grid;grid-template-columns:210px minmax(0,1fr);gap:34px;max-width:1180px;margin:0 auto;padding:26px 22px 90px}
  nav{position:sticky;top:70px;align-self:start;display:flex;flex-direction:column;gap:2px}
  nav a{display:block;padding:7px 10px;border-radius:8px;font-size:13px;color:var(--muted);text-decoration:none}
  nav a:hover{background:rgba(255,255,255,.06);color:var(--text)}
  nav a.on{background:rgba(124,105,235,.16);color:#cfc6ff}
  section{margin-bottom:34px;scroll-margin-top:76px}
  section h2{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);
             font-weight:600;margin-bottom:12px;padding-bottom:9px;border-bottom:1px solid var(--line)}
  .f{display:grid;grid-template-columns:200px minmax(0,1fr);gap:14px;align-items:start;padding:9px 0;border-bottom:1px dashed rgba(255,255,255,.055)}
  .f:last-child{border-bottom:0}
  .f label{font-size:13.5px;color:#c8d0e2;padding-top:9px;line-height:1.5}
  .f label .s{color:#f0b429;margin-right:4px}
  .f textarea{width:100%;min-height:40px;resize:none;overflow:hidden;padding:8px 11px;border-radius:9px;
              background:rgba(255,255,255,.045);border:1px solid var(--line);color:var(--text);
              font:inherit;font-size:14px;line-height:1.55;transition:.15s}
  .f textarea::placeholder{color:#5d6880}
  .f textarea:focus{outline:0;border-color:rgba(124,105,235,.65);background:rgba(124,105,235,.08)}
  .f.empty textarea{border-style:dashed}
  .hint{max-width:1180px;margin:0 auto;padding:0 22px;color:var(--muted);font-size:12.5px;line-height:1.8}
  .hint code{background:rgba(255,255,255,.07);padding:1px 5px;border-radius:4px;font-size:12px}
  .toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,20px);opacity:0;pointer-events:none;
         background:#1b2647;border:1px solid rgba(255,255,255,.18);padding:9px 18px;border-radius:999px;
         font-size:13px;transition:.22s}
  .toast.on{opacity:1;transform:translate(-50%,0)}
  @media(max-width:820px){
    .wrap{grid-template-columns:1fr;gap:18px}
    nav{position:static;flex-direction:row;flex-wrap:wrap;gap:6px}
    .f{grid-template-columns:1fr;gap:4px}
    .f label{padding-top:0}
  }
</style>
</head>
<body>
<div class="bar">
  <h1>个人事实 · 编辑器</h1>
  <span class="stat" id="stat"></span>
  <span class="sp"></span>
  <span class="stat" id="pushStatus"></span>
  <button id="push" class="primary">保存到线上</button>
  <button id="export">导出 Markdown</button>
  <button id="copy">复制全文</button>
  <button id="reset">清空重填</button>
</div>

<div class="hint" style="padding-top:16px">
  改完自动存在这台电脑的浏览器里（<code>localStorage</code>），不会上传。改完点 <b>「保存到线上」</b>，分身<strong>立刻</strong>用新资料回答，不用重新部署、不用找人。第一次点会让你粘贴一次管理口令，之后记住。<br>
  「导出 Markdown」只是留个备份；<code>docs/twin-admin-key.txt</code> 里存着那个口令。
</div>

<div class="wrap">
  <nav id="nav"></nav>
  <main id="main"></main>
</div>
<div class="toast" id="toast"></div>

<script id="seed" type="application/json">${seed}</script>
<script>
(function () {
  var KEY = 'profile-editor.v1';
  var data = JSON.parse(document.getElementById('seed').textContent);

  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (saved && saved.length === data.length) data = saved;

  var nav = document.getElementById('nav');
  var main = document.getElementById('main');
  var stat = document.getElementById('stat');
  var toastEl = document.getElementById('toast');
  var areas = [];

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 1600);
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
    count();
  }

  function count() {
    var total = 0, filled = 0;
    data.forEach(function (s) { s.fields.forEach(function (f) { total++; if (f.value.trim()) filled++; }); });
    stat.innerHTML = '已填 <b>' + filled + '</b> / ' + total;
  }

  function grow(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }

  data.forEach(function (sec, si) {
    var a = document.createElement('a');
    a.textContent = sec.title;
    a.href = '#s' + si;
    nav.appendChild(a);

    var section = document.createElement('section');
    section.id = 's' + si;
    var h2 = document.createElement('h2');
    h2.textContent = sec.title;
    section.appendChild(h2);

    sec.fields.forEach(function (f) {
      var row = document.createElement('div');
      row.className = 'f';
      var lab = document.createElement('label');
      if (f.star) {
        var s = document.createElement('span');
        s.className = 's';
        s.textContent = '★';
        lab.appendChild(s);
      }
      lab.appendChild(document.createTextNode(f.label));
      var ta = document.createElement('textarea');
      ta.rows = 1;
      ta.placeholder = '还没填';
      ta.value = f.value || '';
      ta.addEventListener('input', function () {
        f.value = ta.value;
        row.classList.toggle('empty', !ta.value.trim());
        grow(ta);
        save();
      });
      row.className += f.value.trim() ? '' : ' empty';
      row.appendChild(lab);
      row.appendChild(ta);
      section.appendChild(row);
      areas.push(ta);
    });

    main.appendChild(section);
  });

  window.addEventListener('load', function () {
    areas.forEach(function (ta) { grow(ta); });
    count();
  });

  function toMarkdown() {
    var out = ['# 个人事实一览（数字分身的唯一事实源）', '', '---', ''];
    data.forEach(function (sec) {
      out.push('## ' + sec.title, '');
      sec.fields.forEach(function (f) {
        out.push('- ' + (f.star ? '★ ' : '') + f.label + ' → ' + (f.value.trim() || ''));
      });
      out.push('');
    });
    return out.join('\\n');
  }

  // ── 保存到线上（写 twin_profile，分身下次请求就能读到）──────────
  var ENDPOINT = 'https://gukgiytokqmrnhlsrgzl.supabase.co/functions/v1/twin-profile-save';
  var statusEl = document.getElementById('pushStatus');
  var pushBtn = document.getElementById('push');

  function setStatus(t) { statusEl.textContent = t; }

  function getKey(force) {
    var k = '';
    try { k = localStorage.getItem('twin.admin') || ''; } catch (e) {}
    if (!k || force) {
      var v = prompt('粘贴管理口令（只存在这台电脑，docs/twin-admin-key.txt 里也有）');
      if (v) { k = v.trim(); try { localStorage.setItem('twin.admin', k); } catch (e) {} }
    }
    return k;
  }

  async function pushOnline() {
    var k = getKey(false);
    if (!k) { toast('没填口令，没保存'); return; }
    pushBtn.disabled = true;
    pushBtn.textContent = '保存中…';
    try {
      var res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-twin-key': k },
        body: JSON.stringify({ content: toMarkdown() })
      });
      var j = await res.json().catch(function () { return {}; });
      if (res.ok && j.ok) {
        setStatus('已上线 · ' + new Date(j.at).toLocaleTimeString());
        toast('已上线，分身现在就用新资料');
      } else if (j.error === '口令不对') {
        try { localStorage.removeItem('twin.admin'); } catch (e) {}
        setStatus('口令不对');
        toast('口令不对，再点一次重填');
      } else {
        setStatus('失败：' + (j.error || res.status));
        toast('保存失败');
      }
    } catch (e) {
      setStatus('网络失败');
      toast('网络失败');
    } finally {
      pushBtn.disabled = false;
      pushBtn.textContent = '保存到线上';
    }
  }

  pushBtn.addEventListener('click', pushOnline);
  pushBtn.addEventListener('contextmenu', function (ev) {
    ev.preventDefault();
    getKey(true);
    toast('口令已更新');
  });

  document.getElementById('export').addEventListener('click', function () {
    var blob = new Blob([toMarkdown()], { type: 'text/markdown;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'profile.md';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    toast('已下载 profile.md');
  });

  document.getElementById('copy').addEventListener('click', function () {
    var txt = toMarkdown();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('已复制到剪贴板'); },
        function () { toast('复制失败，用「导出」吧'); });
    } else { toast('这个浏览器不让复制，用「导出」吧'); }
  });

  document.getElementById('reset').addEventListener('click', function () {
    if (!confirm('清空浏览器里的修改，回到初始内容？')) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    location.reload();
  });
})();
</script>
</body>
</html>`;

writeFileSync('profile-editor.html', html);
const n = sections.reduce((a, s) => a + s.fields.length, 0);
console.log('已生成 profile-editor.html · ' + sections.length + ' 段 / ' + n + ' 项');
