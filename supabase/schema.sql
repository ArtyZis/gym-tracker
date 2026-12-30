-- DYNAST ออนไลน์: บัญชี · สำรองข้อมูล · เพื่อน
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

alter table public.profiles enable row level security;
alter table public.backups enable row level security;
alter table public.friendships enable row level security;
revoke all on public.profiles, public.backups, public.friendships from anon, authenticated;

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

create or replace function public.my_profile() returns table (username text, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.username, p.display_name from public.profiles p where p.id = auth.uid()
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
  if auth.uid() is null then raise exception 'not signed in'; end if;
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
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if octet_length(p_stats::text) > 4000 then raise exception 'stats too large'; end if;
  update public.profiles set stats = p_stats, stats_at = now() where id = auth.uid();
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
  where auth.uid() in (f.a, f.b)
$$;

create or replace function public.request_friend(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid; row public.friendships;
begin
  if me is null then raise exception 'not signed in'; end if;
  select p.id into them from public.profiles p where p.username = lower(trim(p_username));
  if them is null then return 'not_found'; end if;
  if them = me then return 'self'; end if;
  select * into row from public.friendships f where f.a = least(me, them) and f.b = greatest(me, them);
  if found then
    if row.accepted or row.requested_by = me then return 'exists'; end if;
    update public.friendships f set accepted = true where f.a = row.a and f.b = row.b;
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
  where a = least(auth.uid(), p_user) and b = greatest(auth.uid(), p_user) and requested_by = p_user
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

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.username_free(text) to anon, authenticated;
grant execute on function public.my_profile(), public.load_backup(), public.save_backup(text, integer), public.publish_stats(jsonb),
  public.list_friends(), public.request_friend(text), public.accept_friend(uuid), public.remove_friend(uuid), public.delete_account() to authenticated;
