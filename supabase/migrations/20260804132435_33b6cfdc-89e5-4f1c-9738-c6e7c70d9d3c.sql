insert into public.user_roles (user_id, role)
select u.id, 'admin'::public.app_role from auth.users u
where u.email in ('lorenzoyzf@gmail.com','lrzricci@gmail.com')
on conflict (user_id, role) do nothing;

create policy "Admins can view all athletes" on public.athletes
for select to authenticated using (public.has_role(auth.uid(),'admin'));

create policy "Admins can view all athlete logs" on public.athlete_daily_logs
for select to authenticated using (public.has_role(auth.uid(),'admin'));

create policy "Admins can view all custom exercises" on public.custom_exercises
for select to authenticated using (public.has_role(auth.uid(),'admin'));

create policy "Admins can view all profiles" on public.profiles
for select to authenticated using (public.has_role(auth.uid(),'admin'));

create policy "Admins can view all roles" on public.user_roles
for select to authenticated using (public.has_role(auth.uid(),'admin'));

create policy "Admins can insert roles" on public.user_roles
for insert to authenticated with check (public.has_role(auth.uid(),'admin'));

create policy "Admins can update roles" on public.user_roles
for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create policy "Admins can delete roles" on public.user_roles
for delete to authenticated using (public.has_role(auth.uid(),'admin'));

grant insert, update, delete on public.user_roles to authenticated;