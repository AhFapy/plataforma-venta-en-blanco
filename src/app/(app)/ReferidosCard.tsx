import { requireMember } from "@/lib/auth";
import { getReferralUrl } from "@/lib/referral-code";
import { ReferralCard } from "@/components/ReferralModal";

export async function ReferidosCard() {
  const { supabase } = await requireMember();
  const url = await getReferralUrl(supabase);
  return url ? <ReferralCard url={url} /> : null;
}
