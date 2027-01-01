-- El testimonio se sube solo a YouTube con Make (1 ene 2027).
--   revisar → (Publicar) subiendo → Make lo sube y avisa → publicado. Si falla, vuelve a revisar con el motivo.
alter table public.testimonial_uploads drop constraint if exists testimonial_uploads_status_check;
alter table public.testimonial_uploads add constraint testimonial_uploads_status_check
  check (status in ('analizando', 'revisar', 'subiendo', 'publicado', 'error'));
-- La llave vale para un solo envío: Make pide con ella los datos y devuelve el vídeo
alter table public.testimonial_uploads add column if not exists send_key uuid, add column if not exists sent_at timestamptz;
