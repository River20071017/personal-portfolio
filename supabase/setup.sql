-- ============================================================
-- 一次性建表脚本（新项目 gukgiytokqmrnhlsrgzl 用）
-- 用法：Supabase → 左侧 SQL Editor → New query → 全选粘贴 → Run
-- 作用：① 访客反馈表 feedback ② 数字分身限流表 twin_rate
-- ============================================================


-- ---------- ① 访客反馈表 ----------
create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name       text check (char_length(name) <= 40),
  relation   text check (char_length(relation) <= 20),
  device     text check (char_length(device) <= 20),
  message    text not null check (char_length(message) between 1 and 2000),
  version    text check (char_length(version) <= 20)
);

-- 开 RLS：只允许匿名写入，不允许读（访客之间看不到彼此的留言）
alter table public.feedback enable row level security;

drop policy if exists "anyone can insert feedback" on public.feedback;
create policy "anyone can insert feedback"
  on public.feedback
  for insert
  to anon, authenticated
  with check (true);

-- 显式授权，避免个别项目默认权限没配好
grant insert on table public.feedback to anon, authenticated;
-- service_role 用来导出/管理留言（这条只在服务端用，不会暴露）
grant select, insert, update, delete on table public.feedback to service_role;


-- ---------- ② 数字分身限流表 ----------
create table if not exists public.twin_rate (
  ip_hash text not null,
  day     date not null default (now() at time zone 'utc')::date,
  count   int  not null default 0,
  primary key (ip_hash, day)
);

-- 不开任何策略 = 匿名用户读不到这张表
alter table public.twin_rate enable row level security;

create or replace function public.twin_bump(p_ip text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare n int;
begin
  insert into public.twin_rate (ip_hash, day, count)
  values (p_ip, (now() at time zone 'utc')::date, 1)
  on conflict (ip_hash, day)
    do update set count = public.twin_rate.count + 1
  returning count into n;
  return n;
end;
$$;

-- 只让服务端（service role）调用，访客不能直接刷
revoke all on function public.twin_bump(text) from public, anon, authenticated;

-- revoke 连 PUBLIC 一起收了，所以要把 service_role 显式加回来，
-- 否则函数里调用 twin_bump 会 permission denied
grant execute on function public.twin_bump(text) to service_role;
grant select, insert, update, delete on table public.twin_rate to service_role;


-- ---------- 自检 ----------
-- 跑完应该返回两行表名
select table_name
from information_schema.tables
where table_schema = 'public' and table_name in ('feedback', 'twin_rate')
order by table_name;
