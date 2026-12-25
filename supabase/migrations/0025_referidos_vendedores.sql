-- Ona admite al ALUMNO como vendedor (una vez), no a cada amigo. Solo los admitidos ven los enlaces de pago y venden al 20 %.
create table public.referral_sellers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'pendiente' check (status in ('pendiente','aceptado','rechazado')),
  note text,
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles(id) on delete set null,
  reminded_at timestamptz
);
alter table public.referral_sellers enable row level security;
revoke all on public.referral_sellers from anon;
revoke insert, update, delete, truncate on public.referral_sellers from authenticated;
create policy sellers_read on public.referral_sellers for select to authenticated using ((user_id = auth.uid() and is_member()) or is_csm());

drop policy rpl_student_read on public.referral_pay_links;
create policy rpl_student_read on public.referral_pay_links for select to authenticated using (
  active and is_member() and exists (select 1 from public.referral_sellers s where s.user_id = auth.uid() and s.status = 'aceptado'));

drop function public.referral_decide(uuid, boolean, text);
alter table public.referrals drop column approval, drop column decided_at, drop column decided_by, drop column decision_note;

create function public.request_seller() returns text
language plpgsql security definer set search_path to 'public' as $$
declare who text; n int;
begin
  if not is_member() then return 'no autorizado'; end if;
  insert into referral_sellers (user_id) values (auth.uid()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return null; end if;
  select full_name into who from profiles where id = auth.uid();
  perform referral_tell_csm(coalesce(who,'Un alumno') || ' quiere vender Venta en Blanco al 20 %', 'Si le admites, podrá ver los enlaces de pago y cerrar él las ventas.');
  return null;
end $$;

-- Admitir, rechazar o quitar el acceso más adelante
create function public.decide_seller(p_user uuid, p_ok boolean, p_note text default null) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v text := case when p_ok then 'aceptado' else 'rechazado' end; n int; clean text := nullif(left(trim(coalesce(p_note,'')), 500), '');
begin
  if not is_csm() then return 'no autorizado'; end if;
  if p_ok is null then return 'Opción no válida'; end if;
  update referral_sellers set status = v, note = clean, decided_at = now(), decided_by = auth.uid() where user_id = p_user and status <> v;
  get diagnostics n = row_count;
  if n = 0 then return 'Ya estaba así'; end if;
  insert into notifications (kind, title, body, link, user_id) values ('aviso',
    case when p_ok then 'Ya puedes cerrar tú y llevarte el 20 %' else 'De momento no puedes cerrar tú las ventas' end,
    case when p_ok then 'Tienes los enlaces de pago en Referidos.' else coalesce(clean, 'Sigues teniendo tu enlace para llevarte el 10 %.') end, '/referidos', p_user);
  return null;
end $$;

create or replace function public.register_referral(p_name text, p_phone text, p_mode text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare who text;
begin
  if not is_member() then return 'no autorizado'; end if;
  if p_mode is null or p_mode not in ('agenda','cierre') then return 'Elige una opción'; end if;
  if p_mode = 'cierre' and not exists (select 1 from referral_sellers where user_id = auth.uid() and status = 'aceptado') then return 'Ona tiene que admitirte antes'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 80 then return 'Escribe su nombre'; end if;
  if char_length(regexp_replace(coalesce(p_phone,''), '\D', '', 'g')) not between 9 and 15 or char_length(trim(p_phone)) > 30 then return 'Revisa el teléfono'; end if;
  if (select count(*) from referrals where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then return 'Has llegado al máximo de hoy. Sigue mañana.'; end if;
  insert into referrals (user_id, name, phone, mode) values (auth.uid(), trim(p_name), trim(p_phone), p_mode);
  if p_mode = 'cierre' then
    select full_name into who from profiles where id = auth.uid();
    perform referral_notify_admins(coalesce(who,'Un alumno') || ' va a cerrar a ' || trim(p_name), 'Lo cierra él (20 %). Si en 7 días no hay novedades, os avisamos.');
  end if;
  return null;
exception when unique_violation then
  return 'Ese teléfono ya está apuntado. Si crees que es un error, escríbenos.';
end $$;

create or replace function public.referral_ready(p_id uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare r referrals; who text;
begin
  if not is_member() then return 'no autorizado'; end if;
  update referrals set ready_at = now(), updated_at = now()
    where id = p_id and user_id = auth.uid() and mode = 'cierre' and ready_at is null and status in ('registrado','agendado') returning * into r;
  if r.id is null then return 'No se ha podido avisar'; end if;
  select full_name into who from profiles where id = auth.uid();
  perform referral_notify_admins(coalesce(who,'Un alumno') || ' dice que ' || r.name || ' ya ha pagado', 'Comprueba el pago en Whop y márcalo como venta.');
  return null;
end $$;

create or replace function public.referral_followups() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0;
begin
  for r in with u as (update referral_sellers set reminded_at = now()
    where status = 'pendiente' and requested_at < now() - interval '1 day' and reminded_at is null returning user_id)
    select coalesce(p.full_name,'Un alumno') who from u join profiles p on p.id = u.user_id loop
    perform referral_tell_csm(r.who || ' sigue esperando que le admitas', 'Pidió vender al 20 % hace más de un día.');
    perform referral_notify_admins(r.who || ' espera que Ona le admita', 'Pidió vender al 20 % hace más de un día. También podéis admitirle en Seguimiento › Referidos.');
    n := n + 1;
  end loop;
  for r in update referrals set nudged_at = now()
    where mode = 'cierre' and status in ('registrado','agendado') and ready_at is null
      and touched_at < now() - interval '3 days' and (nudged_at is null or nudged_at < touched_at) returning id, user_id, name loop
    insert into notifications (kind, title, body, link, user_id)
      values ('recordatorio', '¿Cómo va lo de ' || r.name || '?', 'Dinos si ya ha pagado, si sigues con ello o si prefieres que le llame el equipo.', '/referidos', r.user_id);
    n := n + 1;
  end loop;
  for r in with u as (update referrals set escalated_at = now()
    where mode = 'cierre' and status in ('registrado','agendado') and ready_at is null
      and touched_at < now() - interval '7 days' and (escalated_at is null or escalated_at < touched_at) returning user_id, name)
    select u.name, p.full_name from u join profiles p on p.id = u.user_id loop
    perform referral_tell_csm(r.name || ' lleva 7 días sin novedades', 'Lo iba a cerrar ' || coalesce(r.full_name,'un alumno') || '. Habla con él antes de que se enfríe.');
    perform referral_notify_admins(r.name || ' lleva 7 días sin novedades', 'Lo iba a cerrar ' || coalesce(r.full_name,'un alumno') || '.');
    n := n + 1;
  end loop;
  for r in update referrals set escalated_at = now()
    where status in ('registrado','agendado') and ready_at < now() - interval '1 day' and (escalated_at is null or escalated_at < ready_at) returning name loop
    perform referral_notify_admins(r.name || ' sigue sin marcarse como venta', 'El alumno dijo que había pagado hace más de un día. Compruébalo en Whop.');
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.request_seller(), public.decide_seller(uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.request_seller(), public.decide_seller(uuid,boolean,text) to authenticated;
