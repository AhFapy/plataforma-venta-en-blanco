import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

/** «Rocío - 3.450€ en su primer mes formándose.», como los de siempre en el canal. */
export const ytTitle = (name: string, title: string) => `${name.trim()} - ${title.trim().replace(/ €/g, "€").replace(/\.$/, "")}.`.replace(/[<>]/g, "").slice(0, 100);

export const YT_DESCRIPTION = `Testimonio de Venta en Blanco, la formación en ventas de Trud Sales.

Conviértete en caso de éxito 👉 https://app.trudsales.com/step1?utm_source=youtube&utm_medium=video&utm_campaign=testimonios`;

/** Lo pone el primero en Testimonios y en las landings, y cierra la subida. */
export async function finishTestimonial(admin: Admin, up: { id: string; name: string; title: string; start_s: number; end_s: number }, yt: string) {
  const { data: first } = await admin.from("video_testimonials").select("position").order("position").limit(1).maybeSingle();
  const s = Math.round(Number(up.end_s) - Number(up.start_s));
  const { data: v, error } = await admin.from("video_testimonials")
    .insert({ name: up.name, title: up.title, youtube_id: yt, duration: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, position: (first?.position ?? 1) - 1, landings: true }).select("id").single();
  if (error) return error.code === "23505" ? "Ese vídeo de YouTube ya está en Testimonios" : "No se ha podido publicar";
  await admin.from("testimonial_uploads").update({ status: "publicado", name: up.name, title: up.title, video_id: v.id, error: null, send_key: null }).eq("id", up.id);
  return null;
}
