import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_URL } from "./referidos";

/** Enlace propio del alumno (se crea la primera vez). Una sola consulta por petición. */
export const getReferralUrl = cache(async (supabase: SupabaseClient): Promise<string | null> => {
  const { data } = await supabase.rpc("my_referral_code");
  const code = (data as { code: string }[] | null)?.[0]?.code;
  return code ? `${PUBLIC_URL}/r/${code}` : null;
});
