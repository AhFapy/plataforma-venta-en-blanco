-- Testimonios en vídeo (canal de YouTube @trudsales) para la página Testimonios
create table if not exists public.video_testimonials (
  id uuid primary key default gen_random_uuid(),
  name text,
  title text not null,
  youtube_id text not null unique,
  duration text,
  position int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.video_testimonials enable row level security;
create policy "testimonios vídeo: miembros leen" on public.video_testimonials for select to authenticated
  using (is_member() or is_staff());
create policy "testimonios vídeo: staff gestiona" on public.video_testimonials for all to authenticated
  using (is_staff()) with check (is_staff());

insert into public.video_testimonials (name, title, youtube_id, duration, position) values
  ('Belén', '15.000 € en su primer mes en un proyecto como setter', 'xFyXFfaqjhc', '4:59', 1),
  ('Diego Pascual', '2.500 € en su primer mes vendiendo', 'WKfKJZXIwEE', '6:04', 2),
  ('Hanny', '2.500 € en su primer mes vendiendo', '_tuX-5o_kvo', '2:35', 3),
  ('Víctor', '7.000 € siendo profesor y padre', 'IXYK4MiLcxg', '7:02', 4),
  ('Rodrigo', 'De alumno a Director Comercial en un mes', '3p3pZ8cxtc4', '5:13', 5),
  ('Jose', 'De cero a trabajar con artistas gracias a la venta', 'M1kviRxa294', '5:31', 6),
  ('Lorena', '5.000 € en un mes vendiendo', 'e6kkMvEQ4_8', '5:13', 7),
  ('Isma', '2.000 € en su primer mes vendiendo', 'RytWOPso20k', '4:01', 8),
  (null, 'La venta me convirtió en otra persona', 'WK-s9vLyyJA', '3:22', 9),
  ('Sebastián', '125.000 € facturados el último mes como closer de ventas', 'aO9k-kz47LM', '6:06', 10),
  ('Fabián', '1 mes formándose y este es el resultado', 'P9kKX-5WgsE', '3:29', 11),
  ('Leo', '400.000 € facturados como closer de ventas con 18 años', 'dLKcsd49Dp4', '3:21', 12),
  ('Javier', 'De no saber comunicar a +3.000 € desde casa', 'gmurp-cP1ow', '5:05', 13),
  ('David', '3.500 € en 2 semanas formándose', '2HyqroOGzdo', '3:44', 14),
  ('Álex', 'De trabajar en oficina a ser closer de ventas', '5-H_RJhocVw', '2:16', 15),
  ('Sleyter', 'Tenía claro cómo cambiar su vida', 'VrRUB0jOuJc', '3:40', 16),
  ('Mario', 'Sus 3.000 € al mes no resumen todo su desarrollo como persona', 'J-LKCA7cJaQ', '4:55', 17),
  ('Susu', 'Aprendió a vender desde el ser una misma', '-vzPsIw_BWM', '6:58', 18),
  ('Marc', 'Tomó consciencia de su forma de vender', 'X4MLUkwSGFY', '3:56', 19),
  ('David', 'Cómo influyó el entorno en su crecimiento en ventas', 'O1orJZfAk2g', '2:42', 20),
  ('Raúl', 'Rompió sus esquemas respecto a las ventas', 'sXv34-tgi0Y', '3:56', 21),
  ('Jaime', 'Su transformación después de un intensivo', 'U1eeDrALu0o', '3:41', 22),
  ('Isma', 'Su transformación en la resolución de objeciones', 'LvQMWc_k0sQ', '3:47', 23),
  ('Nacho', 'Empezó a vender de forma más auténtica', 'LtPASFkldoc', '2:26', 24),
  ('Marcos', 'Cambió su forma de ver las ventas', 'bwQf2DkIpNU', '3:40', 25),
  ('Kike', 'Cambió su forma de vender', 'S9Zd3hF4ZeQ', '2:57', 26),
  ('Victor', '1.750 € al mes dedicando 1 hora al día', 'CaOlPx_hwJI', '9:22', 27),
  ('Alexey', 'De 0 a 3.200 € en un mes', 'qax8rA5YvWI', '1:49', 28)
on conflict (youtube_id) do nothing;
