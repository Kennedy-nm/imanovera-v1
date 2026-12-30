-- 17a 012_square.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 17). Lets scripts use the square video shape.

alter table public.scripts drop constraint if exists scripts_format_check;
alter table public.scripts
  add constraint scripts_format_check check (format in ('landscape','portrait','square'));
