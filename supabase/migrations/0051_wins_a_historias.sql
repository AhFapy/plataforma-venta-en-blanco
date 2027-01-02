-- Cada win de la comunidad entra en una cola. Si Javi, Ona o Ahmed lo aprueban, sale como historia en @ventaenblanco.
--   pendiente → (Aprobar) publicando → Make la publica y avisa → publicada. Si falla, vuelve a pendiente con el motivo.
create table public.win_stories (
  post_id uuid primary key references public.posts(id) on delete cascade,
  status text not null default 'pendiente' check (status in ('pendiente', 'publicando', 'publicada', 'rechazada')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  image_path text, error text, send_key uuid, sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.win_stories enable row level security;
create policy "historias: solo el equipo de testimonios" on public.win_stories for select to authenticated using (can_upload_testimonials());

create function public.trg_win_story() returns trigger
language plpgsql security definer set search_path = public as $$
declare q text; u uuid; l text := '/seguimiento/testimonios';
begin
  if new.ghl_id is not null or new.author_id is null or not exists (select 1 from channels where id = new.channel_id and is_wins) then return new; end if;
  insert into win_stories (post_id) values (new.id);
  -- Hasta que Instagram esté conectado no se avisa: no se podría publicar
  if not exists (select 1 from app_settings where key = 'wins_make' and value <> '') then return new; end if;
  select coalesce(nullif(btrim(full_name), ''), 'Un alumno') into q from profiles where id = new.author_id;
  for u in select p.id from profiles p join app_settings s on s.key = 'testimonios_equipo' where p.active and p.id::text = any (string_to_array(s.value::text, ',')) loop
    insert into notifications (kind, title, body, link, user_id) values ('aviso', 'Win por aprobar', q || ' ha publicado un win. Si lo apruebas, sale en las historias de @ventaenblanco.', l, u);
    -- Todo aviso que le llega a Ona va también por WhatsApp
    if exists (select 1 from profiles where id = u and role = 'csm') then
      perform whatsapp_perfil(u, '🏆 ' || q || ' ha publicado un win. Si lo apruebas, sale en las historias de @ventaenblanco.', 'https://alumnos.trudsales.com' || l);
    end if;
  end loop;
  return new;
exception when others then
  -- Que un fallo aquí nunca impida publicar el win
  raise warning 'trg_win_story: %', sqlerrm;
  return new;
end $$;
revoke all on function public.trg_win_story() from public, anon, authenticated;
create trigger posts_win_story after insert on public.posts for each row execute function trg_win_story();
