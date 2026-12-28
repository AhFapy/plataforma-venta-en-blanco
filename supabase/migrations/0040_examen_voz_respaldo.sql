-- Si el servicio de transcripción falla, se corrige con lo que ha entendido el navegador (heard).
-- Y un examen no se queda atascado: tras un fallo espera 30 s, y tras 5 seguidos vuelve a probar cada hora.
drop function public.exam_voice_done(uuid, int, text, int);
create function public.exam_voice_done(p_id uuid, p_idx int, p_path text, p_secs int, p_heard text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  a := exam_sync(p_id);
  if a.status <> 'en_curso' or a.part <> 4 or a.idx <> p_idx or a.part_started_at is null then return exam_view(p_id); end if;
  if p_path is not null and (p_path not like auth.uid()::text || '/' || p_id::text || '/%' or not exists (select 1 from storage.objects where bucket_id = 'examen' and name = p_path)) then
    raise exception 'grabación no válida';
  end if;
  update exam_attempts set idx = idx + 1, seen_at = null,
    voice = voice || jsonb_build_object('id', a.plan->'voz'->a.idx, 'path', p_path, 'secs', least(greatest(p_secs, 0), 90), 'heard', left(p_heard, 3000),
      'wait', greatest(0, round(extract(epoch from now() - a.seen_at)) - least(greatest(p_secs, 0), 90)))
  where id = p_id;
  if a.idx + 1 >= jsonb_array_length(a.plan->'voz') then perform exam_next_part(p_id); end if;
  return exam_view(p_id);
end $$;
revoke all on function public.exam_voice_done(uuid, int, text, int, text) from public, anon;
grant execute on function public.exam_voice_done(uuid, int, text, int, text) to authenticated;

create or replace function public.exam_claim(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  update exam_attempts set claimed_at = now(), grade_tries = grade_tries + 1
    where id = p_id and status = 'corrigiendo' and (claimed_at is null or claimed_at < now() - interval '1 hour' or (grade_tries < 5 and claimed_at < now() - interval '3 minutes')) returning * into a;
  if not found then return null; end if;
  return (select jsonb_agg(jsonb_build_object('i', x.i - 1, 'path', x.v->'path', 'secs', x.v->'secs', 'heard', x.v->'heard', 'context', ev.context, 'objection', ev.objection, 'looking_for', ev.looking_for) order by x.i)
    from jsonb_array_elements(a.voice) with ordinality x(v, i) join exam_voice ev on ev.id = (x.v->>'id')::uuid);
end $$;

create or replace function public.exam_grade_failed(p_id uuid, p_error text) returns void
language sql security definer set search_path = public as $$
  update exam_attempts set claimed_at = now() - interval '150 seconds', grade_error = left(p_error, 300) where id = p_id and status = 'corrigiendo';
$$;
