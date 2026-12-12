// 线上资料表自检：写入 twin_profile / 向分身提问
// 用法：
//   node scripts/twin-live-check.mjs seed docs/profile.md
//   node scripts/twin-live-check.mjs ask "你最喜欢什么颜色"
import { readFileSync } from 'node:fs';

const BASE = 'https://gukgiytokqmrnhlsrgzl.supabase.co/functions/v1';
const KEY = readFileSync('docs/twin-admin-key.txt', 'utf8').trim();

const [mode, arg] = process.argv.slice(2);

async function seed(file) {
  const content = readFileSync(file, 'utf8');
  const res = await fetch(`${BASE}/twin-profile-save`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-twin-key': KEY },
    body: JSON.stringify({ content }),
  });
  console.log('save', res.status, await res.text());
}

async function ask(q) {
  const res = await fetch(`${BASE}/twin-chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: q }] }),
  });
  if (!res.ok) {
    console.log('chat', res.status, await res.text());
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let out = '';
  const t0 = Date.now();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const parts = buf.split('\n\n');
    buf = parts.pop() ?? '';
    for (const p of parts) {
      for (const line of p.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const d = j?.choices?.[0]?.delta?.content;
          if (d) out += d;
        } catch {}
      }
    }
  }
  console.log(`问：${q}`);
  console.log(`答：${out.replace(/\n/g, ' / ')}`);
  console.log(`（${Date.now() - t0}ms · ${out.replace(/\s/g, '').length} 字）`);
}

if (mode === 'seed') await seed(arg);
else if (mode === 'ask') await ask(arg);
else console.log('用法：seed <file> | ask <question>');
