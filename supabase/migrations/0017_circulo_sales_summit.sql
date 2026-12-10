-- Círculo privado: carpeta (formación padre, no sale en la parrilla de Formación; se ve dentro de /formacion/circulo-privado)
-- con la formación "Sales Summit España 2026": ponencias en el orden del evento, cámara fija frontal (la "1") de Drive.
do $$
declare cp uuid; ss uuid; m uuid; i int := 0; r record;
begin
  select id into cp from public.courses where title = 'Círculo privado' and parent_id is null limit 1;
  if cp is null then
    insert into public.courses (title, description, position, published)
      values ('Círculo privado', 'Contenido exclusivo del Círculo privado.', 99, true) returning id into cp;
  end if;
  if exists (select 1 from public.courses where parent_id = cp and title = 'Sales Summit España 2026') then return; end if;
  insert into public.courses (title, description, position, published, parent_id)
    values ('Sales Summit España 2026', 'Todas las ponencias del Sales Summit (WTC Zaragoza, 5 de diciembre de 2026), en el orden del evento.', 100, true, cp)
    returning id into ss;
  insert into public.modules (course_id, title, position, unlock_mode) values (ss, 'Ponencias', 1, 'libre') returning id into m;
  for r in select * from (values
    ('Javier Marco · Ventas desde la consciencia', '14iaZhCR-Zz7MyKpXzbiguDfC5vr0BTdB'),
    ('Juls · Cómo convertirte en un comercial irremplazable', '1E7kGj1lYLo4lN5QeBiz4IG1W6Xk-VjLm'),
    ('Ahmed Mirza · Lo que hay más allá del dinero', '1qH9-3oysbOjPf6hT4OykAszALmu9FTRV'),
    ('Javier Botía · Qué pasa en la cabeza de tu cliente antes de decirte que sí', '1Engd4TCfup6ffxSxmD5zH5lm3vj-5W9d'),
    ('Toni de la Torre · Cómo captar clientes tan rápido que parezcas un genio', '1mS6vnH7hjCNUa1XIfVaFDeGJl9Uvtfx3'),
    ('Zerochats · Presentación', '1i4BBDB0E0Zv1j-v4TGe9TxCT14oE3jHW'),
    ('Carlos Iglesias · Masterclass de ventas: prospección y llamada fría', '1I02oEya5b9Yyw5NbxsmhnSflhukdNVFa'),
    ('Christian Bresser · Vender se parece más a caer bien y mirar hacia dentro que a seguir un guion', '1QlCDGZsCGltsLQ-7CnLLpOu6BZgmRC3c'),
    ('Amanda Lukačková · Marca personal desde cero: de la viralidad a la conexión', '1WbIk9n0HaZknme9_8fEWj7EHQOS90tKQ'),
    ('David Sánchez · El humor como atajo a la confianza que cierra la venta', '1taB70XUDibfT2nvHUU3utGcSpb0chDSG'),
    ('Edu Puerto y Arturo Feijóo', '1-WHtHBnbF_7ndpZTi1gPa98RuSxUKnw9'),
    ('Javier Marco · Cierre del Summit', '1v97SI-MCuD3c_Gvkb1uinGf-skCVn_7u')
  ) as t(title, drive_id) loop
    i := i + 1;
    with l as (insert into public.lessons (module_id, title, position, published) values (m, r.title, i, true) returning id)
    insert into public.lesson_media (lesson_id, video_url) select id, 'https://drive.google.com/file/d/' || r.drive_id || '/view' from l;
  end loop;
end $$;
