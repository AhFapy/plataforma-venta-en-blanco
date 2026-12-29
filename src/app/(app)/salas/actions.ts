"use server";

import { requireMember } from "@/lib/auth";

export type IceServer = { urls: string | string[]; username?: string; credential?: string };
const STUN: IceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];

/** Servidores de conexión. Con las claves TURN de Cloudflare también conectan redes que bloquean el directo (4G, oficinas). */
export async function iceServers(): Promise<IceServer[]> {
  const { supabase } = await requireMember();
  const { data: open } = await supabase.rpc("salas_open");
  const id = process.env.CLOUDFLARE_TURN_KEY_ID, token = process.env.CLOUDFLARE_TURN_API_TOKEN;
  if (!open || !id || !token) return STUN;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(4000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 6 * 3600 }),
    });
    if (!r.ok) throw new Error(`TURN ${r.status}`);
    const j = (await r.json()) as { iceServers: IceServer | IceServer[] };
    // Los navegadores bloquean el puerto 53 y solo retrasa la conexión
    return [j.iceServers].flat().map((s) => ({ ...s, urls: [s.urls].flat().filter((u) => !/:53(\?|$)/.test(u)) }));
  } catch (e) {
    console.error("salas: sin TURN", e);
    return STUN;
  }
}
