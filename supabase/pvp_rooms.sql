-- MET-4 · Solo 1v1 Online (PvP theo Mã phòng 4 số).
-- Chạy 1 lần trong Supabase → SQL Editor (sau supabase/player_saves.sql). Chạy lại nhiều lần vẫn an toàn.
-- Trận đấu truyền qua Realtime Broadcast + Presence trên kênh `met4-pvp-<mã phòng>`; bảng này chỉ giữ
-- thông tin phòng (ai tạo, ai vào, tướng/bộ bài, kết quả).

create table if not exists public.pvp_rooms (
  id          uuid primary key default gen_random_uuid(),
  room_code   text not null check (room_code ~ '^[0-9]{4}$'),
  status      text not null default 'waiting' check (status in ('waiting', 'playing', 'finished', 'cancelled')),
  host_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  host_name   text not null,
  host_meta   jsonb not null default '{}'::jsonb,   -- { nick, cell, level, title, deck:[mã], deckName, seed }
  guest_id    uuid references auth.users (id) on delete set null,
  guest_name  text,
  guest_meta  jsonb,
  winner_id   uuid,                                  -- null + status 'finished' = hòa
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 1 mã chỉ thuộc 1 phòng đang sống (chờ / đang đấu). Phòng đã xong / đã hủy giải phóng mã.
create unique index if not exists pvp_rooms_code_live on public.pvp_rooms (room_code) where status in ('waiting', 'playing');
create index if not exists pvp_rooms_host on public.pvp_rooms (host_id, created_at desc);
create index if not exists pvp_rooms_guest on public.pvp_rooms (guest_id, created_at desc);

create or replace function public.pvp_rooms_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists pvp_rooms_touch on public.pvp_rooms;
create trigger pvp_rooms_touch before update on public.pvp_rooms for each row execute function public.pvp_rooms_touch();

alter table public.pvp_rooms enable row level security;

drop policy if exists "pvp read" on public.pvp_rooms;
drop policy if exists "pvp create" on public.pvp_rooms;
drop policy if exists "pvp update" on public.pvp_rooms;
-- Đọc: phòng đang chờ (để tìm theo mã) + phòng mình tham gia.
create policy "pvp read" on public.pvp_rooms for select to authenticated
  using (status = 'waiting' or auth.uid() = host_id or auth.uid() = guest_id);
-- Tạo: chỉ tạo phòng của chính mình, ở trạng thái chờ, chưa có khách.
create policy "pvp create" on public.pvp_rooms for insert to authenticated
  with check (auth.uid() = host_id and status = 'waiting' and guest_id is null);
-- Sửa: chủ / khách của phòng; hoặc người vào phòng đang chờ còn trống (sau khi sửa phải là khách của phòng).
create policy "pvp update" on public.pvp_rooms for update to authenticated
  using (auth.uid() = host_id or auth.uid() = guest_id or (status = 'waiting' and guest_id is null))
  with check (auth.uid() = host_id or auth.uid() = guest_id);

-- Dọn phòng bỏ dở để mã không bị giữ mãi: chờ quá 30 phút / đấu quá 3 giờ → cancelled.
-- js/pvp.js gọi hàm này (bỏ qua nếu chưa tạo) mỗi lần tạo phòng.
create or replace function public.pvp_cleanup() returns void language sql security definer set search_path = public as $$
  update public.pvp_rooms set status = 'cancelled'
  where (status = 'waiting' and created_at < now() - interval '30 minutes')
     or (status = 'playing' and updated_at < now() - interval '3 hours');
$$;
grant execute on function public.pvp_cleanup() to authenticated;

-- Realtime (postgres_changes): chủ phòng nghe được lúc khách vào phòng.
do $$ begin
  alter publication supabase_realtime add table public.pvp_rooms;
exception when duplicate_object then null; when undefined_object then null; end $$;
