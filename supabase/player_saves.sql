-- MET-4 · Cloud Save — chạy 1 lần trong Supabase Dashboard → SQL Editor.
-- Mỗi tài khoản có đúng 1 dòng; client (js/cloud.js) upsert theo user_id.

create table if not exists public.player_saves (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  save_data  jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Quyền bảng cho người đã đăng nhập (dự án tắt "tự expose bảng mới" sẽ báo 42501 nếu thiếu dòng này).
grant select, insert, update on public.player_saves to authenticated;

-- Row Level Security: mỗi người chỉ đọc/ghi dòng của chính mình.
alter table public.player_saves enable row level security;

drop policy if exists "player_saves_select_own" on public.player_saves;
drop policy if exists "player_saves_insert_own" on public.player_saves;
drop policy if exists "player_saves_update_own" on public.player_saves;

create policy "player_saves_select_own" on public.player_saves
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "player_saves_insert_own" on public.player_saves
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "player_saves_update_own" on public.player_saves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- BẮT BUỘC ở Authentication → Sign In / Providers → Email:
--   TẮT "Confirm email" (tên đăng nhập được ghép đuôi @met4.app, không phải email thật,
--   nên không thể bấm link xác nhận — bật thì đăng ký xong sẽ không đăng nhập được).
