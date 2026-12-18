-- Annulla 20261218150000_calendar_feed.sql. I link già dati ai telefoni smettono di funzionare.
-- Eliminare anche la Edge Function calendar-feed.
begin;
drop function if exists public.calendar_feed(text);
drop function if exists public.calendar_token(boolean);
drop table if exists public.calendar_feeds;
commit;
