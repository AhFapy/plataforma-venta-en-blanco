-- Normas: constancia de quién las ha aceptado y cuándo. Se escribe solo por función, para que la fecha no se pueda tocar.
create table public.rules_acceptances (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  accepted_at timestamptz not null default now()
);
alter table public.rules_acceptances enable row level security;
revoke all on public.rules_acceptances from anon, authenticated;
grant select on public.rules_acceptances to authenticated;
create policy rules_acceptances_read on public.rules_acceptances for select to authenticated using (user_id = auth.uid() or is_csm() or is_staff());

create function public.accept_rules() returns void
language sql security definer set search_path to 'public' as $$
  insert into rules_acceptances (user_id) select id from profiles where id = auth.uid() and active on conflict do nothing;
$$;
revoke all on function public.accept_rules() from public, anon;
grant execute on function public.accept_rules() to authenticated;
