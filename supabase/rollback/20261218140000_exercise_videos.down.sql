-- Annulla 20261218140000_exercise_videos.sql. I file restano nel bucket: vanno svuotati dalla
-- dashboard, poi si può eliminare il bucket (Supabase vieta di farlo da SQL).
-- Si perdono i link dei video della libreria; quelli delle schede restano.
-- Poi rieseguire 20261218130000_split_sets.sql (save_exercise_details) e la funzione
-- delete_my_account di 20261217150000_billing.sql.
begin;
drop function if exists public.unused_exercise_videos();
drop policy if exists exercise_videos_select on storage.objects;
drop policy if exists exercise_videos_insert on storage.objects;
drop policy if exists exercise_videos_delete on storage.objects;
alter table public.workout_exercises drop constraint workout_exercises_video_url_check, drop column video_path;
alter table public.custom_exercises drop column video_url, drop column video_path;
commit;
