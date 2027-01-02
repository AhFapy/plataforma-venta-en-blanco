"use server";

import { revalidatePath } from "next/cache";
import { requireCsm } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { uploadStory, winStory, WIN_SELECT, type Win } from "@/lib/wins";

type R = { ok?: boolean; error?: string };

async function team() {
  const { supabase, profile } = await requireCsm();
  const { data } = await supabase.rpc("can_upload_testimonials");
  return data ? { admin: createAdminClient(), id: profile.id } : null;
}

const done = (): R => { revalidatePath("/seguimiento", "layout"); return { ok: true }; };

export async function approveWin(postId: string): Promise<R> {
  const t = await team();
  if (!t) return { error: "No autorizado" };
  const { data: hook } = await t.admin.from("app_settings").select("value").eq("key", "wins_make").maybeSingle();
  if (!hook?.value) return { error: "Falta conectar @ventaenblanco. Mientras, descarga la imagen y súbela a mano" };
  const { data: post } = await t.admin.from("posts").select(WIN_SELECT).eq("id", postId).maybeSingle();
  if (!post) return { error: "Ese win ya no existe" };

  const key = crypto.randomUUID(), now = new Date().toISOString();
  // Con «pendiente» en el filtro, dos aprobaciones a la vez no lo publican dos veces
  const { data: mine } = await t.admin.from("win_stories").update({ status: "publicando", send_key: key, sent_at: now, decided_by: t.id, decided_at: now, error: null }).eq("post_id", postId).eq("status", "pendiente").select("post_id");
  if (!mine?.length) return { error: "Este win ya lo ha revisado otra persona" };
  const back = async (error: string): Promise<R> => {
    await t.admin.from("win_stories").update({ status: "pendiente", send_key: null }).eq("post_id", postId).eq("send_key", key);
    return { error };
  };
  try {
    const up = await uploadStory(t.admin, postId, await winStory(post as unknown as Win));
    if (!up) return back("No se ha podido preparar la imagen");
    await t.admin.from("win_stories").update({ image_path: up.file }).eq("post_id", postId);
    const r = await fetch(hook.value, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: postId, key, image: up.url }), signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return back("Make no responde. Prueba en un minuto");
  } catch (e) {
    console.error("win", postId, e);
    return back("No se ha podido publicar. Prueba en un minuto");
  }
  return done();
}

export async function rejectWin(postId: string): Promise<R> {
  const t = await team();
  if (!t) return { error: "No autorizado" };
  const { error } = await t.admin.from("win_stories").update({ status: "rechazada", decided_by: t.id, decided_at: new Date().toISOString(), error: null }).eq("post_id", postId).eq("status", "pendiente");
  return error ? { error: "No se ha podido rechazar" } : done();
}

/** Si Make se queda colgado, se puede volver a aprobar. La llave vieja deja de valer. */
export async function resetWin(postId: string): Promise<R> {
  const t = await team();
  if (!t) return { error: "No autorizado" };
  const { error } = await t.admin.from("win_stories").update({ status: "pendiente", send_key: null }).eq("post_id", postId).eq("status", "publicando").lt("sent_at", new Date(Date.now() - 10 * 60_000).toISOString());
  return error ? { error: "No se ha podido" } : done();
}
