"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireCsm } from "@/lib/auth";
import { fathomShare } from "@/lib/examen";
import { createAdminClient } from "@/lib/supabase/admin";
import { finishTestimonial } from "@/lib/testimonios";

type R = { ok?: boolean; error?: string };

async function uploader() {
  const { supabase, profile } = await requireCsm();
  const { data } = await supabase.rpc("can_upload_testimonials");
  return data ? { admin: createAdminClient(), id: profile.id } : null;
}

/** El análisis vive en el panel: ahí están la clave de Claude y ffmpeg. */
const analizar = (id: string) => after(async () => {
  try {
    const r = await fetch("https://panel.trudsales.com/api/testimonios/procesar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    if (!r.ok) throw new Error(`panel ${r.status}`);
  } catch (e) {
    console.error("testimonio", id, e);
    await createAdminClient().from("testimonial_uploads").update({ status: "error", error: "No se ha podido empezar" }).eq("id", id).eq("status", "analizando");
  }
});

export async function addTestimonial(link: string): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const url = fathomShare(link);
  if (!url) return { error: "Tiene que ser el enlace de compartir de Fathom: fathom.video/share/…" };
  const { data, error } = await u.admin.from("testimonial_uploads").insert({ created_by: u.id, fathom_url: url }).select("id").single();
  if (error) return { error: error.code === "23505" ? "Ese testimonio ya está subido" : "No se ha podido guardar" };
  analizar(data.id);
  revalidatePath("/testimonios");
  return { ok: true };
}

export async function retryTestimonial(id: string): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const { error } = await u.admin.from("testimonial_uploads").update({ status: "analizando", error: null, claimed_at: null, tries: 0 }).eq("id", id).not("status", "in", "(publicado,subiendo)");
  if (error) return { error: "No se ha podido repetir" };
  analizar(id);
  revalidatePath("/testimonios");
  return { ok: true };
}

export async function discardTestimonial(id: string): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const { error } = await u.admin.from("testimonial_uploads").delete().eq("id", id).not("status", "in", "(publicado,subiendo)");
  if (error) return { error: "No se ha podido quitar" };
  await u.admin.storage.from("testimonios").remove([`${id}.png`]);
  revalidatePath("/testimonios");
  return { ok: true };
}

/** «7:19» o «439» a segundos. */
const secs = (t: string) => {
  const m = t.trim().match(/^(?:(\d{1,2}):)?(\d{1,3})(?:[.,](\d))?$/);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) + Number(m[3] ?? 0) / 10 : null;
};

export async function cutTestimonial(id: string, from: string, to: string): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const [a, b] = [secs(from), secs(to)];
  if (a === null || b === null || b - a < 10) return { error: "Escribe el inicio y el final como 0:00 y 7:19" };
  const { error } = await u.admin.from("testimonial_uploads").update({ start_s: a, end_s: b }).eq("id", id).eq("status", "revisar");
  if (error) return { error: "No se ha podido guardar el corte" };
  revalidatePath("/testimonios");
  return { ok: true };
}

/** Sin enlace lo sube Make a YouTube; con enlace, se publica el que ya está subido. */
export async function publishTestimonial(id: string, f: { name: string; title: string; youtube: string }): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const name = f.name.trim().slice(0, 80), title = f.title.trim().replace(/\.$/, "").slice(0, 140), link = f.youtube.trim();
  if (!name || !title) return { error: "Faltan el nombre o el título" };
  const yt = link.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/video\/)([\w-]{11})(?![\w-])/)?.[1];
  if (link && !yt) return { error: "Ese enlace no es de un vídeo de YouTube" };
  const { data: up } = await u.admin.from("testimonial_uploads").select("id,start_s,end_s").eq("id", id).eq("status", "revisar").maybeSingle();
  if (!up) return { error: "Este testimonio no está listo" };
  if (yt) {
    const error = await finishTestimonial(u.admin, { ...up, name, title }, yt);
    revalidatePath("/testimonios");
    return error ? { error } : { ok: true };
  }

  const { data: hook } = await u.admin.from("app_settings").select("value").eq("key", "testimonios_make").maybeSingle();
  if (!hook?.value) return { error: "Falta conectar YouTube. Mientras, súbelo a mano y pega el enlace" };
  const key = crypto.randomUUID();
  // Con «revisar» en el filtro, dos clics seguidos no lo suben dos veces
  const { data: mine } = await u.admin.from("testimonial_uploads").update({ status: "subiendo", name, title, send_key: key, sent_at: new Date().toISOString(), error: null }).eq("id", id).eq("status", "revisar").select("id");
  if (!mine?.length) return { error: "Este testimonio ya se está subiendo" };
  const r = await fetch(hook.value, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, key }), signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r?.ok) {
    await u.admin.from("testimonial_uploads").update({ status: "revisar", send_key: null }).eq("id", id).eq("send_key", key);
    return { error: "Make no responde. Prueba en un minuto" };
  }
  revalidatePath("/testimonios");
  return { ok: true };
}

/** Si Make se queda colgado, se puede volver a revisar. La llave vieja deja de valer. */
export async function stopTestimonial(id: string): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const { error } = await u.admin.from("testimonial_uploads").update({ status: "revisar", send_key: null }).eq("id", id).eq("status", "subiendo").lt("sent_at", new Date(Date.now() - 15 * 60_000).toISOString());
  if (error) return { error: "No se ha podido parar" };
  revalidatePath("/testimonios");
  return { ok: true };
}
