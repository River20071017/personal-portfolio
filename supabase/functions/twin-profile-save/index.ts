// ============================================================
// Supabase Edge Function: twin-profile-save
// 作用：把 profile-editor.html 里的资料写进 public.twin_profile（id=1）
//       只有带着正确 x-twin-key 的请求才能写，写完备注一下时间。
// 环境变量：TWIN_ADMIN_KEY（必填，自己定的长口令）
// 部署：npx supabase functions deploy twin-profile-save --no-verify-jwt
// ============================================================

const ADMIN = Deno.env.get('TWIN_ADMIN_KEY') ?? '';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-twin-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

// 定长比较，避免逐字符提前返回
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!ADMIN) return json({ error: 'TWIN_ADMIN_KEY 未配置' }, 500);
  if (!same(req.headers.get('x-twin-key') ?? '', ADMIN)) {
    return json({ error: '口令不对' }, 401);
  }

  let body: { content?: unknown };
  try {
    body = await req.json();
  } catch (_e) {
    return json({ error: 'bad json' }, 400);
  }

  const raw = typeof body?.content === 'string' ? body.content : '';
  if (!raw.trim()) return json({ error: 'content 为空' }, 400);
  if (raw.length > 40000) return json({ error: '内容太长' }, 413);

  const content = raw.replace(/【待确认】/g, '').slice(0, 40000);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: '缺少服务端环境变量' }, 500);

  const res = await fetch(`${url}/rest/v1/twin_profile`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify({ id: 1, content, updated_at: new Date().toISOString() }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('profile save failed', res.status, detail.slice(0, 300));
    return json({ error: '写入失败', status: res.status }, 500);
  }

  return json({ ok: true, at: new Date().toISOString(), chars: content.length });
});
