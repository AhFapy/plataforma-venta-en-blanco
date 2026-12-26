-- Los onboardings y su feedback los ven solo Ona, Javi y Ahmed: la lista manda, no el rol.
create table public.onboarding_readers (profile_id uuid primary key references public.profiles(id) on delete cascade);
alter table public.onboarding_readers enable row level security;
revoke all on public.onboarding_readers from anon, authenticated;
insert into public.onboarding_readers values
  ('0d3faa89-aa17-4afe-9830-ba91d02c0fa2'), ('d8af34f7-6e33-498b-9694-8bdc1ef23af9'), ('742ae12b-0a94-4473-a000-451de47d56a4');

create function public.can_read_onboardings() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select is_csm() and exists (select 1 from onboarding_readers where profile_id = auth.uid());
$$;
revoke all on function public.can_read_onboardings() from public, anon;
grant execute on function public.can_read_onboardings() to authenticated;

alter policy onboardings_csm_read on public.onboardings using (can_read_onboardings());
alter policy onb_feedback_read on public.onboarding_feedback using ((user_id = auth.uid() and is_member()) or can_read_onboardings());
