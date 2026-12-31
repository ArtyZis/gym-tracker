-- DYNAST ออนไลน์: บัญชี · สำรองข้อมูล · เพื่อน · ผู้ดูแล
-- วิธีใช้: Supabase -> SQL Editor -> วางทั้งไฟล์ -> Run (รันซ้ำได้)
--
-- หลักความปลอดภัย: ทุกตารางเปิด RLS และ "ไม่มี policy เลย" แอปจึงแตะตารางตรงๆ ไม่ได้
-- ต้องผ่านฟังก์ชันด้านล่างเท่านั้น ซึ่งยึดตัวตนจาก auth.uid() ไม่รับ id ของตัวเองจากฝั่งแอป
-- คีย์ที่อยู่ในแอปเป็นของสาธารณะ จึงต้องถือว่าทุกคนเรียกฟังก์ชันพวกนี้ได้

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 30),
  stats jsonb,
  stats_at timestamptz
);

create table if not exists public.backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data text not null check (octet_length(data) <= 2000000),
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);

-- คู่หนึ่งมีได้แถวเดียวเสมอ: บังคับ a < b ขอซ้อนกันสองทางจึงเป็นไปไม่ได้
create table if not exists public.friendships (
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b),
  check (requested_by in (a, b))
);
create index if not exists friendships_b on public.friendships (b);

-- ── ของผู้ดูแล ──
-- ตั้งผู้ดูแลได้จาก SQL Editor เท่านั้น ไม่มีฟังก์ชันไหนเพิ่มให้ได้ (ดู SUPABASE-SETUP.md)
alter table public.profiles add column if not exists banned_at timestamptz;
alter table public.profiles add column if not exists ban_reason text;

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- วันที่เปิดแอป เก็บแค่ "วันไหน" ไม่เก็บเวลาหรือสิ่งที่กด และลบเองเมื่อเกิน 90 วัน
create table if not exists public.active_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);

-- สิ่งที่ผู้ดูแลเห็น แอปของเจ้าตัวเป็นคนสร้าง (src/lib/report.ts) จึงไม่มีน้ำหนักตัว โน้ต การนอน ตั้งแต่ต้นทาง
create table if not exists public.reports (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null check (octet_length(data::text) <= 80000),
  updated_at timestamptz not null default now()
);

create table if not exists public.offers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null check (octet_length(code) <= 60000),
  note text not null default '' check (char_length(note) <= 300),
  sent_at timestamptz not null default now()
);

create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users (id) on delete set null,
  target uuid not null references public.profiles (id) on delete cascade,
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
create index if not exists admin_log_at on public.admin_log (at desc);

-- ข้อความจากผู้ใช้ถึงผู้ดูแล · user_id ว่าง = ส่งโดยไม่มีบัญชี · ลบบัญชีแล้วข้อความหายตาม
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('bug', 'idea', 'other')),
  body text not null check (char_length(body) between 1 and 1000),
  contact text not null default '' check (char_length(contact) <= 100),
  info jsonb not null default '{}' check (octet_length(info::text) <= 500),
  at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists feedback_at on public.feedback (at desc);

-- แพลนที่ผูกกับบัญชี · ไม่มีแถว = ไม่มีแพลน · until ว่าง = ถาวร · until = วันสุดท้ายที่ใช้ได้ (วันตามเวลาไทย)
-- เขียนได้จาก admin_plan เท่านั้น ระบบจ่ายเงินในอนาคตต้องเขียนจากเซิร์ฟเวอร์หลังยืนยันยอดแล้ว ห้ามมีฟังก์ชันที่ผู้ใช้เพิ่มวันให้ตัวเอง
create table if not exists public.plans (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  until date,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.backups enable row level security;
alter table public.friendships enable row level security;
alter table public.admins enable row level security;
alter table public.active_days enable row level security;
alter table public.reports enable row level security;
alter table public.offers enable row level security;
alter table public.admin_log enable row level security;
alter table public.feedback enable row level security;
alter table public.plans enable row level security;
revoke all on public.profiles, public.backups, public.friendships, public.admins, public.active_days, public.reports, public.offers, public.admin_log, public.feedback, public.plans
  from anon, authenticated;

-- ผู้เรียกที่ใช้ระบบออนไลน์ได้ — คนโดนแบนยังอ่านข้อมูลสำรองของตัวเองและลบบัญชีได้ (สองอันนั้นใช้ auth.uid() ตรงๆ)
-- เพราะแบนคือปิดระบบออนไลน์ ไม่ใช่ยึดประวัติฝึกของเขา
create or replace function public.me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.banned_at is not null) then raise exception 'banned'; end if;
  return auth.uid();
end $$;

create or replace function public.is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = p_user)
$$;

create or replace function public.need_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_admin(auth.uid()) then raise exception 'not admin'; end if;
end $$;

create or replace function public.today_th() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

-- สมัครแล้วสร้างโปรไฟล์ให้ทันที ชื่อผู้ใช้ซ้ำ/ผิดรูปแบบ = สมัครไม่ผ่านทั้งก้อน ไม่มีบัญชีค้างครึ่งๆ
create or replace function public.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, display_name)
  values (new.id, lower(new.raw_user_meta_data ->> 'username'),
          left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), new.raw_user_meta_data ->> 'username'), 30));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.on_signup();

create or replace function public.username_free(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(p_username))
$$;

-- เพิ่มคอลัมน์ที่คืนด้วย create or replace ไม่ได้ ต้องลบของเดิมก่อน
drop function if exists public.my_profile();
create function public.my_profile()
returns table (username text, display_name text, admin boolean, banned boolean, ban_reason text, offer text, offer_note text, plan_on boolean, plan_until date)
language sql stable security definer set search_path = '' as $$
  select p.username, p.display_name, public.is_admin(p.id), p.banned_at is not null, p.ban_reason, o.code, o.note,
    pl.user_id is not null and coalesce(pl.until >= public.today_th(), true), pl.until
  from public.profiles p left join public.offers o on o.user_id = p.id left join public.plans pl on pl.user_id = p.id
  where p.id = auth.uid()
$$;

create or replace function public.load_backup() returns table (data text, rev integer)
language sql stable security definer set search_path = '' as $$
  select b.data, b.rev from public.backups b where b.user_id = auth.uid()
$$;

-- เขียนได้เมื่อ rev ตรงกับที่เครื่องนี้เห็นล่าสุดเท่านั้น · คืน null = มีเครื่องอื่นเขียนไปก่อน ต้องดึงมารวม
create or replace function public.save_backup(p_data text, p_rev integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  perform public.me();
  if p_rev = 0 then
    insert into public.backups (user_id, data) values (auth.uid(), p_data)
    on conflict (user_id) do nothing returning rev into v;
  else
    update public.backups set data = p_data, rev = rev + 1, updated_at = now()
    where user_id = auth.uid() and rev = p_rev returning rev into v;
  end if;
  return v;
end $$;

create or replace function public.publish_stats(p_stats jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.me();
  if octet_length(p_stats::text) > 4000 then raise exception 'stats too large'; end if;
  update public.profiles set stats = p_stats, stats_at = now() where id = auth.uid();
end $$;

-- แอปเรียกวันละครั้งตอนเปิด และเมื่อผลฝึกเปลี่ยน
create or replace function public.check_in(p_report jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.me();
begin
  insert into public.active_days (user_id, day) values (v, public.today_th()) on conflict do nothing;
  delete from public.active_days where user_id = v and day < public.today_th() - 90;
  insert into public.reports (user_id, data) values (v, p_report)
  on conflict (user_id) do update set data = excluded.data, updated_at = now();
end $$;

create or replace function public.clear_offer() returns void
language sql security definer set search_path = '' as $$
  delete from public.offers where user_id = auth.uid()
$$;

-- ฟังก์ชันเขียนตัวเดียวที่คนไม่ login เรียกได้ จึงต้องมีเพดานรวมของทั้งระบบ ไม่ใช่ต่อคน (แยกคนไม่ออก)
-- คนมีบัญชีมีโควตาของตัวเอง สแปมจากข้างนอกจึงปิดช่องทางของเขาไม่ได้
create or replace function public.send_feedback(p_kind text, p_body text, p_contact text, p_info jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); n integer;
begin
  if v is not null then perform public.me(); end if;
  select count(*) into n from public.feedback f where f.user_id is not distinct from v and f.at > now() - interval '1 day';
  if n >= (case when v is null then 40 else 10 end) then return 'too_many'; end if;
  insert into public.feedback (user_id, kind, body, contact, info) values (v, p_kind, trim(p_body), coalesce(trim(p_contact), ''), coalesce(p_info, '{}'));
  return 'ok';
end $$;

-- ความก้าวหน้าเห็นได้เฉพาะคนที่ตอบรับเป็นเพื่อนแล้ว คำขอที่ค้างอยู่เห็นแค่ชื่อ
create or replace function public.list_friends()
returns table (id uuid, username text, display_name text, state text, stats jsonb, stats_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name,
         case when f.accepted then 'friend' when f.requested_by = auth.uid() then 'sent' else 'received' end,
         case when f.accepted then p.stats end,
         case when f.accepted then p.stats_at end
  from public.friendships f
  join public.profiles p on p.id = case when f.a = auth.uid() then f.b else f.a end
  where public.me() in (f.a, f.b) and p.banned_at is null
$$;

create or replace function public.request_friend(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.me(); them uuid; rel public.friendships;
begin
  select p.id into them from public.profiles p where p.username = lower(trim(p_username)) and p.banned_at is null;
  if them is null then return 'not_found'; end if;
  if them = me then return 'self'; end if;
  select * into rel from public.friendships f where f.a = least(me, them) and f.b = greatest(me, them);
  if found then
    if rel.accepted or rel.requested_by = me then return 'exists'; end if;
    update public.friendships f set accepted = true where f.a = rel.a and f.b = rel.b;
    return 'accepted';
  end if;
  if (select count(*) from public.friendships f where f.requested_by = me and not f.accepted) >= 50 then return 'too_many'; end if;
  insert into public.friendships (a, b, requested_by) values (least(me, them), greatest(me, them), me) on conflict do nothing;
  return 'sent';
end $$;

-- ตอบรับได้เฉพาะคำขอที่ "อีกฝ่าย" ส่งมา ไม่งั้นส่งคำขอเองแล้วรับเองได้
create or replace function public.accept_friend(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.friendships set accepted = true
  where a = least(public.me(), p_user) and b = greatest(public.me(), p_user) and requested_by = p_user
$$;

create or replace function public.remove_friend(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships where a = least(auth.uid(), p_user) and b = greatest(auth.uid(), p_user)
$$;

-- ลบบัญชี = ลบทุกอย่างบนเซิร์ฟเวอร์ (ตารางอื่นลบตามด้วย on delete cascade)
create or replace function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid()
$$;

-- ══ หน้าผู้ดูแล ══ ทุกตัวต้องเริ่มด้วย need_admin() — ซ่อนปุ่มในแอปไม่ใช่การป้องกัน

-- สถานะการใช้ นับจากวันที่เปิดแอป (weeks = 8 สัปดาห์ล่าสุด เก่าสุดก่อน แต่ละช่องคือจำนวนวันที่เปิด)
--   new = สมัครไม่ถึง 2 สัปดาห์ · steady = เปิดอย่างน้อย 3 ใน 4 สัปดาห์ล่าสุด และไม่หายเกิน 7 วัน
--   slipping = ยังเปิดอยู่แต่ห่าง หรือ 2 สัปดาห์นี้เปิดไม่ถึงครึ่งของ 2 สัปดาห์ก่อน (คนกำลังจะเลิก) · gone = ไม่เปิดเกิน 14 วัน
create or replace function public.admin_rows()
returns table (id uuid, username text, display_name text, joined date, seen date, days28 integer, weeks integer[], last_trained text, status text)
language sql stable security definer set search_path = '' as $$
  with a as (
    select d.user_id, max(d.day) as seen,
      count(*) filter (where public.today_th() - d.day < 28)::int as days28,
      count(*) filter (where public.today_th() - d.day < 14)::int as days14,
      count(distinct (public.today_th() - d.day) / 7) filter (where public.today_th() - d.day < 28) as wk4
    from public.active_days d group by d.user_id
  ), w as (
    select g.user_id, array_agg(g.n order by g.k desc) as weeks from (
      select u.user_id, k, (select count(*)::int from public.active_days d where d.user_id = u.user_id and (public.today_th() - d.day) / 7 = k) as n
      from a u cross join generate_series(0, 7) k
    ) g group by g.user_id
  ), r as (
    select p.*, (u.created_at at time zone 'Asia/Bangkok')::date as joined, a.seen, a.days28, a.days14, a.wk4, w.weeks
    from public.profiles p join auth.users u on u.id = p.id
    left join a on a.user_id = p.id left join w on w.user_id = p.id
    where not public.is_admin(p.id)
  )
  select r.id, r.username, r.display_name, r.joined, r.seen, coalesce(r.days28, 0), coalesce(r.weeks, array[0,0,0,0,0,0,0,0]), r.stats ->> 'last',
    case
      when r.banned_at is not null then 'banned'
      when public.today_th() - r.joined < 14 then 'new'
      when r.seen is null or public.today_th() - r.seen > 14 then 'gone'
      when r.days28 - r.days14 >= 4 and r.days14 * 2 <= r.days28 - r.days14 then 'slipping'
      when r.wk4 >= 3 and public.today_th() - r.seen <= 7 then 'steady'
      else 'slipping'
    end
  from r
$$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_admin();
  return (select jsonb_build_object('total', count(*), 'week', count(*) filter (where public.today_th() - r.seen < 7),
    'new', count(*) filter (where r.status = 'new'), 'steady', count(*) filter (where r.status = 'steady'),
    'slipping', count(*) filter (where r.status = 'slipping'), 'gone', count(*) filter (where r.status = 'gone'),
    'banned', count(*) filter (where r.status = 'banned')) from public.admin_rows() r);
end $$;

create or replace function public.admin_users(p_search text, p_status text)
returns table (id uuid, username text, display_name text, joined date, seen date, days28 integer, weeks integer[], last_trained text, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_admin();
  return query select * from public.admin_rows() r
    where (coalesce(p_status, '') = '' or r.status = p_status)
      and (coalesce(trim(p_search), '') = '' or strpos(lower(r.username || ' ' || r.display_name), lower(trim(p_search))) > 0)
    order by r.seen desc nulls last, r.username limit 100;
end $$;

-- เปิดดูใครต้องมีบันทึก (คนเดิมภายในหนึ่งชั่วโมงนับเป็นครั้งเดียว)
create or replace function public.admin_user(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform public.need_admin();
  select to_jsonb(r) || jsonb_build_object('ban_reason', p.ban_reason, 'banned_at', p.banned_at, 'stats', p.stats,
      'report', rp.data, 'report_at', rp.updated_at, 'backup_at', b.updated_at, 'offer_at', o.sent_at,
      'plan_on', pl.user_id is not null and coalesce(pl.until >= public.today_th(), true), 'plan_until', pl.until,
      'days', (select coalesce(jsonb_agg(d.day order by d.day), '[]'::jsonb) from public.active_days d where d.user_id = p.id))
    into v
  from public.admin_rows() r join public.profiles p on p.id = r.id
  left join public.reports rp on rp.user_id = r.id left join public.backups b on b.user_id = r.id left join public.offers o on o.user_id = r.id
  left join public.plans pl on pl.user_id = r.id
  where r.id = p_user;
  if v is null then return null; end if;
  if not exists (select 1 from public.admin_log l where l.admin_id = auth.uid() and l.target = p_user and l.action = 'view' and l.at > now() - interval '1 hour') then
    insert into public.admin_log (admin_id, target, action) values (auth.uid(), p_user, 'view');
  end if;
  return v;
end $$;

create or replace function public.admin_ban(p_user uuid, p_on boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_admin();
  if public.is_admin(p_user) then raise exception 'cannot ban admin'; end if;
  update public.profiles set banned_at = case when p_on then now() end, ban_reason = case when p_on then left(trim(p_reason), 200) end where id = p_user;
  if not found then raise exception 'no such user'; end if;
  insert into public.admin_log (admin_id, target, action, detail) values (auth.uid(), p_user, case when p_on then 'ban' else 'unban' end, left(coalesce(trim(p_reason), ''), 200));
end $$;

create or replace function public.admin_rename(p_user uuid, p_username text, p_display text) returns text
language plpgsql security definer set search_path = '' as $$
declare old public.profiles; u text := lower(trim(p_username)); d text := trim(p_display);
begin
  perform public.need_admin();
  select * into old from public.profiles where id = p_user;
  if old.id is null then raise exception 'no such user'; end if;
  if u !~ '^[a-z0-9_]{3,20}$' or char_length(d) not between 1 and 30 then return 'bad'; end if;
  if exists (select 1 from public.profiles p where p.username = u and p.id <> p_user) then return 'taken'; end if;
  update public.profiles set username = u, display_name = d where id = p_user;
  insert into public.admin_log (admin_id, target, action, detail) values (auth.uid(), p_user, 'rename', old.username || ' / ' || old.display_name);
  return 'ok';
end $$;

-- ไม่แก้ตารางให้ตรงๆ — วางไว้ให้เจ้าตัวกดรับเอง ข้อมูลที่เขากำลังจดอยู่จึงไม่มีทางโดนทับ
create or replace function public.admin_offer(p_user uuid, p_code text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_admin();
  insert into public.offers (user_id, code, note) values (p_user, p_code, coalesce(trim(p_note), ''))
  on conflict (user_id) do update set code = excluded.code, note = excluded.note, sent_at = now();
  insert into public.admin_log (admin_id, target, action, detail) values (auth.uid(), p_user, 'offer', left(coalesce(trim(p_note), ''), 200));
end $$;

-- add = ต่อจากวันหมดเดิม (หมดไปแล้วหรือเป็นถาวรอยู่ = นับจากวันนี้) · life = ถาวร · off = ยกเลิกทันที
create or replace function public.admin_plan(p_user uuid, p_action text, p_days integer) returns void
language plpgsql security definer set search_path = '' as $$
declare was date; v date;
begin
  perform public.need_admin();
  if not exists (select 1 from public.profiles p where p.id = p_user) then raise exception 'no such user'; end if;
  if p_action = 'add' then
    if p_days is null or p_days not between 1 and 3650 then raise exception 'bad days'; end if;
    insert into public.plans as pl (user_id, until) values (p_user, public.today_th() + p_days)
    on conflict (user_id) do update set until = greatest(coalesce(pl.until, public.today_th()), public.today_th()) + p_days, updated_at = now()
    returning pl.until into v;
  elsif p_action = 'life' then
    insert into public.plans (user_id, until) values (p_user, null) on conflict (user_id) do update set until = null, updated_at = now();
  elsif p_action = 'off' then
    delete from public.plans pl where pl.user_id = p_user returning pl.until into was;
    if not found then return; end if;
  else
    raise exception 'bad action';
  end if;
  insert into public.admin_log (admin_id, target, action, detail)
  values (auth.uid(), p_user, 'plan_' || p_action, case p_action when 'add' then '+' || p_days || ' > ' || v when 'off' then coalesce(was::text, '') else '' end);
end $$;

create or replace function public.admin_history() returns table (at timestamptz, action text, detail text, username text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_admin();
  return query select l.at, l.action, l.detail, p.username from public.admin_log l join public.profiles p on p.id = l.target order by l.at desc, l.id desc limit 50;
end $$;

create or replace function public.admin_feedback(p_done boolean)
returns table (id bigint, at timestamptz, kind text, body text, contact text, info jsonb, user_id uuid, username text, display_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_admin();
  return query select f.id, f.at, f.kind, f.body, f.contact, f.info, f.user_id, p.username, p.display_name
    from public.feedback f left join public.profiles p on p.id = f.user_id
    where (f.done_at is not null) = p_done order by f.at desc, f.id desc limit 100;
end $$;

create or replace function public.admin_feedback_done(p_id bigint, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_admin();
  update public.feedback f set done_at = case when p_on then now() end where f.id = p_id;
end $$;

create or replace function public.admin_feedback_delete(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_admin();
  delete from public.feedback f where f.id = p_id;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.username_free(text), public.send_feedback(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.my_profile(), public.load_backup(), public.save_backup(text, integer), public.publish_stats(jsonb),
  public.list_friends(), public.request_friend(text), public.accept_friend(uuid), public.remove_friend(uuid), public.delete_account(),
  public.check_in(jsonb), public.clear_offer(),
  public.admin_overview(), public.admin_users(text, text), public.admin_user(uuid), public.admin_ban(uuid, boolean, text),
  public.admin_rename(uuid, text, text), public.admin_offer(uuid, text, text), public.admin_plan(uuid, text, integer), public.admin_history(),
  public.admin_feedback(boolean), public.admin_feedback_done(bigint, boolean), public.admin_feedback_delete(bigint) to authenticated;
