-- 8d 005_voice_age.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 8d).

-- A character's voice can be adult or child-like (a child-like voice is an imitation, not a real child).
alter table public.characters
  add column voice_age text not null default 'adult'
    check (voice_age in ('adult','child'));
