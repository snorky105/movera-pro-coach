-- Add new roles to the app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'atleta';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'nutrizionista';

-- Update handle_new_user to read role from user metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  _role public.app_role;
  _meta_role text;
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '')
  );

  _meta_role := new.raw_user_meta_data ->> 'role';

  if _meta_role in ('coach', 'atleta', 'nutrizionista') then
    _role := _meta_role::public.app_role;
  else
    _role := 'coach'::public.app_role;
  end if;

  insert into public.user_roles (user_id, role)
  values (new.id, _role);

  return new;
end;
$function$;

-- Ensure the trigger exists on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();