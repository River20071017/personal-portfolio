// docs/profile.md 与线上资料表（twin_profile）的双向同步
//   node scripts/sync-profile.mjs pull   线上 → docs/profile.md
//   node scripts/sync-profile.mjs push   docs/profile.md → 线上（走 twin-profile-save，校验口令）
//   node scripts/sync-profile.mjs diff   只比对，不写
//
// 为什么要这个：网页编辑器写的会直接进线上，md 不会自动跟着变；
// 两边一分叉，重建/重灌就会把新填的内容冲掉。改完 md 就跑 push，网页改完就跑 pull。

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const REF = 'gukgiytokqmrnhlsrgzl';
const PAT = process.env.SUPABASE_PAT || (await import('node:fs')).readFileSync(new URL('.sbpat', import.meta.url), 'utf8').trim();
const MD = path.resolve('docs/profile.md');
const KEY_FILE = path.resolve('docs/twin-admin-key.txt');
const SAVE_URL = `https://gukgiytokqmrnhlsrgzl.supabase.co/functions/v1/twin-profile-save`;

const mode = process.argv[2] || 'diff';

async function readRemote() {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${PAT}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query: 'select content, updated_at from public.twin_profile where id=1' }),
  });
  if (!res.ok) throw new Error('管理 API 读失败: ' + res.status + ' ' + (await res.text()).slice(0, 200));
  const rows = await res.json();
  return rows[0] ? { content: rows[0].content || '', at: rows[0].updated_at } : { content: '', at: null };
}

async function pushRemote(content) {
  const key = (await readFile(KEY_FILE, 'utf8')).trim();
  const res = await fetch(SAVE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-twin-key': key },
    body: JSON.stringify({ content }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error('保存失败: ' + res.status + ' ' + text);
  return text;
}

const norm = (s) => s.replace(/\r\n/g, '\n').replace(/【待确认】/g, '').trimEnd();

const remote = await readRemote();
const local = await readFile(MD, 'utf8');

if (mode === 'pull') {
  await writeFile(MD, norm(remote.content) + '\n', 'utf8');
  console.log(`已写回 docs/profile.md（线上 ${remote.content.length} 字 · ${remote.at || '无时间'}）`);
} else if (mode === 'push') {
  console.log(await pushRemote(norm(local)));
} else {
  const same = norm(local) === norm(remote.content);
  console.log(`本地 ${local.length} 字 / 线上 ${remote.content.length} 字 · ${same ? '一致' : '不一致'}`);
  if (!same) {
    const a = norm(local).split('\n');
    const b = norm(remote.content).split('\n');
    const only = (x, y) => x.filter((l) => l.trim() && !y.includes(l));
    only(b, a).forEach((l) => console.log('  只在线上: ' + l));
    only(a, b).forEach((l) => console.log('  只在本地: ' + l));
  }
  process.exit(same ? 0 : 1);
}

