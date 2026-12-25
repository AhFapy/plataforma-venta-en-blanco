-- "Lo cierro yo" pasa por Ona: le llega un mensaje, lo acepta y al alumno se le abren los enlaces de pago.
alter table public.referrals
  add column approval text not null default 'pendiente' check (approval in ('pendiente','aceptado','rechazado')),
  add column decided_at timestamptz,
  add column decided_by uuid references public.profiles(id) on delete set null,
  add column decision_note text;

create policy referrals_csm_read on public.referrals for select to authenticated using (is_csm());

create table public.referral_pay_links (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  url text not null unique,
  position integer not null default 0,
  active boolean not null default false
);
alter table public.referral_pay_links enable row level security;
revoke all on public.referral_pay_links from anon;
create policy rpl_admin on public.referral_pay_links for all to authenticated using (is_admin()) with check (is_admin());
create policy rpl_csm_read on public.referral_pay_links for select to authenticated using (is_csm());
-- El alumno solo los ve mientras tenga un referido aceptado y sin cerrar
create policy rpl_student_read on public.referral_pay_links for select to authenticated using (
  active and is_member() and exists (select 1 from public.referrals r where r.user_id = auth.uid() and r.mode = 'cierre' and r.approval = 'aceptado' and r.status in ('registrado','agendado')));

insert into public.referral_pay_links (label, url, position, active) values
  ('Pago completo · 2.500 €', 'https://whop.com/checkout/plan_eYbQW40yna06Y', 1, true),
  ('2 pagos de 1.250 €', 'https://whop.com/checkout/plan_LD9Qu0rdLFk9c', 2, true),
  ('3 pagos de 834 €', 'https://whop.com/checkout/plan_mxaTGVcoP6STS', 3, true),
  ('4 pagos de 625 €', 'https://whop.com/checkout/plan_1z0VNvvYzRJJf', 4, false),
  ('5 pagos de 500 €', 'https://whop.com/checkout/plan_I33eFyZLyr6jQ', 5, false),
  ('6 pagos de 417 €', 'https://whop.com/checkout/plan_gRigrG8Yy5Qrk', 6, false),
  ('12 pagos de 209 €', 'https://whop.com/checkout/plan_N143HQOSmcIsO', 12, false);

-- Mensaje privado de Rosa a la CSM (y aviso en su campana)
create function public.referral_tell_csm(p_title text, p_body text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare rosa uuid; c record; conv uuid;
begin
  select value::uuid into rosa from app_settings where key = 'rosa_profile_id' and value <> '';
  for c in select id from profiles where role = 'csm' and active loop
    insert into notifications (kind, title, body, link, user_id) values ('aviso', p_title, p_body, '/seguimiento/referidos', c.id);
    if rosa is not null and rosa <> c.id then
      insert into conversations (user_a, user_b) values (least(rosa, c.id), greatest(rosa, c.id))
        on conflict (user_a, user_b) do update set last_message_at = now() returning id into conv;
      insert into messages (conversation_id, sender_id, body)
        values (conv, rosa, p_title || E'\n' || p_body || E'\n\n' || 'https://alumnos.trudsales.com/seguimiento/referidos');
    end if;
  end loop;
end $$;

create or replace function public.register_referral(p_name text, p_phone text, p_mode text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare who text;
begin
  if not is_member() then return 'no autorizado'; end if;
  if p_mode is null or p_mode not in ('agenda','cierre') then return 'Elige una opción'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 80 then return 'Escribe su nombre'; end if;
  if char_length(regexp_replace(coalesce(p_phone,''), '\D', '', 'g')) not between 9 and 15 or char_length(trim(p_phone)) > 30 then return 'Revisa el teléfono'; end if;
  if (select count(*) from referrals where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then return 'Has llegado al máximo de hoy. Sigue mañana.'; end if;
  insert into referrals (user_id, name, phone, mode) values (auth.uid(), trim(p_name), trim(p_phone), p_mode);
  if p_mode = 'cierre' then
    select full_name into who from profiles where id = auth.uid();
    perform referral_tell_csm(coalesce(who,'Un alumno') || ' quiere cerrar a ' || trim(p_name), 'Acéptalo para que pueda ver los enlaces de pago.');
  end if;
  return null;
exception when unique_violation then
  return 'Ese teléfono ya está apuntado. Si crees que es un error, escríbenos.';
end $$;

create function public.referral_decide(p_id uuid, p_ok boolean, p_note text default null) returns text
language plpgsql security definer set search_path to 'public' as $$
declare r referrals;
begin
  if not is_csm() then return 'no autorizado'; end if;
  if p_ok is null then return 'Opción no válida'; end if;
  update referrals set approval = case when p_ok then 'aceptado' else 'rechazado' end, decided_at = now(), decided_by = auth.uid(),
      decision_note = nullif(left(trim(coalesce(p_note,'')), 500), ''), touched_at = now(), updated_at = now()
    where id = p_id and mode = 'cierre' and approval = 'pendiente' returning * into r;
  if r.id is null then return 'Ya estaba decidido'; end if;
  insert into notifications (kind, title, body, link, user_id) values ('aviso',
    case when p_ok then 'Ya puedes cerrar a ' || r.name else 'No hemos aceptado a ' || r.name end,
    case when p_ok then 'Tienes los enlaces de pago en Referidos.' else coalesce(r.decision_note, 'Escríbele a Ona si quieres saber por qué.') end, '/referidos', r.user_id);
  return null;
end $$;

-- "Ya ha pagado": solo si está aceptado
create or replace function public.referral_ready(p_id uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare r referrals; who text;
begin
  if not is_member() then return 'no autorizado'; end if;
  update referrals set ready_at = now(), updated_at = now()
    where id = p_id and user_id = auth.uid() and mode = 'cierre' and approval = 'aceptado' and ready_at is null and status in ('registrado','agendado') returning * into r;
  if r.id is null then return 'No se ha podido avisar'; end if;
  select full_name into who from profiles where id = auth.uid();
  perform referral_notify_admins(coalesce(who,'Un alumno') || ' dice que ' || r.name || ' ya ha pagado', 'Comprueba el pago en Whop y márcalo como venta.');
  return null;
end $$;

create or replace function public.referral_followups() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0;
begin
  -- Ona no ha respondido en un día: se lo recordamos y avisamos a los admins
  for r in with u as (update referrals set escalated_at = now()
    where mode = 'cierre' and approval = 'pendiente' and status in ('registrado','agendado')
      and touched_at < now() - interval '1 day' and escalated_at is null returning user_id, name)
    select u.name, p.full_name from u join profiles p on p.id = u.user_id loop
    perform referral_tell_csm(r.name || ' sigue esperando tu respuesta', 'Lo pidió ' || coalesce(r.full_name,'un alumno') || ' hace más de un día.');
    perform referral_notify_admins(r.name || ' espera que Ona lo acepte', 'Lo pidió ' || coalesce(r.full_name,'un alumno') || ' hace más de un día. También podéis aceptarlo vosotros en Seguimiento › Referidos.');
    n := n + 1;
  end loop;
  for r in update referrals set nudged_at = now()
    where mode = 'cierre' and approval = 'aceptado' and status in ('registrado','agendado') and ready_at is null
      and touched_at < now() - interval '3 days' and (nudged_at is null or nudged_at < touched_at) returning id, user_id, name loop
    insert into notifications (kind, title, body, link, user_id)
      values ('recordatorio', '¿Cómo va lo de ' || r.name || '?', 'Dinos si ya ha pagado, si sigues con ello o si prefieres que le llame el equipo.', '/referidos', r.user_id);
    n := n + 1;
  end loop;
  for r in with u as (update referrals set escalated_at = now()
    where mode = 'cierre' and approval = 'aceptado' and status in ('registrado','agendado') and ready_at is null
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

revoke all on function public.referral_tell_csm(text,text), public.referral_decide(uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.referral_decide(uuid,boolean,text) to authenticated;
