// js/leaderboard-config.js
// ─────────────────────────────────────────────────────────────────────────────
// SETUP INSTRUCTIONS (5 minutes):
//
// 1. Go to https://supabase.com and create a free project
// 2. In the SQL Editor, run:
//
//    create table scores (
//      id bigserial primary key,
//      player_name text not null check (char_length(player_name) between 1 and 20),
//      score int not null check (score between 0 and 10000000),
//      mode text not null check (mode in ('normal', 'timeAttack')),
//      grid text not null check (grid ~ '^[0-9]{1,2}x[0-9]{1,2}$'),
//      ai_difficulty text check (ai_difficulty in ('easy', 'hard')),
//      created_at timestamptz default now()
//    );
//    alter table scores enable row level security;
//    create policy "read" on scores for select using (true);
//    create policy "insert" on scores for insert with check (true);
//    revoke update, delete on scores from anon, authenticated;
//
//    SECURITY NOTE — read before flipping LEADERBOARD_ENABLED:
//    • The publishable key below ships to every browser, so anyone can call the
//      insert policy directly. The column checks bound what a row may contain
//      (name length, score range, known modes/grids/difficulties) but NOT how
//      many rows one client can add — RLS cannot rate-limit. Enable Supabase's
//      API rate limits or put an Edge Function with per-IP throttling in front
//      of the insert before going live.
//    • player_name is displayed to other players. The client renders it as plain
//      text (never HTML); keep it that way if the leaderboard UI changes.
//    • If the table already exists, apply the checks with
//      alter table scores add constraint ... check (...) for each column.
//
// 3. Go to Project Settings → API
//    Copy the "Project URL" and the "anon / public" key below
// 4. Set LEADERBOARD_ENABLED to true
// ─────────────────────────────────────────────────────────────────────────────

export const SUPABASE_URL = 'https://fozykvhmtdcygfziisre.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_JkIeyi9xuqn_RM8RYHEE0g_pAlVmOCl';
export const LEADERBOARD_ENABLED = false; // set to true after configuring above
