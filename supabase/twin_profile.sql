-- 数字分身的「线上资料表」：twin_profile
-- 只有一行（id = 1），content 是 profile-editor 导出的 Markdown。
-- twin-chat 每次请求都读它，所以保存后立刻生效，不用重新部署。
--
-- 权限：RLS 打开，且不建任何策略 → 匿名/登录用户都读写不了；
--       只有 Edge Function 里的 service_role（绕过 RLS）能读写。

create table if not exists public.twin_profile (
  id         integer     primary key,
  content    text        not null default '',
  updated_at timestamptz not null default now()
);

alter table public.twin_profile enable row level security;

grant all on table public.twin_profile to service_role;

insert into public.twin_profile (id, content)
values (1, '')
on conflict (id) do nothing;
