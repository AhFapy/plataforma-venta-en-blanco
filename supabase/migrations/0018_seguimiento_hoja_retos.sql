-- Hoja de seguimiento (vista tipo Excel), ronda semanal de contacto, retos por fase y zonas.
-- Fase 1: formación y roleplays hasta el primer proyecto · Fase 2: primer proyecto (0 → 1.000 €) · Fase 3: escalar (1.000 → 3.000 €).
alter table public.followups
  add column if not exists phase smallint not null default 1 check (phase between 1 and 3),
  add column if not exists track text check (track in ('setter','closer')),
  add column if not exists needs text,
  add column if not exists city text;

-- Una fila por alumno y semana (lunes): contacto de la ronda semanal y números de los retos.
create table if not exists public.csm_weekly (
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  contacted boolean not null default false,
  contacted_at timestamptz,
  reply text,
  roleplays int not null default 0 check (roleplays >= 0),
  booked_calls int not null default 0 check (booked_calls >= 0),
  calls_taken int not null default 0 check (calls_taken >= 0),
  revenue numeric(12,2) not null default 0 check (revenue >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  primary key (user_id, week_start)
);
create index if not exists csm_weekly_week on public.csm_weekly (week_start);
alter table public.csm_weekly enable row level security;
create policy "semanal: CSM" on public.csm_weekly for all to authenticated using (is_csm()) with check (is_csm());

create or replace function public.trg_csm_weekly_stamp() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if new.contacted and (tg_op = 'INSERT' or not old.contacted) then new.contacted_at := now(); end if;
  if not new.contacted then new.contacted_at := null; end if;
  return new;
end $$;
create or replace trigger csm_weekly_stamp before insert or update on public.csm_weekly
  for each row execute function public.trg_csm_weekly_stamp();
