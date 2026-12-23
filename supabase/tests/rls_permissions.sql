-- =============================================================================
-- Test dei permessi RLS / trigger / Storage. Tutto in UNA transazione con
-- ROLLBACK finale: non lascia dati. Da lanciare su DB locale o di staging
-- (MAI in produzione: inserisce utenti in auth.users).
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_permissions.sql
--
-- Ogni asserzione stampa PASS; alla prima che fallisce lo script si ferma con FAIL.
-- =============================================================================
\set ON_ERROR_STOP on
\set alice '''a0000000-0000-0000-0000-000000000001'''
\set bob   '''a0000000-0000-0000-0000-000000000002'''
\set frank '''a0000000-0000-0000-0000-000000000003'''
\set gina  '''a0000000-0000-0000-0000-000000000004'''
\set carl  '''c0000000-0000-0000-0000-000000000001'''
\set eve   '''c0000000-0000-0000-0000-000000000002'''
\set nina  '''d0000000-0000-0000-0000-000000000001'''
\set hana  '''a0000000-0000-0000-0000-000000000009'''
\set ivan  '''c0000000-0000-0000-0000-000000000009'''
\set lara  '''d0000000-0000-0000-0000-000000000009'''
\set adm   '''f0000000-0000-0000-0000-000000000001'''
begin;

-- Esegue _sql come utente `authenticated` con JWT sub = _u. 'OK:<righe>' | 'ERR:<msg>'.
create function pg_temp.try(_u uuid, _sql text) returns text language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', coalesce(_u::text, ''), true);
  begin
    execute 'set local role authenticated';
    execute _sql; get diagnostics n = row_count;
    execute 'reset role';
    return 'OK:' || n;
  exception when others then
    execute 'reset role';
    return 'ERR:' || sqlerrm;
  end;
end $$;
create function pg_temp.rows(_u uuid, _sql text) returns bigint language plpgsql as $$
declare r text := pg_temp.try(_u, _sql);
begin return case when r like 'OK:%' then substr(r, 4)::bigint else -1 end; end $$;   -- -1 = errore
create function pg_temp.denied(_u uuid, _sql text) returns boolean language sql as
  $$ select pg_temp.try(_u, _sql) like 'ERR:%' $$;
create function pg_temp.ok(_cond boolean, _msg text) returns void language plpgsql as $$
begin
  if _cond is not true then raise exception 'FAIL: %', _msg; end if;
  raise notice 'PASS: %', _msg;
end $$;
-- Valuta una query booleana con snapshot nuovo (una subselect nello stesso SELECT
-- di una funzione che fa DML NON vedrebbe gli effetti di quest'ultima).
create function pg_temp.chk(_sql text) returns boolean language plpgsql as $$
declare b boolean; begin execute _sql into b; return coalesce(b, false); end $$;
-- "backend": nessun JWT => auth.uid() NULL (come service_role / Edge Function)
create function pg_temp.as_backend() returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '', true) $$;

-- Gli utenti di prova danno subito il consenso ai dati sanitari; la sezione 25 prova cosa succede senza.
create function pg_temp.auto_consent() returns trigger language plpgsql as $$
begin
  insert into public.health_consents (user_id, version) values (new.id, public.health_consent_version());
  return new;
end $$;
create trigger zz_test_auto_consent after insert on auth.users for each row execute function pg_temp.auto_consent();

-- ---------------------------------------------------------------- seed ------
insert into auth.users (id, email, raw_user_meta_data) values
  (:alice, 'alice@x', '{"role":"atleta"}'),  (:bob,  'bob@x',  '{"role":"atleta"}'),
  (:carl,  'carl@x',  '{"role":"coach"}'),   (:eve,  'eve@x',  '{"role":"coach"}'),
  (:nina,  'nina@x',  '{"role":"nutrizionista"}'),
  (:adm,   'adm@x',   '{"role":"admin"}');            -- 'admin' dai metadati NON vale
insert into public.user_roles (user_id, role) values (:adm, 'admin');
grant select, insert, update on public.profiles, public.user_roles to authenticated; -- default privileges Supabase (assenti in un PG nudo)

select pg_temp.ok((select count(*) from public.user_roles where user_id = :adm and role = 'admin') = 1
              and (select count(*) from public.user_roles where role = 'admin') = 1,
  'signup con role=admin nei metadati NON crea un admin');

insert into public.athlete_assignments (athlete_id, professional_id, assignment_type, status) values
  (:alice, :carl, 'coaching', 'active'), (:alice, :nina, 'nutrition', 'active');
select pg_temp.ok(pg_temp.denied(null, $q$ select 1 $q$) is false, 'helper ok');

insert into public.check_ins (athlete_id, checkin_date, weight_kg, shared) values
  (:alice, current_date, 70, true), (:alice, current_date - 1, 71, false);
insert into public.journal_entries (athlete_id, content) values (:alice, 'privato');
insert into public.food_diary_entries (athlete_id, description) values (:alice, 'pasta');
insert into public.workout_plans (id, athlete_id, title) values ('11111111-1111-1111-1111-111111111111', :alice, 'Scheda');
insert into public.workout_blocks (id, plan_id, athlete_id, title) values ('11111111-1111-1111-1111-1111111111b1', '11111111-1111-1111-1111-111111111111', :alice, 'Blocco');
insert into public.workout_exercises (block_id, athlete_id, exercise_name) values ('11111111-1111-1111-1111-1111111111b1', :alice, 'Squat');
insert into public.nutrition_plans (id, athlete_id, title) values ('22222222-2222-2222-2222-222222222222', :alice, 'Dieta');
insert into public.nutrition_meals (plan_id, athlete_id, name) values ('22222222-2222-2222-2222-222222222222', :alice, 'Colazione');
insert into public.nutrition_anamnesis (athlete_id, allergies) values (:alice, 'noci');
insert into public.coaching_notes (athlete_id, content, created_by) values (:alice, 'nota', :carl);

-- ------------------------------------------------- 1. visibilità dati --------
select pg_temp.ok(pg_temp.rows(:alice, 'select 1 from check_ins') = 2,        'atleta vede tutti i propri check-in');
select pg_temp.ok(pg_temp.rows(:carl,  'select 1 from check_ins') = 1,        'coach vede solo check-in condivisi');
select pg_temp.ok(pg_temp.rows(:nina,  'select 1 from check_ins') = 1,        'nutrizionista vede solo check-in condivisi');
select pg_temp.ok(pg_temp.rows(:eve,   'select 1 from check_ins') = 0,        'coach NON assegnato non vede nulla');
select pg_temp.ok(pg_temp.rows(:bob,   'select 1 from check_ins') = 0,        'altro atleta non vede check-in altrui');
select pg_temp.ok(pg_temp.rows(:adm,   'select 1 from check_ins') = 0,        'admin NON legge dati sanitari');
select pg_temp.ok(pg_temp.rows(:carl,  'select 1 from journal_entries') = 0
              and pg_temp.rows(:nina,  'select 1 from journal_entries') = 0
              and pg_temp.rows(:alice, 'select 1 from journal_entries') = 1,   'diario privato: solo atleta');
select pg_temp.ok(pg_temp.rows(:carl, 'select 1 from food_diary_entries') = 1
              and pg_temp.rows(:eve,  'select 1 from food_diary_entries') = 0,'diario alimentare: coach assegnato sì, non assegnato no');
select pg_temp.ok(pg_temp.rows(:carl, 'select 1 from nutrition_anamnesis') = 0
              and pg_temp.rows(:nina, 'select 1 from nutrition_anamnesis') = 1,'anamnesi: solo nutrizionista (e atleta, vedi 10)');
select pg_temp.ok(pg_temp.rows(:nina, 'select 1 from coaching_notes') = 0
              and pg_temp.rows(:carl, 'select 1 from coaching_notes') = 1,     'note coach: solo coach');

-- ----------------------------------------- 2. scritture coach / nutrizionista --
select pg_temp.ok(pg_temp.rows(:carl, $q$insert into workout_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000000001','x')$q$) = 1, 'coach CREA schede');
select pg_temp.ok(pg_temp.rows(:carl, $q$update workout_plans set title='y' where id='11111111-1111-1111-1111-111111111111'$q$) = 1, 'coach MODIFICA schede');
select pg_temp.ok(pg_temp.denied(:carl, $q$insert into nutrition_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000000001','x')$q$), 'coach NON inserisce piani alimentari');
select pg_temp.ok(pg_temp.rows(:carl, $q$update nutrition_plans set title='h'$q$) = 0, 'coach NON modifica piani alimentari');
select pg_temp.ok(pg_temp.rows(:carl, $q$delete from nutrition_plans$q$) = 0,           'coach NON elimina piani alimentari');
select pg_temp.ok(pg_temp.rows(:carl, $q$update nutrition_meals set name='h'$q$) = 0,   'coach NON modifica pasti');
select pg_temp.ok(pg_temp.rows(:nina, $q$insert into nutrition_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000000001','n2')$q$) = 1, 'nutrizionista CREA piani');
select pg_temp.ok(pg_temp.rows(:nina, $q$update workout_plans set title='h'$q$) = 0,    'nutrizionista NON modifica schede');
select pg_temp.ok(pg_temp.rows(:nina, $q$delete from workout_plans$q$) = 0,             'nutrizionista NON elimina schede');
select pg_temp.ok(pg_temp.denied(:nina, $q$insert into workout_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000000001','x')$q$), 'nutrizionista NON crea schede');
select pg_temp.ok(pg_temp.denied(:eve,  $q$insert into workout_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000000001','x')$q$), 'coach non assegnato NON scrive');
select pg_temp.ok(pg_temp.denied(:carl, $q$update workout_plans set athlete_id='a0000000-0000-0000-0000-000000000002'$q$), 'athlete_id immutabile');
select pg_temp.ok(pg_temp.denied(:carl, $q$insert into workout_blocks(plan_id,athlete_id,title) values ('11111111-1111-1111-1111-111111111111','a0000000-0000-0000-0000-000000000002','B')$q$), 'blocco con atleta diverso dal piano rifiutato (FK composita)');
select pg_temp.ok(pg_temp.denied(:alice, $q$insert into user_roles(user_id,role) values ('a0000000-0000-0000-0000-000000000001','admin')$q$), 'atleta NON si auto-assegna ruoli');
select pg_temp.ok(pg_temp.denied(:alice, $q$insert into athlete_assignments(athlete_id,professional_id,assignment_type,status) values ('a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','coaching','active')$q$), 'atleta NON crea assegnamenti attivi');
select pg_temp.ok(pg_temp.denied(:bob, $q$insert into check_ins(athlete_id) values ('a0000000-0000-0000-0000-000000000001')$q$), 'atleta NON scrive check-in di altri');

-- ------------------------------------------------ 3. bozze nascoste (9) ------
select pg_temp.ok(pg_temp.rows(:alice, $q$select 1 from workout_plans where id='11111111-1111-1111-1111-111111111111'$q$) = 0
              and pg_temp.rows(:alice, 'select 1 from workout_blocks') = 0
              and pg_temp.rows(:alice, 'select 1 from workout_exercises') = 0, 'atleta NON vede scheda in bozza (né blocchi/esercizi)');
select pg_temp.ok(pg_temp.rows(:alice, $q$select 1 from nutrition_plans where id='22222222-2222-2222-2222-222222222222'$q$) = 0
              and pg_temp.rows(:alice, 'select 1 from nutrition_meals') = 0, 'atleta NON vede piano alimentare in bozza (né pasti)');
select pg_temp.ok(pg_temp.rows(:carl, 'select 1 from workout_blocks') = 1
              and pg_temp.rows(:carl, $q$select 1 from nutrition_plans where id='22222222-2222-2222-2222-222222222222'$q$) = 0
              and pg_temp.rows(:nina, $q$select 1 from nutrition_plans where id='22222222-2222-2222-2222-222222222222'$q$) = 1, 'coach vede le bozze delle schede, non dei piani alimentari');
select pg_temp.ok(pg_temp.rows(:carl, $q$update workout_plans set status='active' where id='11111111-1111-1111-1111-111111111111'$q$) = 1
              and pg_temp.rows(:alice, 'select 1 from workout_blocks') = 1
              and pg_temp.rows(:alice, 'select 1 from workout_exercises') = 1, 'scheda attiva: atleta vede piano, blocchi, esercizi');
select pg_temp.ok(pg_temp.rows(:nina, $q$update nutrition_plans set status='active' where id='22222222-2222-2222-2222-222222222222'$q$) = 1
              and pg_temp.rows(:alice, 'select 1 from nutrition_meals') = 1, 'piano attivo: atleta vede piano e pasti');
select pg_temp.ok(pg_temp.rows(:alice, $q$update workout_plans set title='h'$q$) = 0, 'atleta NON modifica schede');

-- ------------------------------------------------ 4. anamnesi GDPR (10) ------
select pg_temp.ok(pg_temp.rows(:alice, 'select 1 from nutrition_anamnesis') = 1, 'atleta LEGGE la propria anamnesi');
select pg_temp.ok(pg_temp.rows(:alice, $q$update nutrition_anamnesis set allergies='x'$q$) = 0
              and pg_temp.denied(:alice, $q$insert into nutrition_anamnesis(athlete_id) values ('a0000000-0000-0000-0000-000000000001')$q$), 'atleta NON scrive anamnesi');
select pg_temp.ok(pg_temp.rows(:bob, 'select 1 from nutrition_anamnesis') = 0, 'altri atleti non leggono anamnesi');

-- ------------------------------------ 5. check_ins: source / field_sources (11) --
select pg_temp.ok(pg_temp.rows(:alice, $q$insert into check_ins(athlete_id,checkin_date,steps,resting_hr,hrv_ms,soreness_level,hunger_level,water_liters,active_kcal,source,field_sources)
     values ('a0000000-0000-0000-0000-000000000001',current_date+1,9000,52,68.5,4,3,2.5,450,'garmin','{"steps":"garmin"}')$q$) = 1,
  'atleta inserisce il log mattutino completo (tutte le nuove metriche)');
select pg_temp.ok(pg_temp.chk($q$select source = 'manual' and field_sources = '{}' from check_ins where checkin_date = current_date + 1 and athlete_id = 'a0000000-0000-0000-0000-000000000001'$q$),
  'atleta non può dichiararsi "garmin": source forzato a manual');
select pg_temp.ok(pg_temp.denied(:alice, $q$update check_ins set steps=-5$q$), 'vincoli CHECK sulle metriche');
select pg_temp.as_backend();
update check_ins set source = 'garmin', field_sources = '{"steps":"garmin","hrv_ms":"garmin"}', steps = 12000, hrv_ms = 70
  where athlete_id = :alice and checkin_date = current_date + 1;
select pg_temp.ok((select source = 'garmin' and field_sources ->> 'steps' = 'garmin' from check_ins where checkin_date = current_date + 1 and athlete_id = :alice),
  'backend (auth.uid NULL) può impostare source/field_sources');
select pg_temp.ok(pg_temp.rows(:alice, $q$update check_ins set steps=13000 where checkin_date=current_date+1$q$) = 1, 'atleta corregge a mano i passi');
select pg_temp.ok(pg_temp.chk($q$select not (field_sources ? 'steps') and field_sources ? 'hrv_ms' and source = 'garmin'
         from check_ins where checkin_date = current_date + 1 and athlete_id = 'a0000000-0000-0000-0000-000000000001'$q$),
  'correzione manuale di un campo sincronizzato: solo quel campo torna manuale');

-- ------------------------------------------------------ 6. wearable (12) -----
select pg_temp.ok(pg_temp.rows(:alice, $q$insert into wearable_connections(athlete_id,provider,status,external_user_id,last_synced_at,scopes)
     values ('a0000000-0000-0000-0000-000000000001','garmin','connected','fake',now(),'{x}')$q$) = 1, 'atleta crea una connessione');
select pg_temp.ok(pg_temp.chk($q$select status = 'disconnected' and external_user_id is null and last_synced_at is null and scopes = '{}'
         from wearable_connections where athlete_id = 'a0000000-0000-0000-0000-000000000001' and provider = 'garmin'$q$),
  'atleta non può creare una connessione "connected" né falsificare il sync');
select pg_temp.ok(pg_temp.denied(:alice, $q$update wearable_connections set status='connected'$q$), 'atleta non porta una connessione a connected');
select pg_temp.as_backend();
update wearable_connections set status='connected', external_user_id='g-123', last_synced_at=now(), scopes='{activity,sleep}' where athlete_id=:alice and provider='garmin';
insert into wearable_credentials (connection_id, credentials) select id, '{"refresh_token":"secret"}' from wearable_connections where athlete_id=:alice;
insert into wearable_sync_logs (connection_id, athlete_id, provider, status, records_processed)
  select id, athlete_id, provider, 'success', 3 from wearable_connections where athlete_id=:alice;
select pg_temp.ok(pg_temp.rows(:alice, $q$update wearable_connections set external_user_id='hack', last_synced_at=null$q$) = 1, 'atleta aggiorna la propria connessione');
select pg_temp.ok(pg_temp.chk($q$select external_user_id = 'g-123' and last_synced_at is not null from wearable_connections where athlete_id = 'a0000000-0000-0000-0000-000000000001'$q$),
  'atleta non altera external_user_id / last_synced_at');
select pg_temp.ok(pg_temp.rows(:carl, 'select 1 from wearable_connections') = 1
              and pg_temp.rows(:nina, 'select 1 from wearable_connections') = 1
              and pg_temp.rows(:eve,  'select 1 from wearable_connections') = 0, 'coach/nutrizionista attivi vedono i dispositivi; i non assegnati no');
select pg_temp.ok(pg_temp.denied(:carl,  'select 1 from wearable_credentials')
              and pg_temp.denied(:alice, 'select 1 from wearable_credentials'), 'token INACCESSIBILI a client (nemmeno all''atleta)');
select pg_temp.ok(pg_temp.denied(:carl, $q$update wearable_connections set status='disconnected'$q$) or pg_temp.rows(:carl, $q$update wearable_connections set status='disconnected'$q$) = 0,
  'coach non modifica le connessioni');
select pg_temp.ok(pg_temp.rows(:alice, 'select 1 from wearable_sync_logs') = 1
              and pg_temp.rows(:carl,  'select 1 from wearable_sync_logs') = 0
              and pg_temp.denied(:alice, $q$insert into wearable_sync_logs(connection_id,athlete_id,provider,status) select id,athlete_id,provider,'success' from wearable_connections$q$),
  'log di sync: letti dall''atleta, scritti solo dal backend');
select pg_temp.ok(pg_temp.rows(:alice, $q$update wearable_connections set status='disconnected'$q$) = 1, 'atleta scollega il dispositivo');
select pg_temp.ok(pg_temp.chk($q$select count(*) = 0 from wearable_credentials$q$), 'scollegare cancella i token');

-- --------------------------------------------------- 7. Storage (14) --------
do $$ begin
  if to_regclass('storage.objects') is null then raise notice 'SKIP: storage assente'; return; end if;
  perform pg_temp.ok((select count(*) from storage.buckets where id in ('progress-photos','workout-files','nutrition-files') and not public) = 3, 'bucket creati e privati');
  perform pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-000000000001', $q$insert into storage.objects(bucket_id,name) values ('progress-photos','a0000000-0000-0000-0000-000000000001/front.jpg')$q$) = 1, 'atleta carica foto nella propria cartella');
  perform pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-000000000001', $q$insert into storage.objects(bucket_id,name) values ('progress-photos','a0000000-0000-0000-0000-000000000002/x.jpg')$q$), 'atleta NON scrive nella cartella di un altro');
  perform pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-000000000001', $q$select 1 from storage.objects where bucket_id='progress-photos'$q$) = 1
                 and pg_temp.rows('d0000000-0000-0000-0000-000000000001', $q$select 1 from storage.objects where bucket_id='progress-photos'$q$) = 1
                 and pg_temp.rows('c0000000-0000-0000-0000-000000000002', $q$select 1 from storage.objects where bucket_id='progress-photos'$q$) = 0, 'foto: coach e nutrizionista attivi leggono, non assegnati no');
  perform pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-000000000001', $q$insert into storage.objects(bucket_id,name) values ('progress-photos','a0000000-0000-0000-0000-000000000001/c.jpg')$q$), 'coach NON carica foto progressi');
  perform pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-000000000001', $q$insert into storage.objects(bucket_id,name) values ('workout-files','a0000000-0000-0000-0000-000000000001/scheda.pdf')$q$) = 1, 'coach carica workout-files');
  perform pg_temp.ok(pg_temp.denied('d0000000-0000-0000-0000-000000000001', $q$insert into storage.objects(bucket_id,name) values ('workout-files','a0000000-0000-0000-0000-000000000001/x.pdf')$q$), 'nutrizionista NON carica workout-files');
  perform pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-000000000001', $q$select 1 from storage.objects where bucket_id='workout-files'$q$) = 1
                 and pg_temp.rows('d0000000-0000-0000-0000-000000000001', $q$select 1 from storage.objects where bucket_id='workout-files'$q$) = 1, 'workout-files: leggono atleta e nutrizionista');
  perform pg_temp.ok(pg_temp.rows('d0000000-0000-0000-0000-000000000001', $q$insert into storage.objects(bucket_id,name) values ('nutrition-files','a0000000-0000-0000-0000-000000000001/dieta.pdf')$q$) = 1
                 and pg_temp.denied('c0000000-0000-0000-0000-000000000001', $q$insert into storage.objects(bucket_id,name) values ('nutrition-files','a0000000-0000-0000-0000-000000000001/x.pdf')$q$)
                 and pg_temp.rows('c0000000-0000-0000-0000-000000000001', $q$select 1 from storage.objects where bucket_id='nutrition-files'$q$) = 1, 'nutrition-files: scrive nutrizionista, coach in sola lettura');
  perform pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-000000000002', $q$select 1 from storage.objects$q$) = 0, 'altro atleta non vede alcun file');
end $$;

-- ----------------------------------------------- 8. inviti pending (4) -------
select pg_temp.ok(pg_temp.denied(:nina, $q$select invite_athlete('alice@x','coaching')$q$), 'solo un coach può invitare per coaching');
select pg_temp.ok(pg_temp.try(:eve, $q$select invite_athlete('nessuno@x','coaching')$q$) like 'OK:%'
              and pg_temp.try(:eve, $q$select invite_athlete('carl@x','coaching')$q$)    like 'OK:%', 'email sconosciuta / non-atleta: stessa risposta, nessun errore (no enumerazione)');
select pg_temp.ok(pg_temp.try(:eve, $q$select invite_athlete('alice@x','coaching')$q$) like 'OK:%', 'coach invia invito');
select pg_temp.ok(pg_temp.chk($q$select status = 'pending' from athlete_assignments where professional_id = 'c0000000-0000-0000-0000-000000000002' and athlete_id = 'a0000000-0000-0000-0000-000000000001'$q$), 'invito creato in stato pending');
select pg_temp.ok(pg_temp.rows(:eve, 'select 1 from check_ins') = 0
              and pg_temp.rows(:eve, $q$select 1 from profiles where id='a0000000-0000-0000-0000-000000000001'$q$) = 0
              and pg_temp.rows(:eve, 'select 1 from workout_plans') = 0, 'pending NON sblocca dati né profilo');
select pg_temp.ok(pg_temp.rows(:alice, $q$select 1 from profiles where id='c0000000-0000-0000-0000-000000000002'$q$) = 1, 'atleta vede chi lo ha invitato');
select pg_temp.ok(pg_temp.denied(:eve, $q$update athlete_assignments set status='active' where professional_id='c0000000-0000-0000-0000-000000000002'$q$), 'il professionista NON si auto-attiva');
select pg_temp.ok(pg_temp.rows(:bob, $q$update athlete_assignments set status='active' where professional_id='c0000000-0000-0000-0000-000000000002'$q$) = 0, 'altro atleta non accetta inviti altrui');
select pg_temp.ok(pg_temp.rows(:alice, $q$update athlete_assignments set status='active' where professional_id='c0000000-0000-0000-0000-000000000002'$q$) = 1
              and pg_temp.rows(:eve, 'select 1 from check_ins') = 2, 'atleta accetta -> active -> dati condivisi visibili (2 check-in shared)');
select pg_temp.ok(pg_temp.rows(:eve, $q$update athlete_assignments set status='paused' where professional_id='c0000000-0000-0000-0000-000000000002'$q$) = 1
              and pg_temp.rows(:eve, 'select 1 from check_ins') = 0, 'pausa: accesso revocato subito');
select pg_temp.ok(pg_temp.denied(:eve, $q$update athlete_assignments set status='active' where professional_id='c0000000-0000-0000-0000-000000000002'$q$), 'il professionista non riattiva una pausa');
-- rifiuto e re-invito
select pg_temp.ok(pg_temp.try(:carl, $q$select invite_athlete('bob@x','coaching')$q$) like 'OK:%'
              and pg_temp.rows(:bob, $q$update athlete_assignments set status='ended' where professional_id='c0000000-0000-0000-0000-000000000001'$q$) = 1, 'atleta rifiuta l''invito');
select pg_temp.ok(pg_temp.chk($q$select status = 'ended' and ended_at is not null from athlete_assignments where athlete_id = 'a0000000-0000-0000-0000-000000000002'$q$), 'rifiuto -> ended con ended_at');
select pg_temp.ok(pg_temp.try(:carl, $q$select invite_athlete('bob@x','coaching')$q$) like 'OK:%', 're-invito: nessun errore');
select pg_temp.ok(pg_temp.chk($q$select status = 'ended' from athlete_assignments where athlete_id = 'a0000000-0000-0000-0000-000000000002'$q$), 'invito rifiutato NON viene riaperto dal professionista');
select pg_temp.ok(pg_temp.denied(:bob, $q$update athlete_assignments set status='pending'$q$), 'ended è terminale per i client');
select pg_temp.ok(pg_temp.rows(:adm, $q$update athlete_assignments set status='pending' where athlete_id='a0000000-0000-0000-0000-000000000002'$q$) = 1, 'admin può riaprire');
select pg_temp.ok(pg_temp.rows(:adm, $q$select 1 from athlete_assignments$q$) >= 3 and pg_temp.rows(:adm, 'select 1 from workout_plans') = 0, 'admin gestisce assegnamenti ma non legge dati sanitari');

-- ------------------------------- 9. inviti via email (non registrati) -------
select pg_temp.ok(pg_temp.rows(:eve, $q$select 1 from assignment_invitations where email in ('nessuno@x','carl@x')$q$) = 2, 'email non registrata / non-atleta: invito salvato');
select pg_temp.ok(pg_temp.chk($q$select count(*) = 0 from assignment_invitations where email = 'alice@x'$q$), 'atleta registrato: nessun invito via email, solo assegnamento');
select pg_temp.ok(pg_temp.denied(:eve, $q$select invite_athlete('non-una-email','coaching')$q$)
              and pg_temp.denied(:eve, $q$select invite_athlete(null,'coaching')$q$), 'email non valida rifiutata');
select pg_temp.ok(pg_temp.denied(:alice, $q$select invite_athlete('frank@x','coaching')$q$), 'un atleta non può invitare');
select pg_temp.ok(pg_temp.try(:carl, $q$select invite_athlete('carl@x','coaching')$q$) like 'OK:%'
              and pg_temp.rows(:carl, $q$select 1 from assignment_invitations$q$) = 0, 'auto-invito ignorato');
-- normalizzazione + re-invito
select pg_temp.ok(pg_temp.try(:carl, $q$select invite_athlete('  Frank@X ','coaching')$q$) like 'OK:%'
              and pg_temp.rows(:carl, $q$select 1 from assignment_invitations where email='frank@x'$q$) = 1, 'email normalizzata (spazi e maiuscole)');
select pg_temp.as_backend();
update assignment_invitations set expires_at = now() - interval '1 day' where email = 'frank@x';
select pg_temp.ok(pg_temp.try(:carl, $q$select invite_athlete('frank@x','coaching')$q$) like 'OK:%'
              and pg_temp.chk($q$select count(*) = 1 and bool_and(expires_at > now()) from assignment_invitations where email='frank@x'$q$), 're-invito: una sola riga, scadenza rinnovata');
-- RLS
select pg_temp.ok(pg_temp.rows(:eve,   $q$select 1 from assignment_invitations where email='frank@x'$q$) = 0
              and pg_temp.rows(:alice, 'select 1 from assignment_invitations') = 0
              and pg_temp.rows(:adm,   $q$select 1 from assignment_invitations where email='frank@x'$q$) = 1, 'inviti visibili solo a chi li ha creati e all''admin');
select pg_temp.ok(pg_temp.denied(:carl, $q$insert into assignment_invitations(email,professional_id,assignment_type) values ('z@x','c0000000-0000-0000-0000-000000000001','coaching')$q$)
              and pg_temp.denied(:carl, $q$update assignment_invitations set expires_at = now() + interval '10 years'$q$), 'il client non crea né modifica inviti direttamente');
select pg_temp.ok(pg_temp.rows(:eve,  $q$delete from assignment_invitations where email='frank@x'$q$) = 0
              and pg_temp.rows(:eve,  $q$delete from assignment_invitations where email='nessuno@x'$q$) = 1, 'si annullano solo i propri inviti');
-- registrazione: valido (carl, nina), scaduto (eve)
select pg_temp.ok(pg_temp.try(:nina, $q$select invite_athlete('frank@x','nutrition')$q$) like 'OK:%'
              and pg_temp.try(:eve,  $q$select invite_athlete('frank@x','coaching')$q$) like 'OK:%', 'più professionisti invitano la stessa email');
select pg_temp.as_backend();
update assignment_invitations set expires_at = now() - interval '1 day' where email = 'frank@x' and professional_id = :eve;
insert into auth.users (id, email, raw_user_meta_data) values (:frank, 'frank@x', '{"role":"atleta"}');
select pg_temp.ok(pg_temp.chk($q$select count(*) = 2 and bool_and(status = 'pending') and bool_and(professional_id <> 'c0000000-0000-0000-0000-000000000002')
         from athlete_assignments where athlete_id = 'a0000000-0000-0000-0000-000000000003'$q$), 'registrazione: inviti validi -> pending, scaduti ignorati');
select pg_temp.ok(pg_temp.chk($q$select count(*) = 0 from assignment_invitations where email = 'frank@x'$q$), 'inviti consumati: email eliminata dalla tabella');
select pg_temp.ok(pg_temp.rows(:carl, $q$select 1 from profiles where id='a0000000-0000-0000-0000-000000000003'$q$) = 0, 'invito convertito NON sblocca il profilo');
select pg_temp.ok(pg_temp.rows(:frank, $q$update athlete_assignments set status='active' where professional_id='c0000000-0000-0000-0000-000000000001'$q$) = 1
              and pg_temp.rows(:carl, $q$select 1 from profiles where id='a0000000-0000-0000-0000-000000000003'$q$) = 1, 'il nuovo atleta accetta -> professionista collegato');
-- professionista che nel frattempo ha perso il ruolo: la registrazione non si blocca
select pg_temp.ok(pg_temp.try(:eve, $q$select invite_athlete('gina@x','coaching')$q$) like 'OK:%', 'invito per gina');
select pg_temp.as_backend();
delete from public.user_roles where user_id = :eve and role = 'coach';
insert into auth.users (id, email, raw_user_meta_data) values (:gina, 'gina@x', '{"role":"atleta"}');
select pg_temp.ok(pg_temp.chk($q$select count(*) = 0 from athlete_assignments where athlete_id = 'a0000000-0000-0000-0000-000000000004'$q$)
              and pg_temp.chk($q$select count(*) = 1 from user_roles where user_id = 'a0000000-0000-0000-0000-000000000004' and role = 'atleta'$q$), 'ex-coach: invito ignorato, registrazione ok');
-- ruolo 'atleta' aggiunto dopo dall'admin (utente multi-ruolo)
select pg_temp.ok(pg_temp.try(:carl, $q$select invite_athlete('nina@x','coaching')$q$) like 'OK:%'
              and pg_temp.rows(:adm, $q$insert into user_roles(user_id,role) values ('d0000000-0000-0000-0000-000000000001','atleta')$q$) = 1
              and pg_temp.chk($q$select status = 'pending' from athlete_assignments where athlete_id = 'd0000000-0000-0000-0000-000000000001' and professional_id = 'c0000000-0000-0000-0000-000000000001'$q$),
  'ruolo atleta aggiunto dall''admin: invito convertito');

-- -------------------- 10. carichi eseguiti e salvataggio atomico (fase 3) ----
-- alice: coach attivo carl, nutrizionista attiva nina; scheda 1111… e piano 2222… attivi
select pg_temp.ok(pg_temp.rows(:alice, $q$insert into workout_set_logs(athlete_id,workout_exercise_id,exercise_name,set_number,reps,load_kg)
     select athlete_id, id, exercise_name, 1, 8, 80 from workout_exercises where exercise_name='Squat'$q$) = 1, 'atleta registra una serie');
select pg_temp.ok(pg_temp.rows(:carl, 'select 1 from workout_set_logs') = 1 and pg_temp.rows(:nina, 'select 1 from workout_set_logs') = 1
              and pg_temp.rows(:bob, 'select 1 from workout_set_logs') = 0 and pg_temp.rows(:adm, 'select 1 from workout_set_logs') = 0, 'serie: visibili solo ai professionisti attivi');
select pg_temp.ok(pg_temp.rows(:carl, 'update workout_set_logs set reps=99') = 0 and pg_temp.rows(:carl, 'delete from workout_set_logs') = 0, 'il coach non altera le serie');
select pg_temp.ok(pg_temp.denied(:bob, $q$insert into workout_set_logs(athlete_id,workout_exercise_id,exercise_name,set_number,reps)
     select 'a0000000-0000-0000-0000-000000000002', workout_exercise_id, 'x', 2, 5 from (select '11111111-1111-1111-1111-1111111111e9'::uuid as workout_exercise_id) z$q$), 'serie su esercizio non proprio rifiutata');
-- save_workout_plan: aggiorna mantenendo gli id, aggiunge, rimuove
create temp table ids as select id from workout_exercises where exercise_name = 'Squat' and athlete_id = :alice;
grant select on ids to authenticated;
select pg_temp.ok(pg_temp.try(:carl, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000001', jsonb_build_object(
     'id','11111111-1111-1111-1111-111111111111','title','Scheda v2','blocks', jsonb_build_array(
       jsonb_build_object('title','Nuovo','exercises', jsonb_build_array(jsonb_build_object('exercise_name','Panca','sets',3,'reps','8-10','load_kg',60.5))),
       jsonb_build_object('id','11111111-1111-1111-1111-1111111111b1','title','Blocco v2','exercises',
         jsonb_build_array(jsonb_build_object('id',(select id from ids),'exercise_name','Squat low bar','sets',5,'reps','5'))))))$q$) like 'OK:%', 'coach salva la scheda');
select pg_temp.ok(pg_temp.chk($q$select (select count(*) = 2 from workout_blocks where plan_id='11111111-1111-1111-1111-111111111111')
     and (select position = 1 and title = 'Blocco v2' from workout_blocks where id='11111111-1111-1111-1111-1111111111b1')
     and (select exercise_name = 'Squat low bar' and sets = 5 from workout_exercises where id = (select id from ids))
     and (select count(*) = 1 from workout_set_logs where workout_exercise_id = (select id from ids))$q$), 'blocchi riordinati, id esercizio e storico conservati');
select pg_temp.ok(pg_temp.denied(:nina,  $q$select save_workout_plan('a0000000-0000-0000-0000-000000000001','{"title":"x"}')$q$)
              and pg_temp.denied(:nina,  $q$select save_workout_plan('a0000000-0000-0000-0000-000000000001','{"id":"11111111-1111-1111-1111-111111111111","title":"x"}')$q$)
              and pg_temp.denied(:alice, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000001','{"id":"11111111-1111-1111-1111-111111111111","title":"x"}')$q$), 'solo il coach salva le proprie schede');
select pg_temp.ok(pg_temp.denied(:carl, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000001','{"title":"altro","blocks":[{"id":"11111111-1111-1111-1111-1111111111b1","title":"rubato"}]}')$q$)
              and pg_temp.chk($q$select count(*) = 0 from workout_plans where title = 'altro'$q$), 'blocco di un altro piano rifiutato, nulla salvato a metà');
select pg_temp.ok(pg_temp.try(:carl, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000001','{"id":"11111111-1111-1111-1111-111111111111","title":"vuota"}')$q$) like 'OK:%'
              and pg_temp.chk($q$select (select count(*) = 0 from workout_blocks where plan_id='11111111-1111-1111-1111-111111111111')
                   and (select count(*) = 1 from workout_set_logs where workout_exercise_id is null and exercise_name='Squat')$q$), 'esercizio rimosso: lo storico dell''atleta resta');
-- piani alimentari
select pg_temp.ok(pg_temp.try(:nina, $q$select save_nutrition_plan('a0000000-0000-0000-0000-000000000001','{"title":"Cut","kcal_target":2200,"protein_g":160,"meals":[{"name":"Pranzo","meal_type":"lunch","day_of_week":1,"kcal":700},{"name":"Cena","meal_type":"dinner"}]}')$q$) like 'OK:%'
              and pg_temp.chk($q$select count(*) = 2 from nutrition_meals m join nutrition_plans p on p.id = m.plan_id where p.title = 'Cut' and p.status = 'draft'$q$), 'nutrizionista salva un piano in bozza');
select pg_temp.ok(pg_temp.denied(:carl, $q$select save_nutrition_plan('a0000000-0000-0000-0000-000000000001','{"title":"x"}')$q$)
              and pg_temp.denied(:carl, $q$select save_nutrition_plan('a0000000-0000-0000-0000-000000000001','{"id":"22222222-2222-2222-2222-222222222222","title":"x"}')$q$), 'il coach non salva piani alimentari');
select pg_temp.ok(pg_temp.rows(:nina, $q$update nutrition_plans set status='active' where title='Cut'$q$) = 1
              and pg_temp.chk($q$select count(*) = 1 and bool_and(title = 'Cut') from nutrition_plans where athlete_id = 'a0000000-0000-0000-0000-000000000001' and status = 'active'$q$), 'un solo piano alimentare attivo');
-- email sugli inviti
select pg_temp.ok(pg_temp.chk($q$select invited_email = 'frank@x' from athlete_assignments where athlete_id = 'a0000000-0000-0000-0000-000000000003' and professional_id = 'd0000000-0000-0000-0000-000000000001'$q$)
              and pg_temp.chk($q$select invited_email = 'alice@x' from athlete_assignments where athlete_id = 'a0000000-0000-0000-0000-000000000001' and professional_id = 'c0000000-0000-0000-0000-000000000002'$q$), 'email digitata salvata sull''invito');
select pg_temp.ok(pg_temp.denied(:alice, $q$update athlete_assignments set invited_email='x'$q$), 'i client modificano solo lo stato');

-- ------------------ 11. misure dai professionisti, riapertura inviti (3b) ----
select pg_temp.ok(pg_temp.rows(:alice, $q$insert into body_measurements(athlete_id,waist_cm,measured_at) values ('a0000000-0000-0000-0000-000000000001',80,'2026-01-01')$q$) = 1, 'atleta inserisce le proprie misure');
select pg_temp.ok(pg_temp.rows(:nina, $q$insert into body_measurements(athlete_id,waist_cm,body_fat_pct,created_by) values ('a0000000-0000-0000-0000-000000000001',79,15,'a0000000-0000-0000-0000-000000000001')$q$) = 1
              and pg_temp.rows(:carl, $q$insert into body_measurements(athlete_id,arm_cm) values ('a0000000-0000-0000-0000-000000000001',38)$q$) = 1, 'nutrizionista e coach attivi inseriscono misure');
select pg_temp.ok(pg_temp.chk($q$select created_by = 'd0000000-0000-0000-0000-000000000001' from body_measurements where waist_cm = 79$q$), 'autore della misura non falsificabile');
select pg_temp.ok(pg_temp.denied(:carl, $q$insert into body_measurements(athlete_id,arm_cm,shared) values ('a0000000-0000-0000-0000-000000000001',38,false)$q$)
              and pg_temp.denied(:eve, $q$insert into body_measurements(athlete_id,arm_cm) values ('a0000000-0000-0000-0000-000000000001',38)$q$)
              and pg_temp.denied(:bob, $q$insert into body_measurements(athlete_id,arm_cm) values ('a0000000-0000-0000-0000-000000000001',38)$q$)
              and pg_temp.denied(:adm, $q$insert into body_measurements(athlete_id,arm_cm) values ('a0000000-0000-0000-0000-000000000001',38)$q$), 'misure non condivise o senza assegnamento attivo: rifiutate');
select pg_temp.ok(pg_temp.rows(:nina, 'update body_measurements set waist_cm = 78') = 1
              and pg_temp.chk($q$select count(*) = 1 from body_measurements where waist_cm = 80$q$), 'il professionista modifica solo le misure inserite da lui');
select pg_temp.ok(pg_temp.denied(:nina, 'update body_measurements set shared = false'), 'il professionista non cambia la condivisione');
select pg_temp.ok(pg_temp.rows(:carl, 'delete from body_measurements') = 1
              and pg_temp.chk('select count(*) = 2 from body_measurements'), 'il professionista elimina solo le proprie');
select pg_temp.ok(pg_temp.rows(:alice, 'update body_measurements set shared = false') = 2
              and pg_temp.rows(:nina, 'select 1 from body_measurements') = 0
              and pg_temp.rows(:nina, 'update body_measurements set waist_cm = 1') = 0, 'l''atleta revoca la condivisione anche sulle misure del professionista');
-- riapertura: ended -> pending solo admin, poi decide l'atleta
select pg_temp.ok(pg_temp.rows(:alice, $q$update athlete_assignments set status='ended' where professional_id='d0000000-0000-0000-0000-000000000001'$q$) = 1
              and pg_temp.denied(:nina,  $q$update athlete_assignments set status='pending' where athlete_id='a0000000-0000-0000-0000-000000000001'$q$)
              and pg_temp.denied(:alice, $q$update athlete_assignments set status='pending' where professional_id='d0000000-0000-0000-0000-000000000001'$q$), 'solo l''admin riapre un collegamento chiuso');
select pg_temp.ok(pg_temp.rows(:adm, $q$update athlete_assignments set status='pending' where status='ended' and athlete_id='a0000000-0000-0000-0000-000000000001'$q$) = 1
              and pg_temp.chk($q$select status = 'pending' and ended_at is null from athlete_assignments where athlete_id='a0000000-0000-0000-0000-000000000001' and professional_id='d0000000-0000-0000-0000-000000000001'$q$)
              and pg_temp.rows(:nina, 'select 1 from check_ins') = 0, 'riaperto in pending: nessun dato finché l''atleta non accetta');
select pg_temp.ok(pg_temp.rows(:alice, $q$update athlete_assignments set status='active' where professional_id='d0000000-0000-0000-0000-000000000001'$q$) = 1
              and pg_temp.rows(:nina, 'select 1 from check_ins') > 0, 'l''atleta accetta di nuovo');

-- -------------------- 12. vetrina, sponsorizzazioni, richieste (3c) ----------
-- hana: atleta free; ivan: coach; lara: nutrizionista
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  (:hana, 'hana@x', '{"role":"atleta","full_name":"Hana"}'), (:ivan, 'ivan@x', '{"role":"coach"}'), (:lara, 'lara@x', '{"role":"nutrizionista"}');
insert into check_ins (athlete_id, checkin_date, weight_kg, shared) values (:hana, current_date, 60, true);
select pg_temp.ok(pg_temp.rows(:ivan, $q$insert into professional_profiles(user_id,role_type,display_name) values ('c0000000-0000-0000-0000-000000000009','coach','Ivan')$q$) = 1, 'il professionista crea il proprio profilo');
select pg_temp.ok(pg_temp.denied(:ivan, $q$insert into professional_profiles(user_id,role_type,display_name) values ('c0000000-0000-0000-0000-000000000009','nutrizionista','x')$q$)
              and pg_temp.denied(:ivan, $q$insert into professional_profiles(user_id,role_type,display_name) values ('d0000000-0000-0000-0000-000000000009','nutrizionista','x')$q$)
              and pg_temp.denied(:hana, $q$insert into professional_profiles(user_id,role_type,display_name) values ('a0000000-0000-0000-0000-000000000009','coach','x')$q$)
              and pg_temp.denied(:adm,  $q$insert into professional_profiles(user_id,role_type,display_name) values ('f0000000-0000-0000-0000-000000000001','admin','x')$q$), 'profilo solo per sé e per un ruolo posseduto');
select pg_temp.ok(pg_temp.denied(:lara, $q$insert into professional_profiles(user_id,role_type,display_name,is_sponsored,sponsored_until) values ('d0000000-0000-0000-0000-000000000009','nutrizionista','Lara',true,now()+interval '30 days')$q$)
              and pg_temp.denied(:lara, $q$insert into professional_profiles(user_id,role_type,display_name,sponsored_until) values ('d0000000-0000-0000-0000-000000000009','nutrizionista','Lara',now()+interval '30 days')$q$), 'nessuno nasce sponsorizzato da solo');
select pg_temp.ok(pg_temp.rows(:hana, 'select 1 from professional_profiles') = 0 and pg_temp.rows(:ivan, 'select 1 from professional_profiles') = 1
              and pg_temp.rows(:adm, 'select 1 from professional_profiles') = 1 and pg_temp.denied(null, 'select public.request_professional(null,null)'), 'profilo nascosto: lo vedono solo il titolare e l''admin');
select pg_temp.ok(pg_temp.denied(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$), 'nessuna richiesta a chi non è in vetrina');
select pg_temp.ok(pg_temp.denied(:ivan, $q$update professional_profiles set is_listed=true, works_online=false$q$)
              and pg_temp.denied(:ivan, $q$update professional_profiles set avatar_url='http://x'$q$)
              and pg_temp.denied(:ivan, $q$update professional_profiles set user_id='c0000000-0000-0000-0000-000000000002'$q$)
              and pg_temp.rows(:ivan, $q$update professional_profiles set is_listed=true, specialties='{Forza}'$q$) = 1, 'messa in vetrina e vincoli');
select pg_temp.ok(pg_temp.rows(:hana, 'select 1 from professional_profiles') = 1 and pg_temp.rows(:hana, $q$update professional_profiles set bio='x'$q$) = 0
              and pg_temp.rows(:eve, $q$update professional_profiles set bio='x'$q$) = 0 and pg_temp.denied(:ivan, 'delete from professional_profiles'), 'in vetrina: visibile a tutti, modificabile solo dal titolare');
-- sponsorizzazione
select pg_temp.ok(pg_temp.denied(:ivan, $q$update professional_profiles set is_sponsored=true, sponsored_until=now()+interval '1 day'$q$)
              and pg_temp.denied(:ivan, $q$update professional_profiles set sponsored_until=now()+interval '1 year'$q$), 'il professionista non si sponsorizza');
select pg_temp.ok(pg_temp.rows(:adm, $q$update professional_profiles set is_sponsored=true, sponsored_until=now()+interval '30 days'$q$) = 1
              and pg_temp.denied(:ivan, $q$update professional_profiles set sponsored_until=now()+interval '1 year'$q$)
              and pg_temp.denied(:ivan, $q$update professional_profiles set is_sponsored=false$q$)
              and pg_temp.rows(:ivan, $q$update professional_profiles set bio='Nuova bio'$q$) = 1
              and pg_temp.chk($q$select is_sponsored and sponsored_until > now() from professional_profiles$q$), 'l''admin sponsorizza; il titolare modifica il resto senza toccarla');
select pg_temp.as_backend();
update professional_profiles set sponsored_until = now() + interval '60 days';
select pg_temp.ok(pg_temp.chk($q$select sponsored_until > now() + interval '59 days' from professional_profiles$q$), 'il backend aggiorna la sponsorizzazione');
-- richieste
select pg_temp.ok(pg_temp.denied(:ivan, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$)
              and pg_temp.denied(:eve,  $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$)
              and pg_temp.denied(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','nutrition')$q$)
              and pg_temp.denied(:hana, $q$insert into athlete_assignments(athlete_id,professional_id,assignment_type,initiated_by) values ('a0000000-0000-0000-0000-000000000009','c0000000-0000-0000-0000-000000000009','coaching','athlete')$q$), 'solo un atleta richiede, solo via RPC e per il tipo in vetrina');
select pg_temp.ok(pg_temp.rows(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$) = 1
              and pg_temp.rows(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$) = 1
              and pg_temp.chk($q$select count(*) = 1 and bool_and(status = 'pending' and initiated_by = 'athlete') from athlete_assignments where athlete_id='a0000000-0000-0000-0000-000000000009'$q$), 'richiesta creata una volta sola');
select pg_temp.ok(pg_temp.rows(:ivan, $q$select 1 from profiles where full_name='Hana'$q$) = 1 and pg_temp.rows(:eve, $q$select 1 from profiles where full_name='Hana'$q$) = 0
              and pg_temp.rows(:ivan, 'select 1 from check_ins') = 0, 'in attesa il professionista vede il nome, non i dati');
select pg_temp.ok(pg_temp.denied(:hana, $q$update athlete_assignments set status='active'$q$)
              and pg_temp.denied(:ivan, $q$update athlete_assignments set status='paused'$q$)
              and pg_temp.denied(:ivan, $q$update athlete_assignments set initiated_by='professional'$q$), 'l''atleta non accetta la propria richiesta');
select pg_temp.ok(pg_temp.rows(:ivan, $q$update athlete_assignments set status='active'$q$) = 1 and pg_temp.rows(:ivan, 'select 1 from check_ins') = 1
              and pg_temp.denied(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$), 'il professionista accetta; nessun duplicato se attivo');
-- l'atleta revoca, l'admin riapre: deve accettare l'atleta, non il professionista
select pg_temp.ok(pg_temp.rows(:hana, $q$update athlete_assignments set status='ended'$q$) = 1
              and pg_temp.denied(:ivan, $q$update athlete_assignments set status='active'$q$)
              and pg_temp.rows(:adm, $q$update athlete_assignments set status='pending' where athlete_id='a0000000-0000-0000-0000-000000000009'$q$) = 1
              and pg_temp.denied(:ivan, $q$update athlete_assignments set status='active'$q$)
              and pg_temp.rows(:ivan, 'select 1 from check_ins') = 0
              and pg_temp.denied(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$), 'riaperto dall''admin: serve di nuovo il consenso dell''atleta');
select pg_temp.ok(pg_temp.rows(:hana, $q$update athlete_assignments set status='ended'$q$) = 1
              and pg_temp.rows(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$) = 1
              and pg_temp.rows(:ivan, $q$update athlete_assignments set status='ended'$q$) = 1
              and pg_temp.rows(:ivan, $q$select 1 from profiles where full_name='Hana'$q$) = 0
              and pg_temp.rows(:hana, $q$select request_professional('c0000000-0000-0000-0000-000000000009','coaching')$q$) = 1
              and pg_temp.rows(:hana, $q$update athlete_assignments set status='ended'$q$) = 1
              and pg_temp.chk($q$select count(*) = 1 from athlete_assignments where athlete_id='a0000000-0000-0000-0000-000000000009'$q$), 'rifiuto, nuova richiesta e annullamento');
-- gli inviti del professionista funzionano come prima
select pg_temp.ok(pg_temp.try(:carl, $q$select invite_athlete('hana@x','coaching')$q$) like 'OK:%'
              and pg_temp.denied(:carl, $q$update athlete_assignments set status='active' where athlete_id='a0000000-0000-0000-0000-000000000009'$q$)
              and pg_temp.rows(:carl, $q$select 1 from profiles where full_name='Hana'$q$) = 0
              and pg_temp.rows(:hana, $q$update athlete_assignments set status='active' where professional_id='c0000000-0000-0000-0000-000000000001'$q$) = 1, 'invito del professionista: accetta solo l''atleta');
-- perdita del ruolo
select pg_temp.ok(pg_temp.rows(:adm, $q$delete from user_roles where user_id='c0000000-0000-0000-0000-000000000009' and role='coach'$q$) = 1
              and pg_temp.rows(:hana, 'select 1 from professional_profiles') = 0
              and pg_temp.rows(:ivan, 'update professional_profiles set is_listed=true') = 0, 'senza ruolo si esce dalla vetrina');

-- ------------------------ 13. piani creati dall'atleta (3d) ------------------
-- hana ha carl come coach attivo e nessun nutrizionista; lara è nutrizionista
select pg_temp.ok(pg_temp.try(:hana, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000009','{"title":"Mia","blocks":[{"title":"A","exercises":[{"exercise_name":"Trazioni","sets":3}]}]}')$q$) like 'OK:%'
              and pg_temp.chk($q$select owner = 'athlete' and status = 'draft' from workout_plans where title='Mia'$q$), 'l''atleta crea una scheda propria');
select pg_temp.ok(pg_temp.rows(:hana, $q$select 1 from workout_exercises where exercise_name='Trazioni'$q$) = 1
              and pg_temp.rows(:carl, $q$select 1 from workout_plans where title='Mia'$q$) = 0
              and pg_temp.rows(:carl, $q$select 1 from workout_blocks where title='A'$q$) = 0
              and pg_temp.rows(:carl, $q$select 1 from workout_exercises where exercise_name='Trazioni'$q$) = 0, 'la bozza dell''atleta la vede solo l''atleta');
select pg_temp.ok(pg_temp.rows(:hana, $q$update workout_plans set status='active' where title='Mia'$q$) = 1
              and pg_temp.rows(:carl, $q$select 1 from workout_exercises where exercise_name='Trazioni'$q$) = 1
              and pg_temp.rows(:alice, $q$select 1 from workout_plans where title='Mia'$q$) = 0, 'attiva: il coach la legge, gli estranei no');
select pg_temp.ok(pg_temp.rows(:carl, $q$update workout_plans set title='x' where title='Mia'$q$) = 0
              and pg_temp.rows(:carl, $q$delete from workout_plans where title='Mia'$q$) = 0
              and pg_temp.rows(:carl, $q$update workout_exercises set load_kg=1 where exercise_name='Trazioni'$q$) = 0
              and pg_temp.rows(:carl, $q$delete from workout_blocks where title='A'$q$) = 0
              and pg_temp.denied(:carl, $q$insert into workout_blocks(plan_id,athlete_id,title,position) select id, athlete_id, 'x', 9 from workout_plans where title='Mia'$q$), 'il coach non modifica la scheda dell''atleta');
select pg_temp.ok(pg_temp.rows(:hana, $q$update workout_plans set owner='professional' where title='Mia'$q$) = 1
              and pg_temp.chk($q$select owner = 'athlete' from workout_plans where title='Mia'$q$)
              and pg_temp.denied(:hana, $q$insert into workout_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000000001','x')$q$), 'proprietario non falsificabile, solo per sé');
-- la scheda del coach resta del coach
select pg_temp.ok(pg_temp.rows(:carl, $q$insert into workout_plans(athlete_id,title,owner) values ('a0000000-0000-0000-0000-000000000009','DelCoach','athlete')$q$) = 1
              and pg_temp.chk($q$select owner = 'professional' from workout_plans where title='DelCoach'$q$)
              and pg_temp.rows(:hana, $q$select 1 from workout_plans where title='DelCoach'$q$) = 0
              and pg_temp.rows(:carl, $q$update workout_plans set status='active' where title='DelCoach'$q$) = 1
              and pg_temp.rows(:hana, $q$select 1 from workout_plans where title='DelCoach'$q$) = 1
              and pg_temp.rows(:hana, $q$update workout_plans set title='x' where title='DelCoach'$q$) = 0
              and pg_temp.rows(:hana, $q$delete from workout_plans where title='DelCoach'$q$) = 0
              and pg_temp.denied(:hana, $q$insert into workout_blocks(plan_id,athlete_id,title) select id, athlete_id, 'x' from workout_plans where title='DelCoach'$q$), 'l''atleta non modifica la scheda del coach');
create temp table former as select id from workout_plans where title = 'DelCoach';
grant select on former to authenticated;
select pg_temp.ok(pg_temp.denied(:hana, $q$select archive_former_plan('coaching',(select id from former))$q$)
              and pg_temp.rows(:hana, $q$update athlete_assignments set status='ended' where professional_id='c0000000-0000-0000-0000-000000000001'$q$) = 1
              and pg_temp.denied(:alice, $q$select archive_former_plan('coaching',(select id from former))$q$)
              and pg_temp.try(:hana, $q$select archive_former_plan('coaching',(select id from former))$q$) like 'OK:%'
              and pg_temp.chk($q$select status = 'archived' from workout_plans where title='DelCoach'$q$), 'senza coach l''atleta archivia la vecchia scheda');
-- alimentazione: scrive solo il nutrizionista
select pg_temp.ok(pg_temp.denied(:hana, $q$select save_nutrition_plan('a0000000-0000-0000-0000-000000000009','{"title":"MiaDieta"}')$q$)
              and pg_temp.denied(:hana, $q$insert into nutrition_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000000009','x')$q$), 'l''atleta non crea piani alimentari');
select pg_temp.as_backend();
insert into athlete_assignments(athlete_id,professional_id,assignment_type,status) values (:hana, :lara, 'nutrition', 'active');
select pg_temp.ok(pg_temp.try(:lara, $q$select save_nutrition_plan('a0000000-0000-0000-0000-000000000009','{"title":"DiLara","meals":[{"name":"Pranzo"}]}')$q$) like 'OK:%'
              and pg_temp.rows(:hana, $q$select 1 from nutrition_plans where title='DiLara'$q$) = 0
              and pg_temp.rows(:lara, $q$update nutrition_plans set status='active' where title='DiLara'$q$) = 1
              and pg_temp.rows(:hana, 'select 1 from nutrition_meals') = 1
              and pg_temp.rows(:hana, $q$update nutrition_plans set title='x'$q$) = 0
              and pg_temp.rows(:hana, 'delete from nutrition_plans') = 0
              and pg_temp.rows(:hana, $q$update nutrition_meals set name='x'$q$) = 0
              and pg_temp.denied(:hana, $q$insert into nutrition_meals(plan_id,athlete_id,name) select id, athlete_id, 'x' from nutrition_plans where title='DiLara'$q$), 'l''atleta legge soltanto il piano ricevuto');
create temp table former_diet as select id from nutrition_plans where title = 'DiLara';
grant select on former_diet to authenticated;
select pg_temp.ok(pg_temp.denied(:hana, $q$select archive_former_plan('nutrition',(select id from former_diet))$q$)
              and pg_temp.rows(:hana, $q$update athlete_assignments set status='ended' where professional_id='d0000000-0000-0000-0000-000000000009'$q$) = 1
              and pg_temp.try(:hana, $q$select archive_former_plan('nutrition',(select id from former_diet))$q$) like 'OK:%'
              and pg_temp.chk($q$select status = 'archived' from nutrition_plans where title='DiLara'$q$), 'senza nutrizionista l''atleta può solo archiviare il vecchio piano');

-- --------------------------- 14. coda delle email (fase 4) -------------------
select pg_temp.as_backend();
delete from email_outbox;
create function pg_temp.mails(_kind text) returns bigint language sql as $$ select count(*) from public.email_outbox where kind = _kind $$;
select pg_temp.ok(pg_temp.denied(:lara, 'select 1 from email_outbox') and pg_temp.denied(:adm, 'select 1 from email_outbox')
              and pg_temp.denied(:lara, 'select * from claim_emails(10)') and pg_temp.denied(:lara, 'select finish_email(gen_random_uuid())')
              and pg_temp.denied(:lara, $q$select queue_email('invite','d0000000-0000-0000-0000-000000000009',null,'x@x','nutrition',null,null)$q$), 'la coda email è chiusa ai client');
select pg_temp.ok(pg_temp.try(:lara, $q$select invite_athlete('zoe@x','nutrition')$q$) like 'OK:%'
              and pg_temp.try(:lara, $q$select invite_athlete('zoe@x','nutrition')$q$) like 'OK:%'
              and pg_temp.rows(:lara, $q$delete from assignment_invitations where email='zoe@x'$q$) = 1
              and pg_temp.try(:lara, $q$select invite_athlete('zoe@x','nutrition')$q$) like 'OK:%'
              and pg_temp.mails('invitation') = 1, 'invito per email accodato una volta sola in 24 ore');
select pg_temp.ok((select count(*) from claim_emails(10)) = 0 and pg_temp.chk($q$select status = 'skipped' from email_outbox$q$), 'invito annullato: l''email non parte');
select pg_temp.ok(pg_temp.try(:lara, $q$select invite_athlete('zoe@x','nutrition')$q$) like 'OK:%'
              and pg_temp.try(:lara, $q$select invite_athlete('bob@x','nutrition')$q$) like 'OK:%'
              and pg_temp.mails('invitation') = 2, 'annullato e rifatto: riparte');
insert into professional_profiles(user_id,role_type,display_name,is_listed) values (:lara,'nutrizionista','Dott.ssa Lara',true);
select pg_temp.as_backend();
create temp table got as select * from claim_emails(10);
select pg_temp.ok((select count(*) from got) = (select count(*) from email_outbox where status = 'sending')
              and (select bool_and(actor_name = 'Dott.ssa Lara' and not to_professional) from got)
              and exists (select 1 from got where recipient = 'zoe@x' and kind = 'invitation'), 'destinatario e nome ricavati dal database');
select pg_temp.ok((select count(*) from claim_emails(10)) = 0, 'un''email presa in carico non viene ripresa subito');
select finish_email(id) from got where recipient = 'zoe@x';
select pg_temp.ok(pg_temp.chk($q$select status = 'sent' and sent_at is not null from email_outbox where recipient_email='zoe@x' and status <> 'skipped'$q$), 'email segnata come inviata');
-- alla registrazione l'invito diventa assegnamento senza una seconda email
insert into auth.users (id, email, raw_user_meta_data) values ('a0000000-0000-0000-0000-0000000000aa', 'zoe@x', '{"role":"atleta","full_name":"Zoe"}');
select pg_temp.ok(pg_temp.chk($q$select count(*) = 1 from athlete_assignments where athlete_id='a0000000-0000-0000-0000-0000000000aa'$q$)
              and pg_temp.chk($q$select count(*) = 0 from email_outbox where recipient_id='a0000000-0000-0000-0000-0000000000aa'$q$), 'registrazione: nessuna email doppia');
-- accettazione dell'invito: avviso al professionista
delete from email_outbox;
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000000aa', $q$update athlete_assignments set status='active'$q$) = 1, 'zoe accetta');
select pg_temp.as_backend();
select pg_temp.ok((select count(*) = 1 and bool_and(kind = 'accepted' and recipient = 'lara@x' and actor_name = 'Zoe' and to_professional) from claim_emails(10)), 'accettazione notificata al professionista');
-- richiesta dell'atleta, rifiuto, nuovi tentativi
delete from email_outbox;
select pg_temp.ok(pg_temp.rows(:hana, $q$select request_professional('d0000000-0000-0000-0000-000000000009','nutrition')$q$) = 1, 'hana richiede lara');
select pg_temp.as_backend();
drop table got; create temp table got as select * from claim_emails(10);
select pg_temp.ok((select count(*) = 1 and bool_and(kind = 'request' and recipient = 'lara@x' and actor_name = 'Hana' and to_professional) from got), 'richiesta notificata al professionista');
select finish_email(id, 'HTTP 503', true) from got;
select pg_temp.ok((select count(*) from claim_emails(10)) = 0 and pg_temp.chk($q$select status = 'pending' and next_attempt_at > now() and attempts = 1 from email_outbox$q$), 'errore temporaneo: nuovo tentativo più tardi');
update email_outbox set next_attempt_at = now(), attempts = 5;
select pg_temp.ok((select count(*) from claim_emails(10)) = 0 and pg_temp.chk($q$select status = 'failed' from email_outbox$q$), 'dopo 5 tentativi ci si ferma');
select pg_temp.ok(pg_temp.rows(:lara, $q$update athlete_assignments set status='ended' where athlete_id='a0000000-0000-0000-0000-000000000009' and status='pending'$q$) = 1
              and pg_temp.mails('declined') = 1, 'rifiuto notificato all''atleta');
-- limite giornaliero
select pg_temp.as_backend();
insert into email_outbox(kind,actor_id,recipient_email,assignment_type,status) select 'invitation', :lara, 'n' || n || '@x', 'nutrition', 'sent' from generate_series(1,30) n;
select pg_temp.ok(pg_temp.denied(:lara, $q$select invite_athlete('altro@x','nutrition')$q$)
              and pg_temp.chk($q$select count(*) = 0 from assignment_invitations where email='altro@x'$q$), 'oltre 30 inviti al giorno: rifiutato senza lasciare tracce');

-- --------------------------- 15. multisport (fase 5) ------------------------
select pg_temp.as_backend();
delete from professional_profiles where user_id = :ivan;
insert into user_roles(user_id, role) values (:ivan, 'coach') on conflict do nothing; -- revocato più sopra
select pg_temp.ok(pg_temp.rows(:ivan, 'select 1 from sports') >= 20
              and pg_temp.denied(:ivan, $q$insert into sports values ('x-sport','X sport')$q$), 'catalogo sport in sola lettura');
select pg_temp.ok(pg_temp.rows(:ivan, $q$insert into professional_profiles(user_id,role_type,display_name,sports,specialized_sports) values ('c0000000-0000-0000-0000-000000000009','coach','Ivan','{running,hyrox,running,football}','{hyrox}')$q$) = 1
              and pg_temp.chk($q$select sports = '{football,hyrox,running}' and specialized_sports = '{hyrox}' from professional_profiles where display_name='Ivan'$q$), 'il coach indica più sport e le specializzazioni');
select pg_temp.ok(pg_temp.denied(:ivan, $q$update professional_profiles set sports='{inventato}', specialized_sports='{}'$q$)
              and pg_temp.denied(:ivan, $q$update professional_profiles set specialized_sports='{crossfit}'$q$)
              and pg_temp.denied(:lara, $q$update professional_profiles set sports='{running}'$q$), 'sport inesistenti, specializzazioni non seguite e nutrizionisti rifiutati');
select pg_temp.ok(pg_temp.try(:hana, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000009','{"title":"Corsa","sport":"running"}')$q$) like 'OK:%'
              and pg_temp.denied(:hana, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000009','{"title":"No","sport":"inventato"}')$q$), 'scheda con sport del catalogo');
select pg_temp.ok(pg_temp.try(:hana, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000009', jsonb_build_object('id',(select id from workout_plans where title='Corsa'),'title','Corsa 2'))$q$) like 'OK:%'
              and pg_temp.chk($q$select sport = 'running' from workout_plans where title='Corsa 2'$q$), 'un''app non aggiornata non azzera lo sport');
select pg_temp.ok(pg_temp.try(:hana, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000009', jsonb_build_object('id',(select id from workout_plans where title='Corsa 2'),'title','Corsa 2','sport',null))$q$) like 'OK:%'
              and pg_temp.chk($q$select sport is null from workout_plans where title='Corsa 2'$q$), 'lo sport si può togliere');

-- ------------------------ 16. registro attività (fase 5) --------------------
select pg_temp.as_backend();
delete from email_outbox;
delete from athlete_assignments where athlete_id = :hana or professional_id = :ivan;
delete from workout_plans where athlete_id = :hana;
delete from activity_log;
create function pg_temp.log(_u uuid, _args text default '') returns text language plpgsql as $$
declare r text; begin
  perform set_config('request.jwt.claim.sub', _u::text, true);
  execute 'set local role authenticated';
  execute 'select string_agg(action || ''|'' || coalesce(actor_name,''-'') || ''|'' || coalesce(subject_name,''-'') || ''|'' || coalesce(detail,''-''), '','' order by id) from get_activity(' || _args || ')' into r;
  execute 'reset role'; return coalesce(r, '');
end $$;
select pg_temp.ok(pg_temp.denied(:adm, 'select 1 from activity_log') and pg_temp.denied(:ivan, 'delete from activity_log')
              and pg_temp.denied(:ivan, $q$select log_activity('role.added',null,null)$q$)
              and pg_temp.denied(:ivan, 'select * from get_activity(true)') and pg_temp.denied(null, 'select * from get_activity()'), 'registro chiuso ai client, vista completa solo all''admin');
update profiles set full_name = 'Ivan' where id = :ivan;
select pg_temp.ok(pg_temp.try(:ivan, $q$select invite_athlete('hana@x','coaching')$q$) like 'OK:%', 'ivan invita hana');
select pg_temp.ok(pg_temp.log(:ivan) = 'assignment.invited|Ivan|hana@x|coaching'
              and pg_temp.log(:hana) = 'assignment.invited|Ivan|Hana|coaching', 'prima dell''accettazione il coach non scopre il nome');
select pg_temp.ok(pg_temp.rows(:hana, $q$update athlete_assignments set status='active' where status='pending'$q$) = 1
              and pg_temp.log(:ivan) = 'assignment.invited|Ivan|Hana|coaching,assignment.accepted|Hana|Ivan|coaching', 'accettazione registrata per entrambi');
select pg_temp.as_backend(); delete from activity_log where action <> 'assignment.accepted';
select pg_temp.ok(pg_temp.try(:ivan, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000009','{"title":"Segreta"}')$q$) like 'OK:%'
              and pg_temp.log(:ivan, $q$p_category => 'workout'$q$) = 'workout.created|Ivan|Hana|Segreta'
              and pg_temp.log(:hana, $q$p_category => 'workout'$q$) = '', 'la bozza del coach non compare nel registro dell''atleta');
select pg_temp.ok(pg_temp.rows(:ivan, $q$update workout_plans set status='active' where title='Segreta'$q$) = 1
              and pg_temp.rows(:ivan, $q$update workout_plans set description='a' where title='Segreta'$q$) = 1
              and pg_temp.rows(:ivan, $q$update workout_plans set description='b' where title='Segreta'$q$) = 1
              and pg_temp.log(:hana, $q$p_category => 'workout,nutrition'$q$) = 'workout.activated|Ivan|Hana|Segreta,workout.updated|Ivan|Hana|Segreta', 'attivazione e una sola riga per modifiche ravvicinate');
select pg_temp.ok(pg_temp.log(:adm, $q$true, 'workout'$q$) = 'workout.created|Ivan|Hana|-,workout.activated|Ivan|Hana|-,workout.updated|Ivan|Hana|-'
              and pg_temp.log(:eve) = '', 'l''admin vede gli eventi senza titoli, gli estranei nulla');
select pg_temp.ok(pg_temp.try(:hana, $q$select save_workout_plan('a0000000-0000-0000-0000-000000000009','{"title":"Mia"}')$q$) like 'OK:%'
              and pg_temp.log(:ivan, $q$p_category => 'workout'$q$) not like '%Mia%', 'le schede dell''atleta restano nel suo registro');
update profiles set full_name = 'Capo' where id = :adm;
select pg_temp.ok(pg_temp.rows(:adm, $q$insert into user_roles(user_id,role) values ('a0000000-0000-0000-0000-000000000009','coach')$q$) = 1
              and pg_temp.log(:hana, $q$p_category => 'role'$q$) = 'role.added|Amministrazione|Hana|coach'
              and pg_temp.log(:adm, $q$true, 'role'$q$) = 'role.added|Capo|Hana|coach', 'cambio di ruolo registrato senza rivelare il nome dell''admin');
select pg_temp.ok((select count(*) from (select 1 from get_activity(true, null, null, 2)) x) = 2
              and (select min(id) from get_activity(true, null, null, 2)) > (select max(id) from get_activity(true, null, (select min(id) from get_activity(true, null, null, 2)), 2)), 'paginazione senza sovrapposizioni');
-- cancellazione di un account: il registro resta, anonimo
select pg_temp.as_backend();
delete from auth.users where id = :hana;
select pg_temp.ok(pg_temp.chk($q$select count(*) > 0 from activity_log where action = 'assignment.accepted' and actor_id is null$q$), 'account eliminato: attività anonime');

-- ----------------------- 17. accessi ed errori (fase 5b) --------------------
select pg_temp.as_backend();
delete from activity_log;
update auth.users set last_sign_in_at = now() where id = :ivan;
update auth.users set raw_user_meta_data = raw_user_meta_data, last_sign_in_at = last_sign_in_at where id = :ivan;
update auth.users set encrypted_password = 'x' where id = :ivan;
select pg_temp.ok(pg_temp.log(:ivan, $q$p_category => 'access'$q$) = 'access.login|Ivan|-|-,access.password|Ivan|-|-'
              and pg_temp.log(:adm, $q$true, 'access'$q$) = 'access.login|Ivan|-|-,access.password|Ivan|-|-'
              and pg_temp.log(:eve) = '', 'accessi visibili solo all''interessato e all''admin');
select pg_temp.as_backend();
alter table activity_log add constraint broken check (action <> 'access.login') not valid;
update auth.users set last_sign_in_at = now() + interval '1 hour' where id = :ivan;
select pg_temp.ok(pg_temp.chk($q$select last_sign_in_at > now() from auth.users where email='ivan@x'$q$), 'se il registro si rompe il login funziona lo stesso');
alter table activity_log drop constraint broken;

select pg_temp.ok(pg_temp.try(:ivan, $q$select report_error('query','Boom','stack','/app')$q$) like 'OK:%'
              and pg_temp.try(:eve, $q$select report_error('query',' Boom ','altro','/app')$q$) like 'OK:%'
              and pg_temp.try(:eve, $q$select report_error('query','  ')$q$) like 'OK:%'
              and pg_temp.chk($q$select count(*) = 1 and bool_and(occurrences = 2 and stack = 'stack' and last_user_id = 'c0000000-0000-0000-0000-000000000002') from app_errors$q$), 'errori uguali raggruppati, vuoti ignorati');
select pg_temp.ok(pg_temp.denied(:ivan, $q$insert into app_errors(fingerprint,source,message,is_anonymous) values ('x','query','x',false)$q$)
              and pg_temp.denied(:ivan, $q$select report_error('inventata','x')$q$)
              and pg_temp.rows(:ivan, 'select 1 from app_errors') = 0 and pg_temp.rows(:ivan, 'delete from app_errors') = 0
              and pg_temp.rows(:adm, 'select 1 from app_errors') = 1, 'errori leggibili solo dall''admin');
select pg_temp.as_backend();
set local role anon;
select report_error('script', 'anonimo ' || n) from generate_series(1, 30) n;
reset role;
select pg_temp.ok((select count(*) from app_errors where is_anonymous) = 20, 'chi non è registrato crea al massimo 20 errori nuovi all''ora');
select pg_temp.ok(pg_temp.try(:ivan, $q$select report_error('script','reale')$q$) like 'OK:%'
              and pg_temp.chk($q$select count(*) = 1 from app_errors where message='reale'$q$), 'il limite degli anonimi non blocca gli utenti');
select pg_temp.ok(pg_temp.rows(:adm, $q$delete from app_errors where message='reale'$q$) = 1, 'l''admin elimina gli errori risolti');

-- ----------------------- 18. gestione dell'account (fase 6) -----------------
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000bb', 'max@x', '{"role":"atleta","full_name":"Max"}'),
  ('c0000000-0000-0000-0000-0000000000bb', 'mia@x', '{"role":"coach","full_name":"Mia"}');
insert into athlete_assignments(athlete_id,professional_id,assignment_type,status) values
  ('a0000000-0000-0000-0000-0000000000bb','c0000000-0000-0000-0000-0000000000bb','coaching','active');
insert into check_ins(athlete_id,checkin_date,weight_kg) values ('a0000000-0000-0000-0000-0000000000bb',current_date,70);
create temp table exported(who text, data jsonb);
grant all on exported to authenticated;
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000000bb', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000000bb','{"title":"Nascosta"}')$q$) like 'OK:%'
              and pg_temp.rows('a0000000-0000-0000-0000-0000000000bb', $q$insert into exported select 'max', export_my_data()$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000bb', $q$insert into exported select 'mia', export_my_data()$q$) = 1, 'ognuno esporta i propri dati');
select pg_temp.as_backend();
select pg_temp.ok((select jsonb_array_length(data->'check_ins') = 1 and data->'workout_plans' = '[]' and data::text not like '%Nascosta%' from exported where who='max')
              and (select data->'check_ins' = '[]' and data->'workout_plans' = '[]' and not data ? 'athletes'
                      and jsonb_array_length(data->'athlete_assignments') = 1 and jsonb_array_length(data->'activity') > 0 from exported where who='mia'),
  'la copia non contiene bozze del coach né dati sanitari altrui');
select pg_temp.ok(pg_temp.denied(null, 'select export_my_data()') and pg_temp.denied(null, 'select delete_my_account()'), 'servizi dell''account solo per chi ha effettuato l''accesso');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000000bb', $q$update workout_plans set created_by = null where title='Nascosta'$q$) = 1
              and pg_temp.chk($q$select created_by = 'c0000000-0000-0000-0000-0000000000bb' from workout_plans where title='Nascosta'$q$), 'un client non può cancellare l''autore');
select pg_temp.as_backend();
insert into storage.objects(bucket_id,name) values ('progress-photos','a0000000-0000-0000-0000-0000000000bb/f.jpg');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000000bb', 'select delete_my_account()'), 'non si cancella l''account lasciando foto orfane');
-- Supabase vieta i DELETE diretti sullo Storage: qui si imita l'API Storage, che li abilita
-- così. Le policy restano attive e sono quelle sotto esame.
select set_config('storage.allow_delete_query', 'true', true);
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000000bb', $q$insert into storage.objects(bucket_id,name) values ('avatars','a0000000-0000-0000-0000-0000000000bb/avatar')$q$) = 1
              and pg_temp.denied('a0000000-0000-0000-0000-0000000000bb', $q$insert into storage.objects(bucket_id,name) values ('avatars','c0000000-0000-0000-0000-0000000000bb/avatar')$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000bb', $q$delete from storage.objects where bucket_id='avatars'$q$) = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000000bb', $q$delete from storage.objects$q$) = 2, 'foto profilo: ognuno solo la propria');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000000bb', 'select delete_my_account()') like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from auth.users where email='mia@x')
                                    and exists (select 1 from check_ins where athlete_id='a0000000-0000-0000-0000-0000000000bb')
                                    and exists (select 1 from workout_plans where title='Nascosta')
                                    and not exists (select 1 from athlete_assignments where athlete_id='a0000000-0000-0000-0000-0000000000bb')$q$), 'il coach si cancella, i dati dell''atleta restano all''atleta');
select pg_temp.ok(pg_temp.try('a0000000-0000-0000-0000-0000000000bb', 'select delete_my_account()') like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from profiles where full_name='Max') and not exists (select 1 from check_ins where athlete_id='a0000000-0000-0000-0000-0000000000bb')
                                    and not exists (select 1 from workout_plans where title='Nascosta')$q$), 'l''atleta cancella account e dati');
select pg_temp.ok(pg_temp.try(:adm, 'select delete_my_account()') like 'ERR:%unico amministratore%', 'l''unico admin non può cancellarsi');

-- ---------------- 19. resistenza e modelli di scheda (fase 7) ---------------
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000cc', 'noa@x', '{"role":"atleta","full_name":"Noa"}'),
  ('c0000000-0000-0000-0000-0000000000cc', 'ugo@x', '{"role":"coach","full_name":"Ugo"}'),
  ('c0000000-0000-0000-0000-0000000000dd', 'pia@x', '{"role":"coach","full_name":"Pia"}');
insert into athlete_assignments(athlete_id,professional_id,assignment_type,status) values
  ('a0000000-0000-0000-0000-0000000000cc','c0000000-0000-0000-0000-0000000000cc','coaching','active');
select pg_temp.ok(pg_temp.chk($q$select default_kind = 'time' from sports where id='running'$q$)
              and pg_temp.chk($q$select default_kind = 'load' from sports where id='powerlifting'$q$), 'ogni sport propone il suo tipo di esercizio');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000000cc', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000000cc',
  '{"title":"Ripetute","blocks":[{"title":"A","exercises":[{"exercise_name":"400","kind":"run","sets":6,"distance_m":400,"pace_s_km":270},{"exercise_name":"Squat","sets":3,"load_kg":80}]}]}')$q$) like 'OK:%'
              and pg_temp.chk($q$select kind='time' and distance_m=400 and pace_s_km=270 from workout_exercises where exercise_name='400'$q$)
              and pg_temp.chk($q$select kind='load' and distance_m is null from workout_exercises where exercise_name='Squat' and athlete_id='a0000000-0000-0000-0000-0000000000cc'$q$), 'i tipi tolti, mandati da un''app non aggiornata, diventano a tempo o distanza');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000000cc', $q$select save_workout_plan(p.athlete_id, jsonb_build_object('id',p.id,'title',p.title,'blocks',
    jsonb_build_array(jsonb_build_object('id',b.id,'title','A','exercises',jsonb_build_array(jsonb_build_object('id',e.id,'exercise_name','400','sets',5))))))
  from workout_plans p join workout_blocks b on b.plan_id=p.id join workout_exercises e on e.block_id=b.id where e.exercise_name='400'$q$) like 'OK:%'
              and pg_temp.chk($q$select sets=5 and kind='time' and distance_m=400 and pace_s_km=270 from workout_exercises where exercise_name='400'$q$), 'un''app non aggiornata non azzera distanza e ritmo');
select pg_temp.as_backend();
update workout_plans set status='active' where title='Ripetute';
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000000cc', $q$insert into workout_set_logs(athlete_id,workout_exercise_id,exercise_name,set_number,distance_m,duration_s) select athlete_id,id,exercise_name,1,400,108 from workout_exercises where exercise_name='400'$q$) = 1
              and pg_temp.denied('a0000000-0000-0000-0000-0000000000cc', $q$insert into workout_set_logs(athlete_id,exercise_name,set_number) values ('a0000000-0000-0000-0000-0000000000cc','vuota',1)$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000cc', $q$select 1 from workout_set_logs where duration_s=108$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000dd', $q$select 1 from workout_set_logs where duration_s=108$q$) = 0, 'l''atleta registra distanza e tempo, li vede solo il suo coach');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000000cc', $q$insert into workout_templates(title,sport,blocks) values ('Base','running','[{"title":"A","exercises":[]}]')$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000cc', $q$update workout_templates set title='Base 10 km'$q$) = 1
              and pg_temp.chk($q$select created_by='c0000000-0000-0000-0000-0000000000cc' from workout_templates where title='Base 10 km'$q$), 'il coach crea e modifica i suoi modelli');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000000dd', 'select 1 from workout_templates') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000dd', $q$update workout_templates set title='x'$q$) = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000dd', 'delete from workout_templates') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000000cc', 'select 1 from workout_templates') = 0
              and pg_temp.rows(null, 'select 1 from workout_templates') = 0
              and not has_table_privilege('anon', 'public.workout_templates', 'select'), 'i modelli sono privati');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000000cc', $q$insert into workout_templates(title) values ('x')$q$)
              and pg_temp.denied(:lara, $q$insert into workout_templates(title) values ('x')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000000dd', $q$insert into workout_templates(title,created_by) values ('x','c0000000-0000-0000-0000-0000000000cc')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000000cc', $q$insert into workout_templates(title,blocks) values ('x','{}')$q$), 'modelli creati solo da coach, a proprio nome e ben formati');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000000cc', $q$select 1 where jsonb_array_length(export_my_data()->'workout_templates') = 1$q$) = 1, 'i modelli sono nella copia dei dati');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000000cc', 'select delete_my_account()') like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from workout_templates)$q$), 'i modelli si cancellano con l''account');

-- ---------------- 20. note private e diario alimentare (fase 8) -------------
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000ee', 'zoe-f8@x', '{"role":"atleta","full_name":"Zoe"}'),
  ('c0000000-0000-0000-0000-0000000000ee', 'leo-f8@x', '{"role":"coach","full_name":"Leo"}'),
  ('c0000000-0000-0000-0000-0000000000ff', 'kim-f8@x', '{"role":"coach","full_name":"Kim"}'),
  ('d0000000-0000-0000-0000-0000000000ee', 'nut-f8@x', '{"role":"nutrizionista","full_name":"Nut"}');
insert into athlete_assignments(athlete_id,professional_id,assignment_type,status) values
  ('a0000000-0000-0000-0000-0000000000ee','c0000000-0000-0000-0000-0000000000ee','coaching','active'),
  ('a0000000-0000-0000-0000-0000000000ee','d0000000-0000-0000-0000-0000000000ee','nutrition','active');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000000ee', $q$insert into coaching_notes(athlete_id,content) values ('a0000000-0000-0000-0000-0000000000ee','di Leo')$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000000ee', $q$insert into nutrition_notes(athlete_id,content) values ('a0000000-0000-0000-0000-0000000000ee','di Nut')$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000ee', $q$update coaching_notes set content='di Leo 2'$q$) = 1, 'ogni professionista scrive le proprie note');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000000ee', 'select 1 from coaching_notes') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000000ee', 'select 1 from nutrition_notes') = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000000ee', 'select 1 from coaching_notes') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000ee', 'select 1 from nutrition_notes') = 0
              and pg_temp.rows(:adm, 'select 1 from coaching_notes') = 0, 'note invisibili ad atleta, altro professionista e admin');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000000ff', $q$insert into coaching_notes(athlete_id,content) values ('a0000000-0000-0000-0000-0000000000ee','x')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000000ee', $q$insert into coaching_notes(athlete_id,content) values ('a0000000-0000-0000-0000-0000000000ee','  ')$q$), 'note solo sui propri atleti e non vuote');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000000ee', $q$select 1 where jsonb_array_length(export_my_data()->'coaching_notes') = 1$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000000ee', $q$select 1 where export_my_data()->'coaching_notes' = '[]'$q$) = 1, 'le note sono nella copia dei dati di chi le scrive');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000000ee', $q$insert into food_diary_entries(athlete_id,meal_type,description,kcal) values ('a0000000-0000-0000-0000-0000000000ee','lunch','Riso',500)$q$) = 1
              and pg_temp.denied('a0000000-0000-0000-0000-0000000000ee', $q$insert into food_diary_entries(athlete_id,description) values ('a0000000-0000-0000-0000-0000000000ee',' ')$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000ee', 'select 1 from food_diary_entries') = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000000ee', 'select 1 from food_diary_entries') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000ff', 'select 1 from food_diary_entries') = 0, 'diario alimentare: scrive l''atleta, leggono i suoi professionisti');
select pg_temp.ok(pg_temp.rows('d0000000-0000-0000-0000-0000000000ee', $q$update food_diary_entries set kcal=1$q$) = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000000ee', 'delete from food_diary_entries') = 0
              and pg_temp.denied('d0000000-0000-0000-0000-0000000000ee', $q$insert into food_diary_entries(athlete_id,description) values ('a0000000-0000-0000-0000-0000000000ee','x')$q$), 'i professionisti non scrivono nel diario');
select pg_temp.as_backend();
update athlete_assignments set status='ended' where professional_id='c0000000-0000-0000-0000-0000000000ee';
insert into athlete_assignments(athlete_id,professional_id,assignment_type,status) values
  ('a0000000-0000-0000-0000-0000000000ee','c0000000-0000-0000-0000-0000000000ff','coaching','active');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000000ff', 'select 1 from coaching_notes') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000ff', 'delete from coaching_notes') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000000ee', 'select 1 from coaching_notes') = 0, 'chi subentra non legge le note del collega, chi smette perde l''accesso');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000000ee', 'select delete_my_account()') like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from coaching_notes where content like 'di Leo%')$q$), 'le note si cancellano con l''autore');

-- ------------- 21. giorni di allenamento, appuntamenti, notifiche (fase 9) ----
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000009a1', 'at-f9@x', '{"role":"atleta","full_name":"Ada"}'), ('c0000000-0000-0000-0000-0000000009a1', 'co-f9@x', '{"role":"coach","full_name":"Coach9"}'),
  ('c0000000-0000-0000-0000-0000000009a2', 'cx-f9@x', '{"role":"coach","full_name":"Altro9"}'), ('d0000000-0000-0000-0000-0000000009a1', 'nu-f9@x', '{"role":"nutrizionista","full_name":"Nutri9"}');
insert into workout_plans(id,athlete_id,title,status,owner) values
  ('91111111-1111-1111-1111-111111111111','a0000000-0000-0000-0000-0000000009a1','Mia','active','athlete'), ('91111111-1111-1111-1111-111111111112','a0000000-0000-0000-0000-0000000009a1','Bozza','draft','athlete');
insert into workout_blocks(id,plan_id,athlete_id,position,title) values
  ('92222222-2222-2222-2222-222222222221','91111111-1111-1111-1111-111111111111','a0000000-0000-0000-0000-0000000009a1',0,'A'),
  ('92222222-2222-2222-2222-222222222222','91111111-1111-1111-1111-111111111112','a0000000-0000-0000-0000-0000000009a1',0,'B');

select pg_temp.ok(pg_temp.try('a0000000-0000-0000-0000-0000000009a1', $q$select schedule_workouts('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','2027-01-04','2027-01-10','[{"day":"2027-01-04","block_id":"92222222-2222-2222-2222-222222222221"},{"day":"2027-01-06","block_id":null}]')$q$) like 'OK:%'
              and pg_temp.try('a0000000-0000-0000-0000-0000000009a1', $q$select schedule_workouts('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','2027-01-04','2027-01-10','[{"day":"2027-01-05"}]')$q$) like 'OK:%'
              and pg_temp.chk($q$select array_agg(day) = '{2027-01-05}' from planned_workouts where athlete_id='a0000000-0000-0000-0000-0000000009a1'$q$), 'senza coach l''atleta programma da solo, riprogrammare sostituisce il periodo');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$insert into planned_workouts(athlete_id,plan_id,day) values ('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111112','2027-01-07')$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$insert into planned_workouts(athlete_id,plan_id,block_id,day) values ('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','92222222-2222-2222-2222-222222222222','2027-01-07')$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$insert into planned_workouts(athlete_id,plan_id,day) values ('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','2027-01-05')$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$select schedule_workouts('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','2027-01-04','2027-01-10','[{"day":"2027-02-05"}]')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000009a2', $q$insert into planned_workouts(athlete_id,plan_id,day) values ('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','2027-01-08')$q$), 'rifiutati: bozze, blocchi di altre schede, doppioni, fuori periodo, estranei');
select pg_temp.as_backend();
select pg_temp.ok((select count(*) = 0 from notifications where user_id = 'a0000000-0000-0000-0000-0000000009a1'), 'nessuna notifica per ciò che si fa da soli');
insert into athlete_assignments(athlete_id,professional_id,assignment_type,status) values ('a0000000-0000-0000-0000-0000000009a1','c0000000-0000-0000-0000-0000000009a1','coaching','active'), ('a0000000-0000-0000-0000-0000000009a1','d0000000-0000-0000-0000-0000000009a1','nutrition','active');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$insert into planned_workouts(athlete_id,plan_id,day) values ('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','2027-01-08')$q$)
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$update planned_workouts set day='2027-01-09'$q$) = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', 'delete from planned_workouts') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', 'select 1 from planned_workouts') = 1, 'con un coach l''atleta vede i giorni ma non li cambia');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000009a1', $q$select schedule_workouts('a0000000-0000-0000-0000-0000000009a1','91111111-1111-1111-1111-111111111111','2027-01-04','2027-01-31','[{"day":"2027-01-11"},{"day":"2027-01-13"},{"day":"2027-01-15"}]')$q$) like 'OK:%'
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', $q$update planned_workouts set day='2027-01-16' where day='2027-01-15'$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000009a1', 'select 1 from planned_workouts') = 3
              and pg_temp.rows('d0000000-0000-0000-0000-0000000009a1', 'delete from planned_workouts') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a2', 'select 1 from planned_workouts') = 0, 'i giorni li gestisce il coach, il nutrizionista li legge');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$select 1 from notifications where kind='schedule.updated'$q$) = 1, 'tante modifiche al calendario, una sola notifica');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000009a1', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000009a1','{"title":"Nuova9"}')$q$) like 'OK:%'
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$select 1 from notifications where kind='workout.activated'$q$) = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', $q$update workout_plans set status='active' where title='Nuova9'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$select 1 from notifications where kind='workout.activated' and detail='Nuova9' and actor_id='c0000000-0000-0000-0000-0000000009a1'$q$) = 1, 'scheda notificata solo quando diventa attiva');

select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', $q$insert into appointments(athlete_id,title,starts_at) values ('a0000000-0000-0000-0000-0000000009a1','Test iniziale','2027-01-20 10:00+01')$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000009a1', $q$insert into appointments(athlete_id,title,starts_at) values ('a0000000-0000-0000-0000-0000000009a1','Visita','2027-01-21 10:00+01')$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', 'select 1 from appointments') = 2
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', 'select 1 from appointments') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a2', 'select 1 from appointments') = 0, 'appuntamenti visibili solo ai due interessati');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$insert into appointments(athlete_id,title,starts_at) values ('c0000000-0000-0000-0000-0000000009a1','x',now())$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000009a2', $q$insert into appointments(athlete_id,title,starts_at) values ('a0000000-0000-0000-0000-0000000009a1','x',now())$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000009a1', $q$insert into appointments(athlete_id,professional_id,title,starts_at) values ('a0000000-0000-0000-0000-0000000009a1','d0000000-0000-0000-0000-0000000009a1','x',now())$q$)
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$update appointments set title='x'$q$) = 0
              and pg_temp.denied('c0000000-0000-0000-0000-0000000009a1', $q$update appointments set cancelled_at=now()$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000009a2', $q$select cancel_appointment((select id from appointments limit 1))$q$), 'appuntamenti: creano solo i professionisti dell''atleta');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', $q$update appointments set starts_at='2027-01-22 10:00+01'$q$) = 1
              and pg_temp.try('a0000000-0000-0000-0000-0000000009a1', $q$select cancel_appointment((select id from appointments where title='Test iniziale'))$q$) like 'OK:%'
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', $q$update appointments set title='x'$q$) = 0
              and pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$select cancel_appointment((select id from appointments where title='Test iniziale'))$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', $q$select 1 from notifications where kind='appointment.cancelled' and actor_id='a0000000-0000-0000-0000-0000000009a1' and event_at='2027-01-22 10:00+01'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$select 1 from notifications where kind like 'appointment.%'$q$) = 3, 'spostamenti e annullamenti avvisano l''altra persona');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$insert into notifications(user_id,kind) values ('c0000000-0000-0000-0000-0000000009a1','schedule.updated')$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$update notifications set detail='x'$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000009a1', $q$select notify_user('c0000000-0000-0000-0000-0000000009a1','schedule.updated',null)$q$)
              and pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$update notifications set read_at=now() where read_at is null$q$) = 5
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', 'select 1 from notifications') = 1, 'notifiche: si leggono le proprie e si segnano solo come lette');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$select 1 where jsonb_array_length(export_my_data()->'planned_workouts') = 3 and jsonb_array_length(export_my_data()->'appointments') = 2$q$) = 1, 'agenda nella copia dei dati');
select pg_temp.as_backend();
update athlete_assignments set status='ended' where professional_id='c0000000-0000-0000-0000-0000000009a1';
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000009a1', $q$delete from planned_workouts where day='2027-01-11'$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000009a1', 'select 1 from planned_workouts') = 0, 'finita la collaborazione i giorni tornano all''atleta');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000009a1', 'select delete_my_account()') like 'OK:%' and pg_temp.try('a0000000-0000-0000-0000-0000000009a1', 'select delete_my_account()') like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from planned_workouts) and not exists (select 1 from appointments) and not exists (select 1 from notifications where user_id='a0000000-0000-0000-0000-0000000009a1')$q$), 'agenda e notifiche si cancellano con l''account');

-- ---------------- 22. scelta del ruolo al primo accesso ---------------------
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000010a1', 'pro-g@x', '{"role":"coach"}'),
  ('a0000000-0000-0000-0000-0000000010a1', 'google1@x', '{"full_name":"Gaia"}'),
  ('a0000000-0000-0000-0000-0000000010a2', 'google2@x', '{"role":"admin"}');
insert into assignment_invitations (email, professional_id, assignment_type) values ('google1@x', 'c0000000-0000-0000-0000-0000000010a1', 'coaching');
select pg_temp.ok(pg_temp.chk($q$select not exists (select 1 from user_roles where user_id in ('a0000000-0000-0000-0000-0000000010a1','a0000000-0000-0000-0000-0000000010a2'))$q$)
              and pg_temp.rows('a0000000-0000-0000-0000-0000000010a1', 'select 1 from pending_role_choices') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000010a1', 'select 1 from pending_role_choices') = 0, 'senza ruolo valido la scelta resta in sospeso, visibile solo a sé');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000010a2', $q$select choose_initial_role('admin')$q$)
              and pg_temp.denied(null, $q$select choose_initial_role('coach')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000010a1', $q$select choose_initial_role('nutrizionista')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000010a1', $q$insert into pending_role_choices(user_id) values ('c0000000-0000-0000-0000-0000000010a1')$q$), 'nessuno sceglie admin, sceglie due volte o riapre la scelta');
select pg_temp.ok(pg_temp.try('a0000000-0000-0000-0000-0000000010a1', $q$select choose_initial_role('atleta')$q$) like 'OK:%'
              and pg_temp.chk($q$select array_agg(role::text) = '{atleta}' from user_roles where user_id='a0000000-0000-0000-0000-0000000010a1'$q$)
              and pg_temp.chk($q$select exists (select 1 from athlete_assignments where athlete_id='a0000000-0000-0000-0000-0000000010a1' and status='pending')$q$), 'scelto atleta: ruolo assegnato e invito ricevuto');
select pg_temp.as_backend();
delete from user_roles where user_id='a0000000-0000-0000-0000-0000000010a1';
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000010a1', $q$select choose_initial_role('coach')$q$), 'chi ha perso il ruolo non se lo riassegna');

-- ---------------- 23. ripartenza programmata delle email --------------------
select pg_temp.as_backend();
select pg_temp.ok((select count(*) from cron.job where jobname = 'send-emails' and active) = 1
              and pg_temp.denied('a0000000-0000-0000-0000-0000000010a1', 'select run_email_queue()'), 'un solo job attivo, non avviabile dal client');
select public.run_email_queue();  -- senza segreti nel Vault non deve fallire

-- ---------------- 24. modulo contatti ---------------------------------------
select pg_temp.as_backend();
set local role anon;
select public.submit_contact_message('Ugo', ' Ugo@X.it ', 'Demo', 'Ciao');
select public.submit_contact_message('Bot', 'bot@x.it', 'Spam', 'Spam', 'http://spam');
reset role;
select pg_temp.ok((select count(*) from contact_messages where email = 'ugo@x.it' and status = 'pending') = 1
              and not exists (select 1 from contact_messages where email = 'bot@x.it'), 'chi non ha un account può scrivere, i bot no');
select pg_temp.ok(pg_temp.denied(:alice, 'select 1 from contact_messages')
              and pg_temp.denied(:alice, 'select claim_contact_messages()')
              and pg_temp.denied(:alice, $q$select submit_contact_message('A', 'non-valida', 'B', 'C')$q$), 'nessun client legge i messaggi, email non valida rifiutata');
select pg_temp.ok(pg_temp.try(:alice, $q$select submit_contact_message('Ugo', 'ugo@x.it', '2', 'x')$q$) like 'OK:%'
              and pg_temp.try(:alice, $q$select submit_contact_message('Ugo', 'ugo@x.it', '3', 'x')$q$) like 'OK:%'
              and pg_temp.try(:alice, $q$select submit_contact_message('Ugo', 'ugo@x.it', '4', 'x')$q$) like 'ERR:%3 messaggi%', 'massimo 3 messaggi al giorno per indirizzo');
select pg_temp.as_backend();
select pg_temp.ok((select count(*) from claim_contact_messages(10)) = 3 and (select count(*) from claim_contact_messages(10)) = 0, 'ogni messaggio si prende una volta sola');
select finish_contact_message(id, case subject when 'Demo' then null else 'x' end, subject = '2') from contact_messages;
select pg_temp.ok((select array_agg(status order by subject) from contact_messages where email = 'ugo@x.it') = array['pending', 'failed', 'sent'], 'esito registrato: ritentato, fallito, inviato');

-- ---------------- 25. consenso ai dati sanitari -----------------------------
select pg_temp.as_backend();
drop trigger zz_test_auto_consent on auth.users;
\set uma '''a0000000-0000-0000-0000-0000000025a1'''
\set cora '''c0000000-0000-0000-0000-0000000025a1'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:uma, 'uma@x', '{"role":"atleta","full_name":"Uma"}'), (:cora, 'cora@x', '{"role":"coach"}');
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status) values (:uma, :cora, 'coaching', 'active');
insert into check_ins (athlete_id, checkin_date, weight_kg, shared) values (:uma, current_date - 1, 60, true);
select pg_temp.ok(pg_temp.denied(:uma, $q$insert into check_ins(athlete_id,checkin_date,weight_kg) values ('a0000000-0000-0000-0000-0000000025a1',current_date,60)$q$)
              and pg_temp.denied(:uma, $q$update check_ins set weight_kg = 61$q$)
              and pg_temp.denied(:uma, $q$insert into journal_entries(athlete_id,content) values ('a0000000-0000-0000-0000-0000000025a1','x')$q$)
              and pg_temp.denied(:uma, $q$insert into workout_plans(athlete_id,title,owner) values ('a0000000-0000-0000-0000-0000000025a1','x','athlete')$q$)
              and pg_temp.denied(:uma, $q$insert into storage.objects(bucket_id,name) values ('progress-photos','a0000000-0000-0000-0000-0000000025a1/a.jpg')$q$), 'senza consenso l''atleta non inserisce dati sanitari');
select pg_temp.ok(pg_temp.rows(:uma, 'select 1 from check_ins') = 1
              and pg_temp.rows(:cora, 'select 1 from check_ins') = 0
              and pg_temp.denied(:cora, $q$insert into workout_plans(athlete_id,title) values ('a0000000-0000-0000-0000-0000000025a1','x')$q$)
              and pg_temp.rows(:cora, $q$select 1 from profiles where full_name = 'Uma'$q$) = 1
              and pg_temp.rows(:cora, 'select my_athletes_without_consent()') = 1, 'senza consenso il coach vede solo il nome, l''atleta rilegge i propri dati');
select pg_temp.ok(pg_temp.denied(:uma, $q$select grant_health_consent('vecchia')$q$)
              and pg_temp.denied(null, $q$select grant_health_consent('2026-12-17')$q$)
              and pg_temp.denied(:uma, $q$insert into health_consents(user_id,version) values ('a0000000-0000-0000-0000-0000000025a1','2026-12-17')$q$), 'il consenso passa solo dalla funzione, con la versione mostrata');
select pg_temp.ok(pg_temp.try(:uma, $q$select grant_health_consent('2026-12-17')$q$) like 'OK:%'
              and pg_temp.try(:uma, $q$select grant_health_consent('2026-12-17')$q$) like 'OK:%', 'consenso dato due volte senza errori');
select pg_temp.ok(pg_temp.rows(:uma, 'select 1 from health_consents') = 1
              and pg_temp.rows(:cora, 'select 1 from health_consents') = 0
              and pg_temp.rows(:cora, 'select 1 from check_ins') = 1
              and pg_temp.rows(:cora, 'select my_athletes_without_consent()') = 0
              and pg_temp.rows(:uma, $q$insert into check_ins(athlete_id,checkin_date,weight_kg) values ('a0000000-0000-0000-0000-0000000025a1',current_date,60)$q$) = 1
              and pg_temp.rows(:cora, $q$insert into workout_plans(athlete_id,title) values ('a0000000-0000-0000-0000-0000000025a1','x')$q$) = 1, 'con il consenso tutto funziona, senza doppioni');
select pg_temp.ok(pg_temp.denied(:uma, 'update health_consents set withdrawn_at = null')
              and pg_temp.denied(:uma, 'delete from health_consents')
              and pg_temp.try(:uma, 'select withdraw_health_consent()') like 'OK:%', 'la revoca passa solo dalla funzione');
select pg_temp.ok(pg_temp.rows(:cora, 'select 1 from check_ins') = 0
              and pg_temp.rows(:uma, 'delete from check_ins where checkin_date = current_date') = 1
              and pg_temp.rows(:uma, $q$select 1 where export_my_data()->'health_consents'->0->>'withdrawn_at' is not null$q$) = 1, 'revoca immediata: il coach non vede più nulla, la prova resta, l''atleta può eliminare');
select pg_temp.as_backend();
insert into health_consents (user_id, version) values (:uma, 'vecchia');
select pg_temp.ok(pg_temp.rows(:cora, 'select 1 from check_ins') = 0
              and pg_temp.try(:uma, $q$select grant_health_consent('2026-12-17')$q$) like 'OK:%'
              and pg_temp.rows(:cora, 'select 1 from check_ins') = 1
              and pg_temp.chk($q$select count(*) = 1 from health_consents where user_id = 'a0000000-0000-0000-0000-0000000025a1' and withdrawn_at is null$q$), 'un consenso alla versione precedente non vale più');

-- ---------------- 26. prova gratuita, piani e studio -------------------------
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000026a1', 'owner@x', now(), '{"role":"coach","full_name":"Olga"}'), ('d0000000-0000-0000-0000-0000000026a1', 'memb@x', now(), '{"role":"nutrizionista"}'),
  ('c0000000-0000-0000-0000-0000000026a2', 'altro@x', now(), '{"role":"coach"}');
insert into auth.users (id, email, raw_user_meta_data)
  select ('a0000000-0000-0000-0000-0000000026' || lpad(n::text, 2, '0'))::uuid, 'b' || n || '@x', '{"role":"atleta"}' from generate_series(1, 17) n;
insert into health_consents (user_id, version)
  select id, health_consent_version() from auth.users where email ~ '^b[0-9]+@x$';
insert into professional_profiles (user_id, role_type, display_name, is_listed) values ('c0000000-0000-0000-0000-0000000026a1', 'coach', 'Olga', true);
select pg_temp.ok((select source from billing_state('c0000000-0000-0000-0000-0000000026a1')) = 'trial'
              and (select trial_ends_at between now() + interval '29 days' and now() + interval '31 days' from billing_accounts where user_id = 'c0000000-0000-0000-0000-0000000026a1')
              and not exists (select 1 from billing_accounts where user_id = 'a0000000-0000-0000-0000-000000002601'), 'la prova di 30 giorni parte per i professionisti, non per gli atleti');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$update billing_accounts set trial_ends_at = now() + interval '9 years'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$insert into studio_members(owner_id,email) values ('c0000000-0000-0000-0000-0000000026a1','a@x')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$select billing_state('c0000000-0000-0000-0000-0000000026a2')$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000026a1', 'select 1 from billing_accounts') = 1
              and pg_temp.denied(null, 'select my_billing()'), 'nessuno si regala un piano o legge quello degli altri');
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status)
  select id, 'c0000000-0000-0000-0000-0000000026a1', 'coaching', 'active' from auth.users where email in ('b1@x', 'b2@x');
insert into workout_plans (athlete_id, title) values ('a0000000-0000-0000-0000-000000002601', 'Prova26');
update billing_accounts set trial_ends_at = now() - interval '1 minute' where user_id = 'c0000000-0000-0000-0000-0000000026a1';
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000026a1', $q$select 1 from workout_plans where title = 'Prova26'$q$) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$update workout_plans set title = 'x' where title = 'Prova26'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$insert into workout_plans(athlete_id,title) values ('a0000000-0000-0000-0000-000000002601','x')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$insert into coaching_notes(athlete_id,content) values ('a0000000-0000-0000-0000-000000002601','x')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$insert into workout_templates(title) values ('x')$q$)
              and pg_temp.try('c0000000-0000-0000-0000-0000000026a1', $q$select invite_athlete('nuovo@x', 'coaching')$q$) like 'ERR:%periodo di prova%', 'prova finita: sola lettura');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-000000002603', $q$select 1 from professional_profiles where display_name = 'Olga'$q$) = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000026a1', $q$select 1 from professional_profiles where display_name = 'Olga'$q$) = 1
              and pg_temp.try('a0000000-0000-0000-0000-000000002603', $q$select request_professional('c0000000-0000-0000-0000-0000000026a1', 'coaching')$q$) like 'ERR:%al momento%'
              and pg_temp.rows('a0000000-0000-0000-0000-000000002601', $q$insert into check_ins(athlete_id,checkin_date,weight_kg) values ('a0000000-0000-0000-0000-000000002601',current_date,60)$q$) = 1, 'fuori dalla vetrina, ma l''atleta continua a usare l''app');
select pg_temp.as_backend();
insert into assignment_invitations (email, professional_id, assignment_type) values ('tardi@x', 'c0000000-0000-0000-0000-0000000026a1', 'coaching');
insert into auth.users (id, email, raw_user_meta_data) values ('a0000000-0000-0000-0000-000000002650', 'tardi@x', '{"role":"atleta"}');
select pg_temp.ok(pg_temp.chk($q$select status = 'pending' from athlete_assignments where athlete_id = 'a0000000-0000-0000-0000-000000002650'$q$)
              and pg_temp.try('a0000000-0000-0000-0000-000000002650', $q$update athlete_assignments set status = 'active'$q$) like 'ERR:%al momento%', 'un invito di chi è scaduto non blocca l''iscrizione, ma non si può accettare');
select pg_temp.as_backend();
update billing_accounts set plan = 'starter', status = 'active' where user_id = 'c0000000-0000-0000-0000-0000000026a1';
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status)
  select id, 'c0000000-0000-0000-0000-0000000026a1', 'coaching', 'active' from auth.users where email ~ '^b([3-9]|1[0-5])@x$';
select pg_temp.ok(billing_athlete_count('c0000000-0000-0000-0000-0000000026a1') = 15
              and pg_temp.rows('c0000000-0000-0000-0000-0000000026a1', $q$update workout_plans set title = 'Prova26b' where title = 'Prova26'$q$) = 1
              and pg_temp.try('c0000000-0000-0000-0000-0000000026a1', $q$select invite_athlete('b16@x', 'coaching')$q$) like 'ERR:%15 atleti%'
              and pg_temp.try('a0000000-0000-0000-0000-000000002650', $q$update athlete_assignments set status = 'active'$q$) like 'ERR:%al momento%'
              and pg_temp.rows('a0000000-0000-0000-0000-000000002601', $q$update athlete_assignments set status = 'paused'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-000000002601', $q$update athlete_assignments set status = 'active'$q$) = 1, 'Starter si ferma a 15 atleti, le pause non liberano posti');
select pg_temp.as_backend();
update billing_accounts set plan = 'plus', billing_interval = 'year' where user_id = 'c0000000-0000-0000-0000-0000000026a1';
select pg_temp.ok((select max_athletes from billing_state('c0000000-0000-0000-0000-0000000026a1')) = 50
              and pg_temp.rows('c0000000-0000-0000-0000-0000000026a1', $q$select 1 where my_billing()->'subscription'->>'interval' = 'year'$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000026a1', $q$select invite_athlete('b16@x', 'coaching')$q$) = 1, 'Plus arriva a 50 atleti e si può pagare all''anno');
select pg_temp.as_backend();
update billing_accounts set plan = 'pro', status = 'past_due' where user_id = 'c0000000-0000-0000-0000-0000000026a1';
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-000000002650', $q$update athlete_assignments set status = 'active'$q$) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$select studio_add_member('memb@x')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', 'select delete_my_account()'), 'Pro senza limite anche mentre Stripe ritenta; niente colleghi, niente account eliminato con abbonamento aperto');
select pg_temp.as_backend();
update billing_accounts set plan = 'studio', status = 'active', seats = 5 where user_id = 'c0000000-0000-0000-0000-0000000026a1';
update billing_accounts set trial_ends_at = now() - interval '1 day' where user_id = 'd0000000-0000-0000-0000-0000000026a1';
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000026a1', $q$select studio_add_member(' Memb@X ')$q$) like 'OK:%'
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a1', $q$select studio_add_member('owner@x')$q$)
              and pg_temp.try('c0000000-0000-0000-0000-0000000026a1', $q$select studio_add_member('s1@x')$q$) like 'OK:%'
              and pg_temp.try('c0000000-0000-0000-0000-0000000026a1', $q$select studio_add_member('s2@x')$q$) like 'OK:%'
              and pg_temp.try('c0000000-0000-0000-0000-0000000026a1', $q$select studio_add_member('s3@x')$q$) like 'OK:%'
              and pg_temp.try('c0000000-0000-0000-0000-0000000026a1', $q$select studio_add_member('s4@x')$q$) like 'ERR:%5 professionisti%', 'Studio: i posti sono quelli comprati, titolare compreso');
select pg_temp.as_backend();
select id as invito from studio_members where email = 'memb@x' \gset
select pg_temp.ok((select source from billing_state('d0000000-0000-0000-0000-0000000026a1')) = 'expired'
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a2', format('select studio_accept(%L)', :'invito'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000026a2', format('select studio_remove_member(%L)', :'invito'))
              and pg_temp.rows('d0000000-0000-0000-0000-0000000026a1', $q$select 1 where my_billing()->'invites'->0->>'owner' = 'Olga'$q$) = 1
              and pg_temp.try('d0000000-0000-0000-0000-0000000026a1', format('select studio_accept(%L)', :'invito')) like 'OK:%', 'l''invito lo accetta solo il destinatario');
select pg_temp.ok((select source from billing_state('d0000000-0000-0000-0000-0000000026a1')) = 'studio'
              and pg_temp.rows('d0000000-0000-0000-0000-0000000026a1', $q$select 1 from workout_plans where title = 'Prova26b'$q$) = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000026a2', 'select 1 from studio_members') = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000026a1', 'select 1 from studio_members') = 1, 'il collega è coperto, ma non vede gli atleti del titolare');
select pg_temp.as_backend();
update billing_accounts set status = 'canceled' where user_id = 'c0000000-0000-0000-0000-0000000026a1';
select pg_temp.ok((select source from billing_state('d0000000-0000-0000-0000-0000000026a1')) = 'expired' and (select source from billing_state('c0000000-0000-0000-0000-0000000026a1')) = 'expired'
              and pg_temp.try('d0000000-0000-0000-0000-0000000026a1', format('select studio_remove_member(%L)', :'invito')) like 'OK:%'
              and pg_temp.try('c0000000-0000-0000-0000-0000000026a1', 'select delete_my_account()') like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from billing_accounts where user_id = 'c0000000-0000-0000-0000-0000000026a1')$q$), 'disdetta: si chiude per tutti; poi l''account si può eliminare');

-- ---------------- 27. muscoli degli esercizi ---------------------------------
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000027a1', 'muscoli@x', now(), '{"role":"coach"}'), ('a0000000-0000-0000-0000-0000000027a1', 'muscolia@x', now(), '{"role":"atleta"}');
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000027a1', health_consent_version());
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status) values ('a0000000-0000-0000-0000-0000000027a1', 'c0000000-0000-0000-0000-0000000027a1', 'coaching', 'active');
insert into workout_plans (id, athlete_id, title) values ('27000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-0000000027a1', 'V');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000027a1', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000027a1', '{"id":"27000000-0000-0000-0000-000000000001","title":"V","blocks":[{"id":"27000000-0000-0000-0000-000000000002","title":"G","exercises":[{"id":"27000000-0000-0000-0000-000000000003","exercise_name":"Macchina X","sets":3,"kind":"load","muscle":"Petto","secondary_muscles":["Spalle"]}]}]}')$q$) like 'OK:%'
              and pg_temp.chk($q$select muscle = 'Petto' and secondary_muscles = '{Spalle}' from workout_exercises where id = '27000000-0000-0000-0000-000000000003'$q$), 'i muscoli scelti si salvano');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000027a1', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000027a1', '{"id":"27000000-0000-0000-0000-000000000001","title":"V","blocks":[{"id":"27000000-0000-0000-0000-000000000002","title":"G","exercises":[{"id":"27000000-0000-0000-0000-000000000003","exercise_name":"Macchina X","sets":3}]}]}')$q$) like 'OK:%'
              and pg_temp.chk($q$select muscle = 'Petto' from workout_exercises where id = '27000000-0000-0000-0000-000000000003'$q$), 'una versione vecchia dell''app non li cancella');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000027a1', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000027a1', '{"id":"27000000-0000-0000-0000-000000000001","title":"V","blocks":[{"id":"27000000-0000-0000-0000-000000000002","title":"G","exercises":[{"id":"27000000-0000-0000-0000-000000000003","exercise_name":"Macchina X","sets":3,"muscle":null,"secondary_muscles":null}]}]}')$q$) like 'OK:%'
              and pg_temp.chk($q$select muscle is null and secondary_muscles is null from workout_exercises where id = '27000000-0000-0000-0000-000000000003'$q$), 'si torna al riconoscimento dal nome');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000027a1', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000027a1', '{"id":"27000000-0000-0000-0000-000000000001","title":"V","blocks":[{"id":"27000000-0000-0000-0000-000000000002","title":"G","exercises":[{"id":"27000000-0000-0000-0000-000000000003","exercise_name":"Macchina X","sets":3,"muscle":"Orecchie"}]}]}')$q$) like 'ERR:%'
              and pg_temp.try('c0000000-0000-0000-0000-0000000027a1', $q$select save_workout_plan('a0000000-0000-0000-0000-0000000027a1', '{"id":"27000000-0000-0000-0000-000000000001","title":"V","blocks":[{"id":"27000000-0000-0000-0000-000000000002","title":"G","exercises":[{"id":"27000000-0000-0000-0000-000000000003","exercise_name":"Macchina X","sets":3,"muscle":"Petto","secondary_muscles":["Orecchie"]}]}]}')$q$) like 'ERR:%', 'solo muscoli conosciuti');

-- ---------------- 28. funzioni per sport: test, sedute e gare ----------------
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000028a1', 'sportc@x', now(), '{"role":"coach"}'), ('c0000000-0000-0000-0000-0000000028a2', 'sportc2@x', now(), '{"role":"coach"}'),
  ('d0000000-0000-0000-0000-0000000028a1', 'sportn@x', now(), '{"role":"nutrizionista"}'), ('a0000000-0000-0000-0000-0000000028a1', 'sporta@x', now(), '{"role":"atleta"}');
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000028a1', health_consent_version());
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status) values
  ('a0000000-0000-0000-0000-0000000028a1', 'c0000000-0000-0000-0000-0000000028a1', 'coaching', 'active'), ('a0000000-0000-0000-0000-0000000028a1', 'd0000000-0000-0000-0000-0000000028a1', 'nutrition', 'active');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000028a1', $q$insert into performance_tests (athlete_id, test, value) values ('a0000000-0000-0000-0000-0000000028a1', 'run-5k', 1500)$q$) = 1 and pg_temp.rows('c0000000-0000-0000-0000-0000000028a1', $q$insert into performance_tests (athlete_id, test, value) values ('a0000000-0000-0000-0000-0000000028a1', 'run-5k', 1450)$q$) = 1, 'atleta e coach registrano i test');
select pg_temp.ok(pg_temp.denied('d0000000-0000-0000-0000-0000000028a1', $q$insert into performance_tests (athlete_id, test, value) values ('a0000000-0000-0000-0000-0000000028a1', 'run-5k', 1400)$q$) and pg_temp.denied('c0000000-0000-0000-0000-0000000028a2', $q$insert into performance_tests (athlete_id, test, value) values ('a0000000-0000-0000-0000-0000000028a1', 'run-5k', 1400)$q$), 'nutrizionista ed estranei no');
select pg_temp.ok(pg_temp.rows('d0000000-0000-0000-0000-0000000028a1', 'select 1 from performance_tests') = 2 and pg_temp.rows('c0000000-0000-0000-0000-0000000028a2', 'select 1 from performance_tests') = 0, 'li legge solo il team');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000028a1', 'update performance_tests set value = 1'), 'un test non si modifica');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000028a1', 'delete from performance_tests') = 1 and pg_temp.rows('a0000000-0000-0000-0000-0000000028a1', 'delete from performance_tests') = 1, 'il coach elimina solo i propri test');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000028a1', $q$insert into sport_sessions (athlete_id, sport, duration_min, rpe) values ('a0000000-0000-0000-0000-0000000028a1', 'tennis', 90, 7)$q$) = 1 and pg_temp.denied('c0000000-0000-0000-0000-0000000028a1', $q$insert into sport_sessions (athlete_id, sport, duration_min, rpe) values ('a0000000-0000-0000-0000-0000000028a1', 'tennis', 90, 7)$q$) and pg_temp.denied('d0000000-0000-0000-0000-0000000028a1', $q$insert into sport_sessions (athlete_id, sport, duration_min, rpe) values ('a0000000-0000-0000-0000-0000000028a1', 'tennis', 90, 7)$q$), 'le sedute le registra solo l''atleta');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000028a1', 'select 1 from sport_sessions') = 1 and pg_temp.rows('c0000000-0000-0000-0000-0000000028a2', 'select 1 from sport_sessions') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000028a1', 'update sport_sessions set rpe = 1') = 0 and pg_temp.rows('c0000000-0000-0000-0000-0000000028a1', 'delete from sport_sessions') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000028a1', 'update sport_sessions set rpe = 8') = 1, 'il coach le legge soltanto');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000028a1', 'update sport_sessions set rpe = 11'), 'fatica da 1 a 10');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000028a1', $q$select 1 where jsonb_array_length(export_my_data()->'sport_sessions') = 1 and export_my_data() ? 'performance_tests'$q$) = 1, 'sono nella copia dei dati');
select pg_temp.as_backend();
update billing_accounts set trial_ends_at = now() - interval '1 day' where user_id = 'c0000000-0000-0000-0000-0000000028a1';
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000028a1', $q$insert into performance_tests (athlete_id, test, value) values ('a0000000-0000-0000-0000-0000000028a1', 'run-5k', 1400)$q$) and pg_temp.rows('c0000000-0000-0000-0000-0000000028a1', 'select 1 from sport_sessions') = 1, 'con la prova scaduta il coach legge soltanto');
select pg_temp.ok(pg_temp.try('a0000000-0000-0000-0000-0000000028a1', 'select withdraw_health_consent()') like 'OK:%' and pg_temp.denied('a0000000-0000-0000-0000-0000000028a1', $q$insert into performance_tests (athlete_id, test, value) values ('a0000000-0000-0000-0000-0000000028a1', 'run-5k', 1400)$q$) and pg_temp.denied('a0000000-0000-0000-0000-0000000028a1', $q$insert into sport_sessions (athlete_id, sport, duration_min, rpe) values ('a0000000-0000-0000-0000-0000000028a1', 'tennis', 90, 7)$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000028a1', 'update sport_sessions set rpe = 5') and pg_temp.rows('c0000000-0000-0000-0000-0000000028a1', 'select 1 from sport_sessions') = 0, 'senza consenso non si scrive e il coach non vede');

-- ---------------- 29. scheda: recupero a testo libero ------------------------
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000029a1', 'schedac@x', now(), '{"role":"coach"}'), ('c0000000-0000-0000-0000-0000000029a2', 'schedac2@x', now(), '{"role":"coach"}'),
  ('a0000000-0000-0000-0000-0000000029a1', 'schedaa@x', now(), '{"role":"atleta"}');
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000029a1', health_consent_version());
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status) values ('a0000000-0000-0000-0000-0000000029a1', 'c0000000-0000-0000-0000-0000000029a1', 'coaching', 'active');
insert into workout_plans (id, athlete_id, title, status) values ('29000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-0000000029a1', 'S', 'active');
-- Salva come coach una scheda con un solo blocco e questi esercizi.
create function pg_temp.save29(_exercises text) returns text language plpgsql as $$ begin return
  pg_temp.try('c0000000-0000-0000-0000-0000000029a1', format('select save_workout_plan(%L, %L)', 'a0000000-0000-0000-0000-0000000029a1',
    '{"id":"29000000-0000-0000-0000-000000000001","title":"S","blocks":[{"id":"29000000-0000-0000-0000-000000000002","title":"G","exercises":[' || _exercises || ']}]}')); end $$;
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","sets":3,"kind":"load","rest":"60-90s","rest_seconds":90}$q$) like 'OK:%'
              and pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$select 1 from workout_exercises where rest = '60-90s' and rest_seconds = 90$q$) = 1, 'il recupero scritto dal coach arriva all''atleta');
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","sets":3,"rest_seconds":120}$q$) like 'OK:%'
              and pg_temp.chk($q$select rest is null and rest_seconds = 120 from workout_exercises where id = '29000000-0000-0000-0000-000000000003'$q$), 'un''app non aggiornata cambia i secondi: il testo vecchio non li contraddice');
select pg_temp.ok(pg_temp.save29($q${"exercise_name":"Squat","rest":"un recupero spiegato con una frase davvero troppo lunga"}$q$) like 'ERR:%', 'recupero al massimo di 40 caratteri');
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","sets":3,"techniques":["Drop set","Serie della casa"],"technique_note":"ultima serie"}$q$) like 'OK:%'
              and pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$select 1 from workout_exercises where techniques = '{Drop set,Serie della casa}' and technique_note = 'ultima serie'$q$) = 1, 'tecniche dell''elenco e personali arrivano all''atleta');
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","sets":4}$q$) like 'OK:%'
              and pg_temp.chk($q$select sets = 4 and cardinality(techniques) = 2 from workout_exercises where id = '29000000-0000-0000-0000-000000000003'$q$), 'un''app non aggiornata non le cancella');
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","sets":2,"reps":"6-8"},{"id":"29000000-0000-0000-0000-000000000004","exercise_name":"Squat","sets":3,"reps":"10-12","continues":true}$q$) like 'OK:%'
              and pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$insert into workout_set_logs (athlete_id, workout_exercise_id, exercise_name, set_number, reps) select athlete_id, id, exercise_name, 1, 10 from workout_exercises where athlete_id = 'a0000000-0000-0000-0000-0000000029a1'$q$) = 2
              and pg_temp.chk($q$select array_agg(continues order by position) = '{f,t}' from workout_exercises where athlete_id = 'a0000000-0000-0000-0000-0000000029a1'$q$), 'serie divise: due gruppi, ognuno con le proprie serie registrate');
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","sets":2},{"id":"29000000-0000-0000-0000-000000000004","exercise_name":"Squat","sets":3}$q$) like 'OK:%'
              and pg_temp.chk($q$select continues from workout_exercises where id = '29000000-0000-0000-0000-000000000004'$q$), 'un''app non aggiornata non le separa');
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ('a0000000-0000-0000-0000-0000000029a2', 'schedab@x', now(), '{"role":"atleta"}');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000029a1', $q$insert into storage.objects(bucket_id,name) values ('exercise-videos','c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f1.mp4')$q$) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000029a2', $q$insert into storage.objects(bucket_id,name) values ('exercise-videos','c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f2.mp4')$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000029a1', $q$insert into storage.objects(bucket_id,name) values ('exercise-videos','a0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f2.mp4')$q$), 'video: il coach carica solo nella propria cartella, l''atleta no');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$select 1 from storage.objects where bucket_id='exercise-videos'$q$) = 0, 'un video non ancora assegnato non lo vede nessun altro');
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","video_url":"https://youtu.be/aaaaaaaaaaa","video_path":"c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f1.mp4"}$q$) like 'OK:%'
              and pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$select 1 from storage.objects where bucket_id='exercise-videos'$q$) = 1 and pg_temp.rows('a0000000-0000-0000-0000-0000000029a2', $q$select 1 from storage.objects where bucket_id='exercise-videos'$q$) = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000029a2', $q$select 1 from storage.objects where bucket_id='exercise-videos'$q$) = 0, 'assegnato, lo vede l''atleta della scheda e nessun altro');
select pg_temp.ok(pg_temp.save29($q${"id":"29000000-0000-0000-0000-000000000003","exercise_name":"Squat","sets":3}$q$) like 'OK:%'
              and pg_temp.chk($q$select video_url is not null and video_path is not null from workout_exercises where id = '29000000-0000-0000-0000-000000000003'$q$), 'un''app non aggiornata non cancella i video');
select pg_temp.ok(pg_temp.save29($q${"exercise_name":"Squat","video_url":"javascript:alert(1)"}$q$) like 'ERR:%'
              and pg_temp.save29($q${"exercise_name":"Squat","video_url":null,"video_path":"../x.mp4"}$q$) like 'ERR:%', 'link e percorsi non validi respinti');
select pg_temp.as_backend();
insert into storage.objects(bucket_id,name) values ('exercise-videos','c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f3.mp4'), ('exercise-videos','c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f4.mp4');
update storage.objects set created_at = now() - interval '2 days' where name in ('c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f1.mp4', 'c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f3.mp4');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000029a1', $q$select 1 where unused_exercise_videos() = array['c0000000-0000-0000-0000-0000000029a1/29000000-0000-0000-0000-0000000000f3.mp4']$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000029a2', $q$select 1 where unused_exercise_videos() = '{}'$q$) = 1, 'si ripuliscono solo i propri video non usati e non recenti');
select pg_temp.ok(pg_temp.try('c0000000-0000-0000-0000-0000000029a1', 'select delete_my_account()') like 'ERR:%file%', 'non si cancella l''account lasciando video orfani');

-- ---------------- 30. calendario in abbonamento -------------------------------
select pg_temp.as_backend();
insert into planned_workouts (athlete_id, plan_id, day, notes) values
  ('a0000000-0000-0000-0000-0000000029a1', '29000000-0000-0000-0000-000000000001', current_date + 1, 'nota riservata'),
  ('a0000000-0000-0000-0000-0000000029a1', '29000000-0000-0000-0000-000000000001', current_date + 500, null);
insert into appointments (professional_id, athlete_id, title, starts_at, notes, cancelled_at) values
  ('c0000000-0000-0000-0000-0000000029a1', 'a0000000-0000-0000-0000-0000000029a1', 'Controllo', now() + interval '2 days', 'nota riservata', null),
  ('c0000000-0000-0000-0000-0000000029a1', 'a0000000-0000-0000-0000-0000000029a1', 'Saltato', now() + interval '3 days', null, now());
create temp table feeds(who text, n int, token text);
grant all on feeds to authenticated;
create function pg_temp.feed(_who text, _n int default 1) returns jsonb language plpgsql as $$
begin perform pg_temp.as_backend(); return public.calendar_feed((select token from feeds where who = _who and n = _n)); end $$;
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$insert into feeds select 'a', 1, calendar_token()$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000029a1', $q$insert into feeds select 'c', 1, calendar_token()$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000029a2', $q$insert into feeds select 'x', 1, calendar_token()$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$select 1 from feeds where who = 'a' and token = calendar_token()$q$) = 1
              and pg_temp.chk($q$select count(distinct token) = 3 and bool_and(token ~ '^[0-9a-f]{64}$') from feeds$q$), 'calendario: un codice per utente, sempre lo stesso finché non si rigenera');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000029a1', 'select 1 from calendar_feeds')
              and pg_temp.denied('a0000000-0000-0000-0000-0000000029a1', $q$select calendar_feed('x')$q$)
              and pg_temp.denied(null, 'select calendar_token()'), 'calendario: codici e contenuto chiusi ai client');
select pg_temp.ok(jsonb_array_length(pg_temp.feed('a')) = 3 and jsonb_array_length(pg_temp.feed('c')) = 3 and pg_temp.feed('x') = '[]', 'calendario: ognuno i propri eventi, chi è estraneo nessuno');
select pg_temp.ok(pg_temp.feed('c')::text not like '%riservata%' and pg_temp.feed('a') @> '[{"kind":"workout","title":"S","person":null}, {"title":"Saltato","cancelled":true}]', 'calendario: niente note, annullati segnati');
select pg_temp.as_backend();
update health_consents set withdrawn_at = now() where user_id = 'a0000000-0000-0000-0000-0000000029a1';
select pg_temp.ok(jsonb_array_length(pg_temp.feed('c')) = 2 and not pg_temp.feed('c') @> '[{"kind":"workout"}]', 'calendario: senza consenso il coach non vede gli allenamenti');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$insert into feeds select 'a', 2, calendar_token(true)$q$) = 1
              and pg_temp.feed('a', 1) is null and jsonb_array_length(pg_temp.feed('a', 2)) = 3, 'calendario: rigenerando, il vecchio link smette di funzionare');

-- ---------------- 31. esercizi preferiti --------------------------------------
-- calendar_feed() lascia l'identità in request.jwt.claims fino a fine transazione, che qui è una
-- sola per tutti i test: senza toglierla, l'utente anonimo sarebbe quello del test precedente.
select set_config('request.jwt.claims', '', true);
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000029a1', $q$insert into exercise_favorites (name) values ('Hack Squat'), ('Leg curl')$q$) = 2
              and pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', $q$insert into exercise_favorites (name) values ('Hack Squat')$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000029a1', 'select 1 from exercise_favorites') = 2
              and pg_temp.rows('a0000000-0000-0000-0000-0000000029a1', 'select 1 from exercise_favorites') = 1, 'preferiti: ognuno vede i propri');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000029a2', $q$insert into exercise_favorites (user_id, name) values ('c0000000-0000-0000-0000-0000000029a1', 'X')$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000029a2', 'delete from exercise_favorites') = 0
              and pg_temp.denied('c0000000-0000-0000-0000-0000000029a1', $q$update exercise_favorites set name = 'X'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000029a1', $q$insert into exercise_favorites (name) values (' ')$q$)
              and pg_temp.denied(null, $q$insert into exercise_favorites (name) values ('X')$q$), 'preferiti: nessuno tocca quelli degli altri');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000029a1', $q$delete from exercise_favorites where name = 'Leg curl'$q$) = 1, 'preferiti: si tolgono i propri');

-- ---------------- 32. l'amministratore elimina un account ---------------------
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000032a1', 'coach32@x', '{"role":"coach","full_name":"Coach32"}'),
  ('a0000000-0000-0000-0000-0000000032a1', 'atleta32@x', '{"role":"atleta","full_name":"Atleta32"}');
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000032a1', health_consent_version());
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status)
values ('a0000000-0000-0000-0000-0000000032a1', 'c0000000-0000-0000-0000-0000000032a1', 'coaching', 'active');
insert into workout_plans (athlete_id, title, status, created_by, owner)
values ('a0000000-0000-0000-0000-0000000032a1', 'Scheda32', 'active', 'c0000000-0000-0000-0000-0000000032a1', 'professional');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000032a1', $q$select admin_delete_account('a0000000-0000-0000-0000-0000000032a1')$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000032a1', $q$select admin_account_summary('a0000000-0000-0000-0000-0000000032a1')$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000032a1', $q$select admin_delete_account('a0000000-0000-0000-0000-0000000032a1')$q$)
              and pg_temp.denied(null, $q$select admin_delete_account('a0000000-0000-0000-0000-0000000032a1')$q$)
              and pg_temp.denied(:adm, $q$select assert_can_delete_account('a0000000-0000-0000-0000-0000000032a1')$q$), 'solo un admin elimina o consulta un account altrui');
select pg_temp.ok(pg_temp.try(:adm, format('select admin_delete_account(%L)', :adm)) like 'ERR:%Il mio account%'
              and pg_temp.try(:adm, 'select admin_delete_account(gen_random_uuid())') like 'ERR:%non trovato%'
              and pg_temp.try(:adm, 'select admin_delete_account(null)') like 'ERR:%non trovato%', 'admin: non se stesso, non un account inesistente');
select pg_temp.as_backend();
insert into user_roles (user_id, role) values ('c0000000-0000-0000-0000-0000000032a1', 'admin');
select pg_temp.ok(pg_temp.try(:adm, $q$select admin_delete_account('c0000000-0000-0000-0000-0000000032a1')$q$) like 'ERR:%togli prima il ruolo%', 'admin: non un altro admin');
select pg_temp.as_backend();
delete from user_roles where user_id = 'c0000000-0000-0000-0000-0000000032a1' and role = 'admin';
update billing_accounts set stripe_subscription_id = 'sub_32', plan = 'pro', status = 'active' where user_id = 'c0000000-0000-0000-0000-0000000032a1';
select pg_temp.ok(pg_temp.try(:adm, $q$select admin_delete_account('c0000000-0000-0000-0000-0000000032a1')$q$) like 'ERR:%abbonamento%', 'admin: non con l''abbonamento aperto');
select pg_temp.as_backend();
update billing_accounts set status = 'canceled' where user_id = 'c0000000-0000-0000-0000-0000000032a1';
insert into storage.objects (bucket_id, name) values ('exercise-videos', 'c0000000-0000-0000-0000-0000000032a1/v.mp4');
select pg_temp.ok(pg_temp.try(:adm, $q$select admin_delete_account('c0000000-0000-0000-0000-0000000032a1')$q$) like 'ERR:%file%', 'admin: non lasciando file orfani');
select pg_temp.as_backend();
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name like 'c0000000-0000-0000-0000-0000000032a1/%';
select pg_temp.ok(pg_temp.try(:adm, $q$select admin_delete_account('c0000000-0000-0000-0000-0000000032a1')$q$) like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from auth.users where email = 'coach32@x') and not exists (select 1 from profiles where full_name = 'Coach32')
                                  and exists (select 1 from workout_plans where title = 'Scheda32')$q$), 'admin: elimina il coach, l''atleta conserva la scheda');
select pg_temp.ok(pg_temp.try(:adm, $q$select admin_delete_account('a0000000-0000-0000-0000-0000000032a1')$q$) like 'OK:%'
              and pg_temp.chk($q$select not exists (select 1 from workout_plans where title = 'Scheda32')
                                  and (select count(*) = 2 from activity_log where action = 'account.deleted' and by_admin)
                                  and not exists (select 1 from activity_log where detail in ('Scheda32', 'Coach32', 'Atleta32'))$q$), 'admin: elimina l''atleta; nel registro restano solo i codici');

-- ---------------- 33. permessi espliciti --------------------------------------
-- Supabase in locale concede tutto in automatico, i progetti nuovi nulla. Una tabella su cui un
-- anonimo ha permessi è una tabella senza revoke e grant nella sua migrazione: in produzione
-- l'app non la leggerebbe.
select pg_temp.as_backend();
select pg_temp.ok(not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'p', 'm')
                              and has_table_privilege('anon', oid, 'select, insert, update, delete')), 'ogni tabella dichiara i propri permessi');

-- ---------------- 34. piani alimentari strutturati ----------------------------
select pg_temp.as_backend();
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000034a1', 'coach34@x', '{"role":"coach"}'),
  ('d0000000-0000-0000-0000-0000000034a1', 'nutri34@x', '{"role":"nutrizionista"}'),
  ('d0000000-0000-0000-0000-0000000034a2', 'altro34@x', '{"role":"nutrizionista"}'),
  ('a0000000-0000-0000-0000-0000000034a1', 'atleta34@x', '{"role":"atleta"}'),
  ('a0000000-0000-0000-0000-0000000034a2', 'estraneo34@x', '{"role":"atleta"}');
insert into health_consents (user_id, version) values
  ('a0000000-0000-0000-0000-0000000034a1', health_consent_version()), ('a0000000-0000-0000-0000-0000000034a2', health_consent_version());
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status) values
  ('a0000000-0000-0000-0000-0000000034a1', 'c0000000-0000-0000-0000-0000000034a1', 'coaching', 'active'),
  ('a0000000-0000-0000-0000-0000000034a1', 'd0000000-0000-0000-0000-0000000034a1', 'nutrition', 'active'),
  ('a0000000-0000-0000-0000-0000000034a2', 'd0000000-0000-0000-0000-0000000034a2', 'nutrition', 'active');
-- Payload di prova: due giornate, un pasto con alternativa, una voce con sostituto.
create function pg_temp.diet(_plan text, _over jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', _plan, 'title', 'Dieta34', 'kcal_target', 2200, 'days', jsonb_build_array(
    jsonb_build_object('id', '34000000-0000-0000-0000-0000000000d1', 'name', 'ON', 'kind', 'training', 'weekdays', '[]'::jsonb, 'kcal_target', 2500, 'meals', jsonb_build_array(
      jsonb_build_object('id', '34000000-0000-0000-0000-0000000000e1', 'name', 'Pranzo', 'meal_type', 'lunch', 'kcal', 285,
        'items', jsonb_build_array(jsonb_build_object('id', '34000000-0000-0000-0000-0000000000f1', 'name', 'Pasta', 'grams', 80, 'per_100', '{"kcal":356}'::jsonb,
          'swaps', jsonb_build_array(jsonb_build_object('id', '34000000-0000-0000-0000-0000000000f2', 'name', 'Riso', 'grams', 75, 'per_100', '{"kcal":360}'::jsonb)))),
        'alternatives', jsonb_build_array(jsonb_build_object('id', '34000000-0000-0000-0000-0000000000e2', 'name', 'Pranzo fuori', 'is_flexible', true, 'kcal', 700))))),
    jsonb_build_object('id', '34000000-0000-0000-0000-0000000000d2', 'name', 'OFF', 'kind', 'rest', 'weekdays', '[7]'::jsonb, 'meals', '[]'::jsonb))) || _over
$$;
select pg_temp.ok(pg_temp.try('d0000000-0000-0000-0000-0000000034a1', $q$select save_nutrition_plan('a0000000-0000-0000-0000-0000000034a1', pg_temp.diet(null))$q$) like 'OK:%'
              and pg_temp.chk($q$select (select count(*) = 2 from nutrition_days d join nutrition_plans p on p.id = d.plan_id where p.title = 'Dieta34')
                and (select day_id = '34000000-0000-0000-0000-0000000000d1' and alternative_to = '34000000-0000-0000-0000-0000000000e1' and is_flexible from nutrition_meals where id = '34000000-0000-0000-0000-0000000000e2')
                and (select alternative_to = '34000000-0000-0000-0000-0000000000f1' and meal_id = '34000000-0000-0000-0000-0000000000e1' from nutrition_meal_items where id = '34000000-0000-0000-0000-0000000000f2')$q$), 'piano strutturato: giornate, alternative e sostituti salvati');
select pg_temp.as_backend();
select id as dieta from nutrition_plans where title = 'Dieta34' \gset
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_days') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_meal_items') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_plans') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_days') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_meals') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_meal_items') = 0, 'bozza: non la vedono né l''atleta né il coach');
select pg_temp.ok(pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', $q$update nutrition_plans set status = 'active' where title = 'Dieta34'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_meal_items') = 2
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_days') = 2
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_meal_items') = 2
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a2', 'select 1 from nutrition_meal_items') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000034a2', 'select 1 from nutrition_days') = 0, 'piano attivo: lo leggono atleta e coach, non gli estranei');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000034a1', format($q$select save_nutrition_plan('a0000000-0000-0000-0000-0000000034a1', pg_temp.diet(%L))$q$, :'dieta'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000034a1', format($q$insert into nutrition_days (plan_id, athlete_id, name) values (%L, 'a0000000-0000-0000-0000-0000000034a1', 'x')$q$, :'dieta'))
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', $q$update nutrition_meal_items set grams = 1$q$) = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000034a1', $q$update nutrition_meal_items set grams = 1$q$) = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000034a1', 'delete from nutrition_days') = 0, 'coach e atleta non scrivono il piano');

select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000034a1', $q$insert into shopping_lists (athlete_id, from_day, to_day, checked) values ('a0000000-0000-0000-0000-0000000034a1', current_date, current_date + 6, '{pasta}')$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', 'select 1 from shopping_lists') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000034a1', 'select 1 from shopping_lists') = 0
              and pg_temp.denied('d0000000-0000-0000-0000-0000000034a1', $q$insert into shopping_lists (athlete_id, from_day, to_day) values ('a0000000-0000-0000-0000-0000000034a1', current_date + 7, current_date + 13)$q$), 'spesa: le spunte sono private dell''atleta');

-- Salvando di nuovo gli id restano, la voce spostata segue il pasto nuovo e ciò che manca sparisce.
select pg_temp.ok(pg_temp.try('d0000000-0000-0000-0000-0000000034a1', format($q$select save_nutrition_plan('a0000000-0000-0000-0000-0000000034a1', %L)$q$, jsonb_build_object('id', :'dieta', 'title', 'Dieta34', 'days', jsonb_build_array(
                jsonb_build_object('id', '34000000-0000-0000-0000-0000000000d1', 'name', 'ON', 'kind', 'training', 'meals', jsonb_build_array(
                  jsonb_build_object('id', '34000000-0000-0000-0000-0000000000e3', 'name', 'Cena', 'items', jsonb_build_array(
                    jsonb_build_object('id', '34000000-0000-0000-0000-0000000000f1', 'name', 'Pasta', 'grams', 90, 'per_100', '{}'::jsonb))))))))) like 'OK:%'
              and pg_temp.chk($q$select (select meal_id = '34000000-0000-0000-0000-0000000000e3' and grams = 90 from nutrition_meal_items where id = '34000000-0000-0000-0000-0000000000f1')
                and (select count(*) = 1 from nutrition_meal_items where athlete_id = 'a0000000-0000-0000-0000-0000000034a1')
                and (select count(*) = 1 from nutrition_days where athlete_id = 'a0000000-0000-0000-0000-0000000034a1')$q$), 'modifica del piano: voci spostate, quelle tolte eliminate');
select pg_temp.ok(pg_temp.denied('d0000000-0000-0000-0000-0000000034a2', $q$select save_nutrition_plan('a0000000-0000-0000-0000-0000000034a2', pg_temp.diet(null))$q$)
              and pg_temp.chk($q$select not exists (select 1 from nutrition_plans where athlete_id = 'a0000000-0000-0000-0000-0000000034a2')$q$), 'id di un altro piano rifiutati, nulla salvato a metà');
select pg_temp.ok(pg_temp.try('d0000000-0000-0000-0000-0000000034a1', format($q$select save_nutrition_plan('a0000000-0000-0000-0000-0000000034a1', '{"id":"%s","title":"x"}')$q$, :'dieta')) like 'ERR:%ricarica la pagina%'
              and pg_temp.try('d0000000-0000-0000-0000-0000000034a1', $q$select save_nutrition_plan('a0000000-0000-0000-0000-0000000034a1', '{"title":"x","days":[{"id":"34000000-0000-0000-0000-0000000000a1","name":"A","weekdays":[1]},{"id":"34000000-0000-0000-0000-0000000000a2","name":"B","weekdays":[1]}]}')$q$) like 'ERR:%una sola giornata%', 'salvataggio: versione vecchia del sito e giorni doppi rifiutati');

-- Catalogo, ricette e modelli
select pg_temp.ok((select count(*) from foods where created_by is null) >= 300 and (select bool_and(source_ref is not null) from foods where created_by is null), 'catalogo comune caricato');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000034a1', $q$select 1 from foods where name = 'Uovo intero, crudo'$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', $q$insert into foods (name, kcal, protein_g, carbs_g, fat_g) values ('Bresaola34', 151, 32, 0.4, 2)$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', $q$update foods set kcal = 150 where name = 'Bresaola34'$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a2', $q$select 1 from foods where name = 'Bresaola34'$q$) = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', $q$update foods set kcal = 0 where created_by is null$q$) = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', $q$delete from foods where created_by is null$q$) = 0
              and pg_temp.denied('d0000000-0000-0000-0000-0000000034a1', $q$insert into foods (created_by, name, kcal, protein_g, carbs_g, fat_g) values (null, 'x', 1, 1, 1, 1)$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000034a1', $q$insert into foods (name, kcal, protein_g, carbs_g, fat_g) values ('x', 1, 1, 1, 1)$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000034a1', $q$insert into foods (name, kcal, protein_g, carbs_g, fat_g) values ('x', 1, 1, 1, 1)$q$), 'alimenti: catalogo in sola lettura, i propri privati');
select pg_temp.ok(pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', $q$insert into recipes (title) values ('Ricetta34')$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', $q$insert into nutrition_templates (title) values ('Modello34')$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a2', 'select 1 from recipes') = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a2', 'delete from nutrition_templates') = 0
              and pg_temp.denied('c0000000-0000-0000-0000-0000000034a1', $q$insert into nutrition_templates (title) values ('x')$q$), 'ricette e modelli: privati del nutrizionista');

-- Abbonamento scaduto, consenso ritirato, copia dei dati
select pg_temp.as_backend();
update billing_accounts set trial_ends_at = now() - interval '1 day' where user_id = 'd0000000-0000-0000-0000-0000000034a1';
select pg_temp.ok(pg_temp.denied('d0000000-0000-0000-0000-0000000034a1', format($q$insert into nutrition_days (plan_id, athlete_id, name) values (%L, 'a0000000-0000-0000-0000-0000000034a1', 'x')$q$, :'dieta'))
              and pg_temp.denied('d0000000-0000-0000-0000-0000000034a1', $q$insert into recipes (title) values ('x')$q$)
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_days') = 1, 'abbonamento scaduto: sola lettura');
select pg_temp.ok(pg_temp.chk($q$select true$q$) and pg_temp.rows('a0000000-0000-0000-0000-0000000034a1',
  $q$select 1 from (select export_my_data() as d) x where jsonb_array_length(d -> 'nutrition_meal_items') = 1 and jsonb_array_length(d -> 'shopping_lists') = 1$q$) = 1, 'copia dei dati: comprende la nutrizione');
select pg_temp.ok(pg_temp.try('a0000000-0000-0000-0000-0000000034a1', 'select withdraw_health_consent()') like 'OK:%'
              and pg_temp.denied('a0000000-0000-0000-0000-0000000034a1', $q$insert into shopping_lists (athlete_id, from_day, to_day) values ('a0000000-0000-0000-0000-0000000034a1', current_date + 7, current_date + 13)$q$)
              and pg_temp.rows('d0000000-0000-0000-0000-0000000034a1', 'select 1 from nutrition_days') = 0, 'senza consenso: l''atleta non registra e i professionisti non leggono');

-- 35. Macrocicli, conteggio dei volumi e marchio del professionista
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000035a1', 'c35@x', now(), '{"role":"coach","full_name":"Carla"}'),
  ('c0000000-0000-0000-0000-0000000035a2', 'c35b@x', now(), '{"role":"coach"}'),
  ('d0000000-0000-0000-0000-0000000035a1', 'd35@x', now(), '{"role":"nutrizionista"}'),
  ('a0000000-0000-0000-0000-0000000035a1', 'a35@x', now(), '{"role":"atleta"}'),
  ('a0000000-0000-0000-0000-0000000035a2', 'a35b@x', now(), '{"role":"atleta"}');
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000035a1', health_consent_version());
insert into athlete_assignments (athlete_id, professional_id, assignment_type, status) values
  ('a0000000-0000-0000-0000-0000000035a1', 'c0000000-0000-0000-0000-0000000035a1', 'coaching', 'active'),
  ('a0000000-0000-0000-0000-0000000035a1', 'd0000000-0000-0000-0000-0000000035a1', 'nutrition', 'active');
create function pg_temp.cycle35(_athlete text, _weeks text default '[{"volume":100,"rpe":7},{"volume":50,"rpe":null}]', _phase text default 'accumulo') returns text language sql as $$
  select format('insert into macrocycles (athlete_id, title, start_date, mesocycles) values (%L, ''Massa35'', current_date, %L)', _athlete,
    format('[{"id":"35000000-0000-0000-0000-000000000001","title":"Accumulo","phase":"%s","plan_id":null,"note":null,"weeks":%s}]', _phase, _weeks)) $$;
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1')) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a2'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a2', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1'))
              and pg_temp.denied('d0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1')), 'macrocicli: li scrive solo il coach dell''atleta');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', 'select 1 from macrocycles') = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000035a1', 'select 1 from macrocycles') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000035a2', 'select 1 from macrocycles') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a2', 'select 1 from macrocycles') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', $q$update macrocycles set title = 'x'$q$) = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000035a1', 'delete from macrocycles') = 0, 'macrocicli: atleta e nutrizionista leggono soltanto, gli estranei nulla');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1', '[]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1', '[{"volume":500}]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1', '[{"rpe":8}]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1', '[{"volume":100,"rpe":11}]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', pg_temp.cycle35('a0000000-0000-0000-0000-0000000035a1', '[{"volume":100}]', 'x')), 'macrocicli: settimane e fasi non valide rifiutate');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000035a1', $q$insert into volume_settings (secondary, muscles, targets) values (0.3, '{"Tricipiti":0.2}', '{"Petto":[10,20]}')$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', 'select 1 from volume_settings') = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000035a1', 'select 1 from volume_settings') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a2', 'select 1 from volume_settings') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', 'update volume_settings set secondary = 1') = 0
              and pg_temp.denied('a0000000-0000-0000-0000-0000000035a1', 'insert into volume_settings (secondary) values (1)')
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a2', $q$insert into volume_settings (user_id) values ('d0000000-0000-0000-0000-0000000035a1')$q$), 'volumi: li decide il coach, li legge solo il suo atleta');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000035a1', $q$insert into professional_brands (name, color, logo_path) values ('Studio Carla', '#aa2200', 'c0000000-0000-0000-0000-0000000035a1/logo-1')$q$) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000035a1', $q$insert into professional_brands (name) values ('Dieta Dora')$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', 'select 1 from professional_brands') = 2
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a2', 'select 1 from professional_brands') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000035a2', 'select 1 from professional_brands') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', $q$update professional_brands set name = 'x'$q$) = 0
              and pg_temp.denied('a0000000-0000-0000-0000-0000000035a1', $q$insert into professional_brands (name) values ('x')$q$), 'marchio: lo cambia il professionista, lo vede chi è seguito da lui');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', $q$update professional_brands set logo_path = 'c0000000-0000-0000-0000-0000000035a2/logo-1'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', $q$update professional_brands set logo_path = 'https://altro.example/x.png'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', $q$update professional_brands set color = 'red;background:url(x)'$q$), 'marchio: logo solo dalla propria cartella, colore solo esadecimale');
select pg_temp.as_backend();
update athlete_assignments set status = 'paused' where professional_id = 'c0000000-0000-0000-0000-0000000035a1';
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000035a1', 'select 1 from macrocycles') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', 'select 1 from professional_brands') = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000035a1', $q$select 1 from (select export_my_data() as d) x where jsonb_array_length(d -> 'macrocycles') = 1$q$) = 1, 'collegamento in pausa: il coach non legge più, l''atleta conserva la copia');
select pg_temp.as_backend();
update athlete_assignments set status = 'active' where professional_id = 'c0000000-0000-0000-0000-0000000035a1';
update billing_accounts set trial_ends_at = now() - interval '1 day' where user_id = 'c0000000-0000-0000-0000-0000000035a1';
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000035a1', $q$update macrocycles set title = 'x'$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000035a1', 'select 1 from macrocycles') = 1, 'macrocicli: abbonamento scaduto, sola lettura');

-- -----------------------------------------------------------------------------
-- 36. Questionari: li prepara il professionista, li compila l'atleta
-- -----------------------------------------------------------------------------
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000036a1', 'c36@x', now(), '{"role":"coach","full_name":"Carla"}'),
  ('c0000000-0000-0000-0000-0000000036a2', 'c36b@x', now(), '{"role":"coach"}'),
  ('d0000000-0000-0000-0000-0000000036a1', 'd36@x', now(), '{"role":"nutrizionista"}'),
  ('a0000000-0000-0000-0000-0000000036a1', 'a36@x', now(), '{"role":"atleta"}'),
  ('a0000000-0000-0000-0000-0000000036a2', 'a36b@x', now(), '{"role":"atleta"}');
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000036a1', health_consent_version());
insert into athlete_assignments (professional_id, athlete_id, assignment_type, status) values
  ('c0000000-0000-0000-0000-0000000036a1', 'a0000000-0000-0000-0000-0000000036a1', 'coaching', 'active'), ('d0000000-0000-0000-0000-0000000036a1', 'a0000000-0000-0000-0000-0000000036a1', 'nutrition', 'active');
create function pg_temp.q36() returns text language sql as $$ select '[
  {"id":"s","kind":"section","label":"Salute"},
  {"id":"inf","kind":"yesno","label":"Infortuni?","required":true,"detail":"Quali?"},
  {"id":"ore","kind":"number","label":"Ore di sonno"},
  {"id":"obi","kind":"choice","label":"Obiettivo","options":["Forza","Massa"]},
  {"id":"gio","kind":"multi","label":"Giorni","options":["Lun","Mar"]},
  {"id":"str","kind":"scale","label":"Stress"},
  {"id":"nas","kind":"date","label":"Ultima visita"}]' $$;
create function pg_temp.send36(_type text, _athlete text, _q text default pg_temp.q36(), _title text default 'Ingresso') returns text language sql as $$
  select format('insert into questionnaires (athlete_id, type, title, questions) values (%L, %L, %L, %L)', _athlete, _type, _title, _q) $$;
create function pg_temp.fill36(_id text, _a text) returns text language sql as $$ select format('select submit_questionnaire(%L, %L)', _id, _a) $$;

select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', format('insert into questionnaire_templates (type, title, questions) values (''coaching'', ''Mio'', %L)', pg_temp.q36())) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', format('insert into questionnaire_templates (type, title, questions) values (''nutrition'', ''Mio'', %L)', pg_temp.q36()))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', format('insert into questionnaire_templates (type, title, questions) values (''coaching'', ''Mio'', %L)', pg_temp.q36()))
              and pg_temp.rows('c0000000-0000-0000-0000-0000000036a2', 'select 1 from questionnaire_templates') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000036a1', 'select 1 from questionnaire_templates') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', $q$update questionnaire_templates set title = 'Mio 2'$q$) = 1, 'questionari: modelli privati, ognuno nel proprio ruolo');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1', '[]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1', '[{"id":"s","kind":"section","label":"Solo titolo"}]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1', '[{"id":"x","kind":"text","label":"A"},{"id":"x","kind":"text","label":"B"}]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1', '[{"id":"x","kind":"choice","label":"A","options":["uno"]}]'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1', '[{"id":"x","kind":"file","label":"A"}]')), 'questionari: domande malfatte rifiutate');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1')) = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000036a1', pg_temp.send36('nutrition', 'a0000000-0000-0000-0000-0000000036a1')) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('nutrition', 'a0000000-0000-0000-0000-0000000036a1'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a2'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a2', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1'))
              and pg_temp.rows('a0000000-0000-0000-0000-0000000036a1', $q$select 1 from notifications where kind = 'questionnaire.sent'$q$) = 2, 'questionari: si mandano solo ai propri atleti, uno alla volta, e l''atleta è avvisato');
select pg_temp.as_backend();
select id as q36c from questionnaires where professional_id = 'c0000000-0000-0000-0000-0000000036a1' \gset
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":"si"}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":false},"obi":"Altro"}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":false},"gio":["Dom"]}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":false},"str":11}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":false},"ore":"otto"}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":false},"nas":"2026-13-40"}')), 'questionari: risposte mancanti o sbagliate rifiutate');
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":false}}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a2', pg_temp.fill36(:'q36c', '{"inf":{"yes":false}}'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', $q$update questionnaires set answers = '{"x":1}'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', $q$update questionnaires set answers = '{"x":1}'$q$), 'questionari: risponde solo l''atleta, e solo dalla funzione');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":true,"detail":" Ginocchio "},"ore":7.5,"obi":"Massa","gio":["Mar"],"str":4,"nas":"2026-10-02","altro":"x"}')) = 1
              and pg_temp.chk($q$select answers = '{"inf":{"yes":true,"detail":"Ginocchio"},"ore":7.5,"obi":"Massa","gio":["Mar"],"str":4,"nas":"2026-10-02"}' and submitted_at is not null from questionnaires where professional_id = 'c0000000-0000-0000-0000-0000000036a1'$q$)
              and pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', $q$select 1 from notifications where kind = 'questionnaire.submitted'$q$) = 1, 'questionari: risposte salvate, chiavi estranee scartate, professionista avvisato');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', 'select 1 from questionnaires') = 1
              and pg_temp.rows('d0000000-0000-0000-0000-0000000036a1', 'select 1 from questionnaires') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000036a2', 'select 1 from questionnaires') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000036a2', 'select 1 from questionnaires') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000036a1', 'select 1 from questionnaires') = 2, 'questionari: coach e nutrizionista leggono ognuno solo i propri');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', 'delete from questionnaires') = 0
              and pg_temp.rows('d0000000-0000-0000-0000-0000000036a1', 'delete from questionnaires') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1')) = 1, 'questionari: si ritira solo ciò che non è compilato; dopo le risposte si può rimandare');
select pg_temp.as_backend();
update health_consents set withdrawn_at = now() where user_id = 'a0000000-0000-0000-0000-0000000036a1';
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', 'select 1 from questionnaires') = 0
              and pg_temp.denied('a0000000-0000-0000-0000-0000000036a1', pg_temp.fill36(:'q36c', '{"inf":{"yes":false}}')), 'questionari: senza consenso il coach non legge e non si risponde');
select pg_temp.as_backend();
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000036a1', public.health_consent_version());
update billing_accounts set trial_ends_at = now() - interval '1 day' where user_id = 'c0000000-0000-0000-0000-0000000036a1';
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000036a1', pg_temp.send36('coaching', 'a0000000-0000-0000-0000-0000000036a1', pg_temp.q36(), 'Altro'))
              and pg_temp.rows('c0000000-0000-0000-0000-0000000036a1', 'select 1 from questionnaires') = 2
              and pg_temp.rows('a0000000-0000-0000-0000-0000000036a1', $q$select 1 from (select export_my_data() as d) x where jsonb_array_length(d -> 'questionnaires') = 2$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000036a1', 'delete from questionnaires where submitted_at is not null') = 1, 'questionari: abbonamento scaduto, sola lettura; l''atleta esporta ed elimina i suoi');

-- -----------------------------------------------------------------------------
-- 37. Pagamenti dell'atleta: pacchetti, acquisti e blocco deciso dal professionista
-- -----------------------------------------------------------------------------
select pg_temp.as_backend();
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-0000000037a1', 'c37@x', now(), '{"role":"coach","full_name":"Carla"}'),
  ('c0000000-0000-0000-0000-0000000037a2', 'c37b@x', now(), '{"role":"coach"}'),
  ('a0000000-0000-0000-0000-0000000037a1', 'a37@x', now(), '{"role":"atleta","full_name":"Anna"}'),
  ('a0000000-0000-0000-0000-0000000037a2', 'a37b@x', now(), '{"role":"atleta"}');
insert into health_consents (user_id, version) values ('a0000000-0000-0000-0000-0000000037a1', health_consent_version());
insert into athlete_assignments (professional_id, athlete_id, assignment_type, status) values
  ('c0000000-0000-0000-0000-0000000037a1', 'a0000000-0000-0000-0000-0000000037a1', 'coaching', 'active');
insert into workout_plans (id, athlete_id, title, status, created_by) values
  ('b0000000-0000-0000-0000-0000000037a1', 'a0000000-0000-0000-0000-0000000037a1', 'Di Carla', 'active', 'c0000000-0000-0000-0000-0000000037a1'),
  ('b0000000-0000-0000-0000-0000000037a2', 'a0000000-0000-0000-0000-0000000037a1', 'Di un altro', 'archived', 'c0000000-0000-0000-0000-0000000037a2');
insert into workout_blocks (athlete_id, plan_id, title) values
  ('a0000000-0000-0000-0000-0000000037a1', 'b0000000-0000-0000-0000-0000000037a1', 'A');
create function pg_temp.pack37(_type text, _cents int default 9000, _unit text default 'month', _n int default 3) returns text language sql as $$
  select format('insert into athlete_packages (type, title, amount_cents, period_unit, period_count, renews) values (%L, ''Tre mesi'', %s, %L, %s, false)', _type, _cents, _unit, _n) $$;

select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('coaching')) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('coaching', 5000, 'week', 10)) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('nutrition'))
              and pg_temp.denied('a0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('coaching'))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('coaching', 50))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('coaching', 9000, 'month', 13))
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('coaching', 9000, 'week', 0)), 'pagamenti: pacchetti nel proprio ruolo, prezzo e durata nei limiti');
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from athlete_packages') = 0, 'pagamenti: senza conto collegato l''atleta non vede pacchetti');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', $q$insert into payment_accounts (on_unpaid) values ('notify')$q$) = 1
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', 'update payment_accounts set charges_enabled = true')
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a2', $q$insert into payment_accounts (stripe_account_id) values ('acct_x')$q$)
              and pg_temp.denied('a0000000-0000-0000-0000-0000000037a1', $q$insert into payment_accounts (on_unpaid) values ('block')$q$), 'pagamenti: il conto lo scrive solo il server');
select pg_temp.as_backend();
update payment_accounts set stripe_account_id = 'acct_37', charges_enabled = true where user_id = 'c0000000-0000-0000-0000-0000000037a1';
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from athlete_packages') = 2
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a2', 'select 1 from athlete_packages') = 0
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a2', 'select 1 from athlete_packages') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from payment_accounts') = 0, 'pagamenti: i pacchetti li vede solo chi è seguito');

select pg_temp.as_backend();
insert into athlete_purchases (id, athlete_id, professional_id, type, title, amount_cents, period_unit, period_count, renews, stripe_account_id)
values ('e0000000-0000-0000-0000-0000000037a1', 'a0000000-0000-0000-0000-0000000037a1', 'c0000000-0000-0000-0000-0000000037a1', 'coaching', 'Mensile', 9000, 'month', 1, true, 'acct_37');
select pg_temp.ok(pg_temp.denied('a0000000-0000-0000-0000-0000000037a1', $q$update athlete_purchases set status = 'active'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', 'delete from athlete_purchases')
              and pg_temp.denied('a0000000-0000-0000-0000-0000000037a1', $q$insert into athlete_purchases (athlete_id, type, title, amount_cents, period_unit, period_count, renews, stripe_account_id) values ('a0000000-0000-0000-0000-0000000037a1', 'coaching', 'x', 1, 'month', 1, false, 'x')$q$)
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from athlete_purchases') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', 'select 1 from athlete_purchases') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a2', 'select 1 from athlete_purchases') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a2', 'select 1 from athlete_purchases') = 0, 'pagamenti: gli acquisti li leggono le due parti e non li scrive nessuno');
select pg_temp.as_backend();
update athlete_purchases set status = 'active', paid_at = now(), paid_until = now() + interval '1 month' where id = 'e0000000-0000-0000-0000-0000000037a1';
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', $q$select 1 from notifications where kind = 'payment.received'$q$) = 1
              and pg_temp.denied('a0000000-0000-0000-0000-0000000037a1', $q$update athlete_assignments set status = 'ended'$q$)
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', $q$update athlete_assignments set status = 'ended'$q$)
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', $q$update athlete_assignments set status = 'paused'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', $q$update athlete_assignments set status = 'active'$q$) = 1, 'pagamenti: con un rinnovo attivo il rapporto si sospende ma non si chiude');
select pg_temp.as_backend();
do $$
declare _msg text := '';
begin
  begin
    delete from auth.users where id = 'a0000000-0000-0000-0000-0000000037a1';
  exception when raise_exception then _msg := sqlerrm;
  end;
  perform pg_temp.ok(_msg like '%disdici prima i rinnovi%', 'pagamenti: con un rinnovo attivo l''account non si elimina');
end $$;

select pg_temp.as_backend();
update athlete_purchases set status = 'past_due', paid_until = now() - interval '10 days' where id = 'e0000000-0000-0000-0000-0000000037a1';
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', $q$select 1 from notifications where kind = 'payment.due'$q$) = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', $q$select 1 from notifications where kind = 'payment.failed'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_plans') = 2, 'pagamenti: di base chi non paga non è bloccato, e le due parti sono avvisate');
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', $q$update payment_accounts set on_unpaid = 'block'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_plans') = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_blocks') = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from my_blocks()') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_plans') = 2
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', 'select 1 from my_athlete_payments() where blocked and linked') = 1, 'pagamenti: col blocco spariscono solo le schede di quel coach, che continua a vederle');
select pg_temp.as_backend();
update athlete_purchases set paid_until = now() - interval '2 days' where id = 'e0000000-0000-0000-0000-0000000037a1';
select pg_temp.ok(pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_plans') = 2, 'pagamenti: il blocco aspetta tre giorni');
select pg_temp.as_backend();
update athlete_purchases set paid_until = now() - interval '10 days' where id = 'e0000000-0000-0000-0000-0000000037a1';
create function pg_temp.access37(_who text, _a text) returns text language sql as $$ select format('insert into athlete_access (athlete_id, type, access) values (%L, ''coaching'', %L)', _who, _a) $$;
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', pg_temp.access37('a0000000-0000-0000-0000-0000000037a1', 'open')) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_plans') = 2
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', $q$update athlete_access set access = 'open'$q$) = 0
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'delete from athlete_access') = 0
              and pg_temp.denied('c0000000-0000-0000-0000-0000000037a2', pg_temp.access37('a0000000-0000-0000-0000-0000000037a1', 'blocked')), 'pagamenti: il coach può lasciare aperto un atleta, solo se è suo');
select pg_temp.as_backend();
update athlete_purchases set status = 'active', paid_until = now() + interval '20 days', cancel_at_period_end = true where id = 'e0000000-0000-0000-0000-0000000037a1';
select pg_temp.ok(pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', $q$update athlete_access set access = 'blocked'$q$) = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_plans') = 1
              and pg_temp.rows('c0000000-0000-0000-0000-0000000037a1', 'delete from athlete_access') = 1
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', 'select 1 from workout_plans') = 2
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', $q$update athlete_assignments set status = 'ended'$q$) = 1, 'pagamenti: blocco e sblocco a mano; disdetto il rinnovo il rapporto si chiude');
select pg_temp.as_backend();
update billing_accounts set trial_ends_at = now() - interval '1 day' where user_id = 'c0000000-0000-0000-0000-0000000037a1';
select pg_temp.ok(pg_temp.denied('c0000000-0000-0000-0000-0000000037a1', pg_temp.pack37('coaching'))
              and pg_temp.rows('a0000000-0000-0000-0000-0000000037a1', $q$select 1 from (select export_my_data() as d) x where jsonb_array_length(d -> 'athlete_purchases') = 1$q$) = 1, 'pagamenti: abbonamento scaduto, niente nuovi pacchetti; l''atleta esporta i suoi acquisti');

\echo ''
\echo '== TUTTI I TEST SUPERATI =='
rollback;
