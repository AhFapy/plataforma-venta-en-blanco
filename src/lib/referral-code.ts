import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_URL, type PayLink, type ReferralInfo, type SellerStatus } from "./referidos";

/** Lo que necesita el alumno para referir: su enlace, si está admitido para vender y, si lo está, los enlaces de pago. */
export const getReferralInfo = cache(async (supabase: SupabaseClient, userId: string): Promise<ReferralInfo | null> => {
  const [{ data: codes }, { data: seller }, { data: links }] = await Promise.all([
    supabase.rpc("my_referral_code"),
    supabase.from("referral_sellers").select("status,note").eq("user_id", userId).maybeSingle(),
    supabase.from("referral_pay_links").select("id,label,url").eq("active", true).order("position"),
  ]);
  const mine = (codes as { code: string; clicks: number }[] | null)?.[0];
  if (!mine) return null;
  const status = (seller?.status as SellerStatus | undefined) ?? null;
  return {
    url: `${PUBLIC_URL}/r/${mine.code}`, clicks: mine.clicks, seller: status, note: (seller?.note as string | null) ?? null,
    // El equipo puede leerlos siempre; aquí solo se enseñan a quien está admitido
    links: status === "aceptado" ? ((links ?? []) as Pick<PayLink, "id" | "label" | "url">[]) : [],
  };
});
