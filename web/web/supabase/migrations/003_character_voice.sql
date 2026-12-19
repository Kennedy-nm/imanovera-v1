-- 8b 003_character_voice.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 8b).

-- Every character gets its own voice. Existing characters start with "alloy"; you can change it on the My series page.
alter table public.characters
  add column voice text not null default 'alloy'
    check (voice in ('alloy','ash','coral','echo','fable','nova','onyx','sage','shimmer'));
