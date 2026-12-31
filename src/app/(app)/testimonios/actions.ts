"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireCsm } from "@/lib/auth";
import { fathomShare } from "@/lib/examen";
import { createAdminClient } from "@/lib/supabase/admin";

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
  const { error } = await u.admin.from("testimonial_uploads").update({ status: "analizando", error: null, claimed_at: null, tries: 0 }).eq("id", id).neq("status", "publicado");
  if (error) return { error: "No se ha podido repetir" };
  analizar(id);
  revalidatePath("/testimonios");
  return { ok: true };
}

export async function discardTestimonial(id: string): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const { error } = await u.admin.from("testimonial_uploads").delete().eq("id", id).neq("status", "publicado");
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

export async function publishTestimonial(id: string, f: { name: string; title: string; youtube: string }): Promise<R> {
  const u = await uploader();
  if (!u) return { error: "No autorizado" };
  const name = f.name.trim().slice(0, 80), title = f.title.trim().replace(/\.$/, "").slice(0, 140);
  const yt = f.youtube.trim().match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/video\/)([\w-]{11})(?![\w-])/)?.[1];
  if (!name || !title) return { error: "Faltan el nombre o el título" };
  if (!yt) return { error: "Pega el enlace del vídeo en YouTube" };
  const { data: up } = await u.admin.from("testimonial_uploads").select("start_s,end_s").eq("id", id).eq("status", "revisar").maybeSingle();
  if (!up) return { error: "Este testimonio no está listo" };
  const { data: first } = await u.admin.from("video_testimonials").select("position").order("position").limit(1).maybeSingle();
  const s = Math.round(Number(up.end_s) - Number(up.start_s));
  const { data: v, error } = await u.admin.from("video_testimonials")
    .insert({ name, title, youtube_id: yt, duration: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, position: (first?.position ?? 1) - 1, landings: true }).select("id").single();
  if (error) return { error: error.code === "23505" ? "Ese vídeo de YouTube ya está en Testimonios" : "No se ha podido publicar" };
  await u.admin.from("testimonial_uploads").update({ status: "publicado", name, title, video_id: v.id }).eq("id", id);
  revalidatePath("/testimonios");
  return { ok: true };
}
