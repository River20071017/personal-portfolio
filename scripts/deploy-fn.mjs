// 部署/更新一个 Edge Function（走 Management API，避免 PowerShell 的 JSON 转义坑）
// 用法：node scripts/deploy-fn.mjs <slug> <源文件>
//   把 PAT 放在 scripts/.sbpat（已 gitignore），或设 $env:SUPABASE_PAT
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const REF = 'gukgiytokqmrnhlsrgzl';
const PAT = process.env.SUPABASE_PAT || (await import('node:fs')).readFileSync(new URL('.sbpat', import.meta.url), 'utf8').trim();

const [slug, file] = process.argv.slice(2);
if (!slug || !file) {
  console.error('用法: node scripts/deploy-fn.mjs <slug> <源文件>');
  process.exit(1);
}

const body = await readFile(path.resolve(file), 'utf8');
const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/functions/${slug}`, {
  method: 'PATCH',
  headers: {
    Authorization: `Bearer ${PAT}`,
    'content-type': 'application/json',
  },
  body: JSON.stringify({ slug, name: slug, verify_jwt: false, body }),
});

const text = await res.text();
console.log(res.status, text.slice(0, 400));
process.exit(res.ok ? 0 : 1);

