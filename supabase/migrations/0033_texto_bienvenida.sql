-- Texto de la bienvenida por WhatsApp, dictado por Ahmed.
create or replace function public.welcome_message(p_name text, p_contract text) returns text
language sql immutable set search_path to 'public' as $$
  select '¡Enhorabuena' || coalesce(', ' || nullif(split_part(btrim(coalesce(p_name, '')), ' ', 1), ''), '') || E'! 🎉\n\n'
    || E'Ya formas parte de Venta en Blanco. A continuación tienes los próximos pasos para poder comenzar con el programa.\n\n'
    || coalesce(E'1. Firma tu contrato. También lo tienes en tu correo:\n' || p_contract || E'\n\n', '')
    || (n + 1) || E'. Entra en la plataforma con el email de tu compra. Tu cuenta ya está creada, te mandamos un código y listo:\nhttps://alumnos.trudsales.com/login\n\n'
    || (n + 2) || E'. Únete al grupo de alumnos y preséntate con un vídeo:\nhttps://chat.whatsapp.com/KV4CVwhAWTR0UnYnefv1Ao\n\n'
    || (n + 3) || E'. Programa tu llamada de arranque con Javi (paso 3 de esta página):\nhttps://app.trudsales.com/step3-1771'
  from (select case when p_contract is null then 0 else 1 end n) x
$$;
