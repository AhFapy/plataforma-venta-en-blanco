-- Examen de acceso a la bolsa de trabajo (PILOTO: solo CSM y admins, ver exam_open()).
-- 4 partes: situaciones, caza el error, llamada simulada y voz. Todo se corrige solo.
-- Las preguntas y los criterios NO están en el repositorio (es público): viven solo en la base.
-- Las respuestas correctas nunca salen al navegador del que se examina.

create table public.exam_items (
  id uuid primary key default gen_random_uuid(),
  part text not null check (part in ('situacion', 'error')),
  module int not null,                 -- módulo de Venta en Blanco que hay que repasar si falla
  prompt text not null,
  lines jsonb,                         -- solo 'error': [{who:'closer'|'lead', text}]
  bad_line int,                        -- solo 'error': línea (0-based) donde se rompe la llamada
  options text[] not null check (array_length(options, 1) = 4),
  correct int not null check (correct between 0 and 3),
  explanation text not null,
  active boolean not null default true,
  check (part <> 'error' or (lines is not null and bad_line is not null))
);

create table public.exam_scenarios (
  slug text primary key, title text not null, persona text not null, context text not null, offer text not null,
  start_node text not null,
  nodes jsonb not null,                -- {id:{stage,lead,options:[{t,p:0..3,next,grave?}]}} · next null = fin
  active boolean not null default true
);

create table public.exam_voice (
  id uuid primary key default gen_random_uuid(),
  context text not null, objection text not null, looking_for text not null,
  audio_url text,                      -- si algún día se graba con voz real; si no, la lee el navegador
  active boolean not null default true
);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'en_curso' check (status in ('en_curso', 'corrigiendo', 'apto', 'no_apto')),
  started_at timestamptz not null default now(),
  part int not null default 1,         -- 1 situaciones · 2 error · 3 llamada · 4 voz · 5 terminado
  part_started_at timestamptz,         -- null = en la pantalla previa a la parte
  idx int not null default 0,
  seen_at timestamptz,                 -- cuándo vio la objeción de voz actual
  plan jsonb not null,                 -- {situacion:[{id,perm}], error:[{id,perm}], voz:[id], scenario}
  node text, node_perm int[],
  answers jsonb not null default '[]'::jsonb,
  calls jsonb not null default '[]'::jsonb,
  voice jsonb not null default '[]'::jsonb,
  grave boolean not null default false,
  scores jsonb, total int,
  grade_tries int not null default 0, claimed_at timestamptz, grade_error text,
  finished_at timestamptz, graded_at timestamptz,
  code text unique
);
create unique index exam_attempts_uno_abierto on public.exam_attempts (user_id) where status = 'en_curso';
create index exam_attempts_user on public.exam_attempts (user_id, started_at desc);

alter table public.exam_items enable row level security;
alter table public.exam_scenarios enable row level security;
alter table public.exam_voice enable row level security;
alter table public.exam_attempts enable row level security;
-- Sin policies ni grants: solo se llega por las funciones de abajo.
revoke all on public.exam_items, public.exam_scenarios, public.exam_voice, public.exam_attempts from anon, authenticated;

-- PILOTO. Para abrirlo a alumnos se cambia aquí (y se añade el requisito de módulos 1 a 9).
create function public.exam_open() returns boolean
language sql stable security definer set search_path = public as $$ select is_csm(); $$;

create function public.exam_minutes(p_part int) returns int
language sql immutable set search_path = public as $$ select (array[12, 5, 8, 5])[p_part]; $$;

create function public.exam_perm(n int) returns int[]
language sql volatile set search_path = public as $$ select array_agg(i order by random()) from generate_series(0, n - 1) i; $$;

-- ───── Notas ─────
-- Pesos: situaciones 35, error 15, llamada 25, voz 25. Aprobado: 75 en total, 60 en llamada, 60 en voz y ninguna falta grave.
create function public.exam_finalize(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; s numeric; e numeric; c numeric; v numeric; t int; ok boolean;
begin
  select * into a from exam_attempts where id = p_id for update;
  if a.status not in ('en_curso', 'corrigiendo') then return; end if;
  select coalesce(sum((x->>'pts')::numeric), 0) * 100 / jsonb_array_length(a.plan->'situacion') into s from jsonb_array_elements(a.answers) x where x->>'part' = 'situacion';
  select coalesce(sum((x->>'pts')::numeric), 0) * 100 / jsonb_array_length(a.plan->'error') into e from jsonb_array_elements(a.answers) x where x->>'part' = 'error';
  select coalesce(sum((x->>'p')::numeric), 0) * 100 / (3 * (a.plan->>'steps')::int) into c from jsonb_array_elements(a.calls) x;
  select coalesce(sum((x->>'score')::numeric), 0) / jsonb_array_length(a.plan->'voz') into v from jsonb_array_elements(a.voice) x;
  t := round(s * .35 + e * .15 + c * .25 + v * .25);
  ok := t >= 75 and round(c) >= 60 and round(v) >= 60 and not a.grave;
  update exam_attempts set scores = jsonb_build_object('situacion', round(s), 'error', round(e), 'llamada', round(c), 'voz', round(v)),
    total = t, status = case when ok then 'apto' else 'no_apto' end, graded_at = now(), grade_error = null,
    code = case when ok then upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 10)) end
  where id = p_id;
end $$;

create function public.exam_finish(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update exam_attempts set part = 5, part_started_at = null, finished_at = now(), status = 'corrigiendo' where id = p_id and status = 'en_curso';
  -- Sin nada grabado no hay nada que escuchar: nota directa
  if (select jsonb_array_length(voice) = 0 from exam_attempts where id = p_id) then perform exam_finalize(p_id); end if;
end $$;

create function public.exam_next_part(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update exam_attempts set part = part + 1, part_started_at = null, idx = 0, seen_at = null where id = p_id and status = 'en_curso';
  if (select part from exam_attempts where id = p_id) >= 5 then perform exam_finish(p_id); end if;
end $$;

-- El reloj lo lleva la base. 5 s de margen por la red (la voz, 75: la última grabación puede estar subiendo).
create function public.exam_sync(p_id uuid) returns exam_attempts
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  if not exam_open() then raise exception 'sin acceso'; end if;
  select * into a from exam_attempts where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'examen no encontrado'; end if;
  if a.status = 'en_curso' then
    if now() > a.started_at + interval '60 minutes' then perform exam_finish(p_id);
    elsif a.part_started_at is not null and now() > a.part_started_at + make_interval(mins => exam_minutes(a.part), secs => case a.part when 4 then 75 else 5 end) then
      perform exam_next_part(p_id);
    end if;
    select * into a from exam_attempts where id = p_id;
  end if;
  return a;
end $$;

create function public.exam_view(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; q jsonb; it exam_items; n jsonb; v exam_voice; sc exam_scenarios; item jsonb; tot int;
begin
  select * into a from exam_attempts where id = p_id;
  select * into sc from exam_scenarios where slug = a.plan->>'scenario';
  tot := case a.part when 1 then jsonb_array_length(a.plan->'situacion') when 2 then jsonb_array_length(a.plan->'error') when 3 then (a.plan->>'steps')::int when 4 then jsonb_array_length(a.plan->'voz') else 0 end;
  if a.status = 'en_curso' and a.part_started_at is not null then
    if a.part in (1, 2) then
      q := a.plan->(case a.part when 1 then 'situacion' else 'error' end)->a.idx;
      select * into it from exam_items where id = (q->>'id')::uuid;
      item := jsonb_build_object('prompt', it.prompt, 'lines', it.lines,
        'options', (select jsonb_agg(it.options[p.v::int + 1] order by p.i) from jsonb_array_elements_text(q->'perm') with ordinality p(v, i)));
    elsif a.part = 3 then
      n := sc.nodes->a.node;
      item := jsonb_build_object('stage', n->'stage', 'lead', n->'lead',
        'options', (select jsonb_agg(n->'options'->p.v->'t' order by p.i) from unnest(a.node_perm) with ordinality p(v, i)),
        'history', (select coalesce(jsonb_agg(jsonb_build_object('lead', x.v->'lead', 'me', x.v->'chose') order by x.i), '[]'::jsonb) from jsonb_array_elements(a.calls) with ordinality x(v, i)));
    elsif a.part = 4 then
      update exam_attempts set seen_at = coalesce(seen_at, now()) where id = p_id;
      select * into v from exam_voice where id = (a.plan->'voz'->>a.idx)::uuid;
      item := jsonb_build_object('context', v.context, 'objection', v.objection, 'audio_url', v.audio_url);
    end if;
  end if;
  return jsonb_build_object('id', a.id, 'status', a.status, 'part', a.part, 'started', a.part_started_at is not null, 'idx', a.idx, 'total', tot,
    'left', case when a.part_started_at is not null then greatest(0, ceil(extract(epoch from a.part_started_at + make_interval(mins => exam_minutes(a.part)) - now()))) end,
    'item', item,
    'call', case when a.part = 3 then jsonb_build_object('title', sc.title, 'persona', sc.persona, 'context', sc.context, 'offer', sc.offer) end);
end $$;

-- ───── Lo que llama la pantalla ─────
create function public.exam_start() returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; sc exam_scenarios; pl jsonb; steps int; k text;
begin
  if not exam_open() then raise exception 'sin acceso'; end if;
  select * into a from exam_attempts where user_id = auth.uid() and status = 'en_curso';
  if found then
    a := exam_sync(a.id);
    if a.status = 'en_curso' then return exam_view(a.id); end if;
  end if;
  -- El lead de la llamada, uno que no le haya tocado antes si queda alguno
  select * into sc from exam_scenarios s where s.active
    order by (select count(*) from exam_attempts x where x.user_id = auth.uid() and x.plan->>'scenario' = s.slug), random() limit 1;
  steps := 0; k := sc.start_node;
  while k is not null loop steps := steps + 1; k := sc.nodes->k->'options'->0->>'next'; end loop;
  -- Repartidas por módulo, y primero las que no ha visto en intentos anteriores
  with vistas as (
    select (q->>'id')::uuid id from exam_attempts x, jsonb_array_elements((x.plan->'situacion') || (x.plan->'error')) q where x.user_id = auth.uid()
  ), voz_vista as (
    select v::uuid id from exam_attempts x, jsonb_array_elements_text(x.plan->'voz') v where x.user_id = auth.uid()
  ), s as (
    select id, row_number() over (partition by module order by (id in (select id from vistas)), random()) r from exam_items where part = 'situacion' and active
  )
  select jsonb_build_object(
    'situacion', (select jsonb_agg(jsonb_build_object('id', id, 'perm', exam_perm(4)) order by random()) from (select id from s order by r, random() limit 20) x),
    'error', (select jsonb_agg(jsonb_build_object('id', id, 'perm', exam_perm(4))) from (select id from exam_items where part = 'error' and active order by (id in (select id from vistas)), random() limit 3) x),
    'voz', (select jsonb_agg(id) from (select id from exam_voice where active order by (id in (select id from voz_vista)), random() limit 3) x),
    'scenario', sc.slug, 'steps', steps) into pl;
  insert into exam_attempts (user_id, plan, node, node_perm)
    values (auth.uid(), pl, sc.start_node, exam_perm(jsonb_array_length(sc.nodes->sc.start_node->'options'))) returning * into a;
  return exam_view(a.id);
end $$;

create function public.exam_state(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin perform exam_sync(p_id); return exam_view(p_id); end $$;

create function public.exam_begin(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  a := exam_sync(p_id);
  if a.status = 'en_curso' and a.part_started_at is null then update exam_attempts set part_started_at = now() where id = p_id; end if;
  return exam_view(p_id);
end $$;

-- p_part y p_idx dicen a qué se está contestando: un doble clic o una respuesta tarde no caen en la siguiente.
create function public.exam_answer(p_id uuid, p_part int, p_idx int, p_option int, p_line int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; q jsonb; it exam_items; real_opt int; pts numeric; n jsonb; o jsonb; sc exam_scenarios; nxt text; best jsonb;
begin
  a := exam_sync(p_id);
  if a.status <> 'en_curso' or a.part <> p_part or a.idx <> p_idx or a.part_started_at is null then return exam_view(p_id); end if;
  if a.part in (1, 2) then
    q := a.plan->(case a.part when 1 then 'situacion' else 'error' end)->a.idx;
    select * into it from exam_items where id = (q->>'id')::uuid;
    real_opt := (q->'perm'->>p_option)::int;
    if real_opt is null then raise exception 'opción no válida'; end if;
    pts := case when a.part = 1 then (real_opt = it.correct)::int
      else (real_opt = it.correct)::int * .5 + (p_line is not distinct from it.bad_line)::int * .5 end;
    update exam_attempts set idx = idx + 1, answers = answers || jsonb_build_object('part', it.part, 'id', it.id, 'module', it.module, 'opt', real_opt, 'line', p_line, 'pts', pts) where id = p_id;
    if a.idx + 1 >= jsonb_array_length(a.plan->it.part) then perform exam_next_part(p_id); end if;
  elsif a.part = 3 then
    select * into sc from exam_scenarios where slug = a.plan->>'scenario';
    n := sc.nodes->a.node; o := n->'options'->a.node_perm[p_option + 1];
    if o is null then raise exception 'opción no válida'; end if;
    select x into best from jsonb_array_elements(n->'options') x order by (x->>'p')::int desc limit 1;
    nxt := o->>'next';
    update exam_attempts set idx = idx + 1, grave = grave or coalesce((o->>'grave')::boolean, false),
      calls = calls || jsonb_build_object('stage', n->'stage', 'lead', n->'lead', 'chose', o->'t', 'p', o->'p', 'best', best->'t', 'grave', coalesce(o->'grave', 'false'::jsonb)),
      node = nxt, node_perm = case when nxt is not null then exam_perm(jsonb_array_length(sc.nodes->nxt->'options')) end where id = p_id;
    if nxt is null then perform exam_next_part(p_id); end if;
  end if;
  return exam_view(p_id);
end $$;

create function public.exam_voice_done(p_id uuid, p_idx int, p_path text, p_secs int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  a := exam_sync(p_id);
  if a.status <> 'en_curso' or a.part <> 4 or a.idx <> p_idx or a.part_started_at is null then return exam_view(p_id); end if;
  if p_path is not null and (p_path not like auth.uid()::text || '/' || p_id::text || '/%' or not exists (select 1 from storage.objects where bucket_id = 'examen' and name = p_path)) then
    raise exception 'grabación no válida';
  end if;
  update exam_attempts set idx = idx + 1, seen_at = null,
    voice = voice || jsonb_build_object('id', a.plan->'voz'->a.idx, 'path', p_path, 'secs', least(greatest(p_secs, 0), 90),
      'wait', greatest(0, round(extract(epoch from now() - a.seen_at)) - least(greatest(p_secs, 0), 90)))
  where id = p_id;
  if a.idx + 1 >= jsonb_array_length(a.plan->'voz') then perform exam_next_part(p_id); end if;
  return exam_view(p_id);
end $$;

-- Lo que ve quien se examina (sin respuestas). El equipo ve además el detalle entero.
create function public.exam_result(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; r jsonb;
begin
  if auth.uid() is null or not exam_open() then raise exception 'sin acceso'; end if;
  select * into a from exam_attempts where id = p_id and (user_id = auth.uid() or is_csm());
  if not found then return null; end if;
  r := jsonb_build_object('id', a.id, 'user_id', a.user_id, 'name', (select full_name from profiles where id = a.user_id), 'status', a.status,
    'started_at', a.started_at, 'finished_at', a.finished_at, 'graded_at', a.graded_at, 'total', a.total, 'scores', a.scores, 'grave', a.grave, 'code', a.code, 'grade_error', a.grade_error,
    'review', (select coalesce(jsonb_agg(jsonb_build_object('module', m, 'title', (select mo.title from modules mo join courses c on c.id = mo.course_id where c.title = 'Venta en Blanco' and mo.position = m), 'ok', ok, 'n', n) order by ok / n, m), '[]'::jsonb)
      from (select (x->>'module')::int m, sum((x->>'pts')::numeric) ok, count(*) n from jsonb_array_elements(a.answers) x group by 1) t where ok / n < .6),
    'voice', (select coalesce(jsonb_agg(jsonb_build_object('objection', ev.objection, 'path', x.v->'path', 'secs', x.v->'secs', 'wait', x.v->'wait', 'transcript', x.v->'transcript', 'score', x.v->'score', 'criteria', x.v->'criteria', 'feedback', x.v->'feedback') order by x.i), '[]'::jsonb)
      from jsonb_array_elements(a.voice) with ordinality x(v, i) join exam_voice ev on ev.id = (x.v->>'id')::uuid));
  if is_csm() then
    r := r || jsonb_build_object('calls', a.calls, 'answers', (select coalesce(jsonb_agg(jsonb_build_object('part', i.part, 'module', i.module, 'prompt', i.prompt, 'lines', i.lines, 'bad_line', i.bad_line, 'line', x.v->'line',
      'chose', i.options[(x.v->>'opt')::int + 1], 'right', i.options[i.correct + 1], 'explanation', i.explanation, 'pts', x.v->'pts') order by x.i), '[]'::jsonb)
      from jsonb_array_elements(a.answers) with ordinality x(v, i) join exam_items i on i.id = (x.v->>'id')::uuid));
  end if;
  return r;
end $$;

-- Panel del equipo
create function public.exam_board() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_csm() then raise exception 'sin acceso'; end if;
  return jsonb_build_object(
    'attempts', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', p.full_name, 'status', a.status, 'total', a.total, 'scores', a.scores, 'grave', a.grave, 'started_at', a.started_at, 'finished_at', a.finished_at) order by a.started_at desc), '[]'::jsonb)
      from (select * from exam_attempts order by started_at desc limit 200) a join profiles p on p.id = a.user_id),
    'ready', (with l as (select l.id from lessons l join modules m on m.id = l.module_id join courses c on c.id = m.course_id where c.title = 'Venta en Blanco' and l.published and m.position <= 9)
      select count(*) from profiles p where p.role = 'alumno' and p.active and (select count(*) from lesson_progress lp where lp.user_id = p.id and lp.lesson_id in (select id from l)) >= (select count(*) from l) * .9),
    'students', (select count(*) from profiles where role = 'alumno' and active));
end $$;

create function public.exam_bank() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_csm() then raise exception 'sin acceso'; end if;
  return jsonb_build_object(
    'items', (select jsonb_agg(to_jsonb(i) order by i.part desc, i.module, i.prompt) from exam_items i where active),
    'scenarios', (select jsonb_agg(to_jsonb(s) order by s.title) from exam_scenarios s where active),
    'voice', (select jsonb_agg(to_jsonb(v) order by v.objection) from exam_voice v where active));
end $$;

-- ───── Corrección de la voz (solo service role, desde la función examen) ─────
create function public.exam_claim(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  update exam_attempts set claimed_at = now(), grade_tries = grade_tries + 1
    where id = p_id and status = 'corrigiendo' and grade_tries < 5 and (claimed_at is null or claimed_at < now() - interval '3 minutes') returning * into a;
  if not found then return null; end if;
  return (select jsonb_agg(jsonb_build_object('i', x.i - 1, 'path', x.v->'path', 'secs', x.v->'secs', 'context', ev.context, 'objection', ev.objection, 'looking_for', ev.looking_for) order by x.i)
    from jsonb_array_elements(a.voice) with ordinality x(v, i) join exam_voice ev on ev.id = (x.v->>'id')::uuid);
end $$;

create function public.exam_grade(p_id uuid, p_results jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  update exam_attempts a set voice = (select jsonb_agg(x.v || coalesce(p_results->(x.i - 1)::int, '{"score":0}'::jsonb) order by x.i) from jsonb_array_elements(a.voice) with ordinality x(v, i))
    where id = p_id and status = 'corrigiendo';
  if found then perform exam_finalize(p_id); end if;
  select status into st from exam_attempts where id = p_id;
  return st;
end $$;

create function public.exam_grade_failed(p_id uuid, p_error text) returns void
language sql security definer set search_path = public as $$
  update exam_attempts set claimed_at = null, grade_error = left(p_error, 300) where id = p_id and status = 'corrigiendo';
$$;

revoke all on function public.exam_open(), public.exam_minutes(int), public.exam_perm(int), public.exam_finalize(uuid), public.exam_finish(uuid), public.exam_next_part(uuid), public.exam_sync(uuid), public.exam_view(uuid),
  public.exam_start(), public.exam_state(uuid), public.exam_begin(uuid), public.exam_answer(uuid, int, int, int, int), public.exam_voice_done(uuid, int, text, int), public.exam_result(uuid), public.exam_board(), public.exam_bank(),
  public.exam_claim(uuid), public.exam_grade(uuid, jsonb), public.exam_grade_failed(uuid, text) from public, anon, authenticated;
grant execute on function public.exam_open(), public.exam_start(), public.exam_state(uuid), public.exam_begin(uuid), public.exam_answer(uuid, int, int, int, int), public.exam_voice_done(uuid, int, text, int), public.exam_result(uuid), public.exam_board(), public.exam_bank() to authenticated;
grant execute on function public.exam_claim(uuid), public.exam_grade(uuid, jsonb), public.exam_grade_failed(uuid, text) to service_role;

-- ───── Grabaciones ─────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('examen', 'examen', false, 5242880, array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav']) on conflict (id) do nothing;
create policy "examen: subo lo mío" on storage.objects for insert to authenticated
  with check (bucket_id = 'examen' and (storage.foldername(name))[1] = auth.uid()::text and public.exam_open());
create policy "examen: equipo escucha" on storage.objects for select to authenticated using (bucket_id = 'examen' and public.is_csm());
create policy "examen: leo lo mío" on storage.objects for select to authenticated using (bucket_id = 'examen' and (storage.foldername(name))[1] = auth.uid()::text and public.exam_open());
