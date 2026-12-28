-- =====================================================================
-- NOVA AI – Complete PostgreSQL / Supabase Database Schema & RLS Policies
-- Tables: users, profiles, conversations, messages, memories,
--         uploaded_files, generated_images, user_settings,
--         usage_logs, subscriptions, admin_roles
-- =====================================================================

create extension if not exists "pgcrypto";

-- Helper: auto-update updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. users (mirrors Supabase auth.users safely; never stores plaintext passwords)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  email_verified boolean not null default false,
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. profiles
create table if not exists public.profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  full_name text not null default '',
  avatar_url text not null default '',
  preferred_language text not null default 'auto',
  bio text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. admin_roles (strictly server-managed)
create table if not exists public.admin_roles (
  user_id uuid primary key references public.users(id) on delete cascade,
  role text not null check (role in ('admin', 'super_admin', 'moderator')),
  granted_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Helper: check admin role safely (SECURITY DEFINER prevents RLS recursion)
create or replace function public.is_admin(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_roles where user_id = uid and role in ('admin', 'super_admin')
  );
$$;

-- 4. subscriptions
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'team')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled')),
  daily_request_limit integer not null default 60,
  daily_image_limit integer not null default 12,
  daily_token_limit integer not null default 120000,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. conversations
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null default 'New Chat' check (char_length(title) between 1 and 200),
  provider text not null default 'gemini',
  model text not null default 'gemini-helium',
  archived boolean not null default false,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. messages
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null default '',
  provider text,
  model text,
  citations jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  edited boolean not null default false,
  tokens_used integer not null default 0,
  created_at timestamptz not null default now()
);

-- 7. memories (user-controlled)
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  category text not null default 'preference' check (category in ('preference', 'language', 'style', 'work', 'learning', 'fact')),
  approved boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. uploaded_files
create table if not exists public.uploaded_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  file_name text not null,
  mime_type text not null,
  file_size integer not null check (file_size >= 0 and file_size <= 20971520),
  storage_path text not null default '',
  extracted_text text not null default '',
  created_at timestamptz not null default now()
);

-- 9. generated_images
create table if not exists public.generated_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  prompt text not null,
  provider text not null default 'gemini',
  model text not null default 'gemini-nano-banana-2.1',
  aspect_ratio text not null default '1:1',
  storage_path text not null default '',
  image_url text not null default '',
  created_at timestamptz not null default now()
);

-- 10. user_settings
create table if not exists public.user_settings (
  user_id uuid primary key references public.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  font_size text not null default 'medium' check (font_size in ('small', 'medium', 'large')),
  language text not null default 'auto',
  response_style text not null default 'balanced' check (response_style in ('concise', 'balanced', 'detailed')),
  memory_enabled boolean not null default true,
  save_history boolean not null default true,
  notifications_enabled boolean not null default true,
  voice_settings jsonb not null default '{"voiceURI":"","rate":1.0,"pitch":1.0,"autoPlay":false,"muted":false}'::jsonb,
  default_provider text not null default 'gemini',
  default_model text not null default 'gemini-helium',
  updated_at timestamptz not null default now()
);

-- 11. usage_logs
create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  event_type text not null check (event_type in ('chat', 'image', 'document', 'search', 'voice', 'code', 'error')),
  provider text,
  model text,
  tokens_used integer not null default 0,
  status text not null default 'ok',
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- INDEXES (Performance & Pagination)
-- =====================================================================
create index if not exists idx_conversations_user_updated on public.conversations(user_id, archived, updated_at desc);
create index if not exists idx_messages_conv_created on public.messages(conversation_id, created_at asc);
create index if not exists idx_messages_user on public.messages(user_id);
create index if not exists idx_memories_user_created on public.memories(user_id, created_at desc);
create index if not exists idx_uploaded_files_user on public.uploaded_files(user_id, created_at desc);
create index if not exists idx_generated_images_user on public.generated_images(user_id, created_at desc);
create index if not exists idx_usage_logs_user_date on public.usage_logs(user_id, created_at desc);
create index if not exists idx_usage_logs_status on public.usage_logs(status, created_at desc);

-- Triggers
drop trigger if exists trg_users_updated on public.users;
create trigger trg_users_updated before update on public.users for each row execute function public.set_updated_at();
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists trg_conversations_updated on public.conversations;
create trigger trg_conversations_updated before update on public.conversations for each row execute function public.set_updated_at();
drop trigger if exists trg_memories_updated on public.memories;
create trigger trg_memories_updated before update on public.memories for each row execute function public.set_updated_at();
drop trigger if exists trg_settings_updated on public.user_settings;
create trigger trg_settings_updated before update on public.user_settings for each row execute function public.set_updated_at();
drop trigger if exists trg_subscriptions_updated on public.subscriptions;
create trigger trg_subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();

-- Bootstrap user records automatically when someone signs up via Supabase Auth
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email, email_verified)
  values (new.id, coalesce(new.email, ''), new.email_confirmed_at is not null)
  on conflict (id) do nothing;

  insert into public.profiles (user_id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'User'), '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', '')
  )
  on conflict (user_id) do nothing;

  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.subscriptions (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- =====================================================================
-- ROW LEVEL SECURITY (Strict Per-User Isolation + Admin Oversight)
-- =====================================================================
alter table public.users enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.memories enable row level security;
alter table public.uploaded_files enable row level security;
alter table public.generated_images enable row level security;
alter table public.user_settings enable row level security;
alter table public.usage_logs enable row level security;

-- users
create policy "users_select_own_or_admin" on public.users for select using (auth.uid() = id or public.is_admin(auth.uid()));

-- profiles
create policy "profiles_select_own_or_admin" on public.profiles for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- admin_roles (read own or admin; only service_role writes)
create policy "admin_roles_select" on public.admin_roles for select using (auth.uid() = user_id or public.is_admin(auth.uid()));

-- subscriptions (read own or admin; only service_role writes)
create policy "subscriptions_select_own_or_admin" on public.subscriptions for select using (auth.uid() = user_id or public.is_admin(auth.uid()));

-- conversations
create policy "conversations_all_own" on public.conversations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- messages (client may read/delete own and insert/edit user-role only; assistant messages written by backend service_role)
create policy "messages_select_own" on public.messages for select using (auth.uid() = user_id);
create policy "messages_insert_user_own" on public.messages for insert with check (auth.uid() = user_id and role = 'user');
create policy "messages_update_user_own" on public.messages for update using (auth.uid() = user_id and role = 'user') with check (auth.uid() = user_id and role = 'user');
create policy "messages_delete_own" on public.messages for delete using (auth.uid() = user_id);

-- memories
create policy "memories_all_own" on public.memories for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- uploaded_files
create policy "uploaded_files_all_own" on public.uploaded_files for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- generated_images (read & delete own; server inserts via service_role)
create policy "generated_images_select_own" on public.generated_images for select using (auth.uid() = user_id);
create policy "generated_images_delete_own" on public.generated_images for delete using (auth.uid() = user_id);

-- user_settings
create policy "user_settings_all_own" on public.user_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- usage_logs (read own or admin; server inserts via service_role)
create policy "usage_logs_select_own_or_admin" on public.usage_logs for select using (auth.uid() = user_id or public.is_admin(auth.uid()));
