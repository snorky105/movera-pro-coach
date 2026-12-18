-- Annulla 20261218170000_admin_delete_account.sql. Gli account già eliminati non tornano.
drop function if exists public.admin_delete_account(uuid);
drop function if exists public.admin_account_summary(uuid);
drop function if exists public.assert_can_delete_account(uuid);
