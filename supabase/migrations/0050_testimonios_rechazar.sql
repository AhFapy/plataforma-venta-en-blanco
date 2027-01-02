-- Los testimonios escritos se pueden rechazar: salen de "por revisar" sin publicarse ni borrarse.
alter table public.testimonials drop constraint if exists testimonials_status_check;
alter table public.testimonials add constraint testimonials_status_check
  check (status = any (array['borrador'::text, 'enviado'::text, 'publicado'::text, 'rechazado'::text]));
