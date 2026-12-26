-- Las llamadas de Javi que no son onboardings van a Reportes, en el panel. Aquí solo esperan:
-- el panel las recoge cada 10 minutos y se borran.
create table public.fathom_bandeja (
  id uuid primary key default gen_random_uuid(),
  payload jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.fathom_bandeja enable row level security;
revoke all on public.fathom_bandeja from anon, authenticated;
