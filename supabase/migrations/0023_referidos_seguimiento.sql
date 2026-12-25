-- "Lo cierro yo": que no se escape ninguno.
-- Aviso al equipo al apuntarlo, pregunta al alumno a los 3 días y aviso al equipo a los 7 sin novedades.
alter table public.referrals
  add column touched_at timestamptz not null default now(),
  add column nudged_at timestamptz,
  add column escalated_at timestamptz;

create function public.referral_notify_admins(p_title text, p_body text) returns void
language sql security definer set search_path to 'public' as $$
  insert into notifications (kind, title, body, link, user_id)
  select 'aviso', p_title, p_body, '/admin/referidos', id from profiles where role = 'admin' and active;
$$;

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
    perform referral_notify_admins(coalesce(who,'Un alumno') || ' va a cerrar a ' || trim(p_name), 'Lo cierra él (20 %). Si en 7 días no hay novedades, os avisamos.');
  end if;
  return null;
exception when unique_violation then
  return 'Ese teléfono ya está apuntado. Si crees que es un error, escríbenos.';
end $$;

-- El alumno responde: sigue con ello, o se lo pasa al equipo (baja al 10 %)
create function public.referral_answer(p_id uuid, p_answer text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare r referrals; who text;
begin
  if not is_member() then return 'no autorizado'; end if;
  if p_answer is null or p_answer not in ('sigo','equipo') then return 'Opción no válida'; end if;
  update referrals set touched_at = now(), updated_at = now(), mode = case when p_answer = 'equipo' then 'agenda' else mode end
    where id = p_id and user_id = auth.uid() and mode = 'cierre' and ready_at is null and status in ('registrado','agendado') returning * into r;
  if r.id is null then return 'No se ha podido guardar'; end if;
  if p_answer = 'equipo' then
    select full_name into who from profiles where id = auth.uid();
    perform referral_notify_admins(coalesce(who,'Un alumno') || ' os pasa a ' || r.name, 'Hay que llamarle. Su teléfono está en Referidos.');
  end if;
  return null;
end $$;

-- La llama el cron diario
create function public.referral_followups() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0;
begin
  for r in update referrals set nudged_at = now()
    where mode = 'cierre' and status in ('registrado','agendado') and ready_at is null
      and touched_at < now() - interval '3 days' and (nudged_at is null or nudged_at < touched_at) returning id, user_id, name loop
    insert into notifications (kind, title, body, link, user_id)
      values ('recordatorio', '¿Cómo va lo de ' || r.name || '?', 'Dinos si ha dicho que sí, si sigues con ello o si prefieres que le llame el equipo.', '/referidos', r.user_id);
    n := n + 1;
  end loop;
  for r in with u as (update referrals set escalated_at = now()
    where mode = 'cierre' and status in ('registrado','agendado') and ready_at is null
      and touched_at < now() - interval '7 days' and (escalated_at is null or escalated_at < touched_at) returning user_id, name)
    select u.name, p.full_name from u join profiles p on p.id = u.user_id loop
    perform referral_notify_admins(r.name || ' lleva 7 días sin novedades', 'Lo iba a cerrar ' || coalesce(r.full_name,'un alumno') || '. Habla con él antes de que se enfríe.');
    n := n + 1;
  end loop;
  for r in update referrals set escalated_at = now()
    where status in ('registrado','agendado') and ready_at < now() - interval '1 day' and (escalated_at is null or escalated_at < ready_at) returning name loop
    perform referral_notify_admins(r.name || ' sigue sin marcarse como venta', 'Dijo que sí hace más de un día. Comprueba que tiene el enlace de pago.');
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.referral_notify_admins(text,text), public.referral_answer(uuid,text), public.referral_followups() from public, anon, authenticated;
grant execute on function public.referral_answer(uuid,text) to authenticated;
grant execute on function public.referral_followups() to service_role;
