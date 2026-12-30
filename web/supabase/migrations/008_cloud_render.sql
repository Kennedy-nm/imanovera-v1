-- 12a 008_cloud_render.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 12, cloud export).
alter table public.render_jobs add column if not exists lambda_render_id text;
alter table public.render_jobs add column if not exists lambda_bucket text;
