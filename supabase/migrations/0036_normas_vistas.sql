-- Normas: además de quién las acepta, cuándo le salieron por primera vez.
alter table public.rules_acceptances add column seen_at timestamptz;
update public.rules_acceptances set seen_at = accepted_at;
alter table public.rules_acceptances alter column seen_at set default now(), alter column seen_at set not null,
  alter column accepted_at drop default, alter column accepted_at drop not null;

create function public.rules_seen() returns void
language sql security definer set search_path to 'public' as $$
  insert into rules_acceptances (user_id) select id from profiles where id = auth.uid() and active on conflict do nothing;
$$;
revoke all on function public.rules_seen() from public, anon;
grant execute on function public.rules_seen() to authenticated;

create or replace function public.accept_rules() returns void
language sql security definer set search_path to 'public' as $$
  insert into rules_acceptances (user_id, accepted_at) select id, now() from profiles where id = auth.uid() and active
  on conflict (user_id) do update set accepted_at = coalesce(rules_acceptances.accepted_at, excluded.accepted_at);
$$;
