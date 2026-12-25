import { requireMember } from "@/lib/auth";
import { getReferralInfo } from "@/lib/referral-code";
import { ReferralCard } from "@/components/ReferralModal";

export async function ReferidosCard() {
  const { supabase, profile } = await requireMember();
  const info = await getReferralInfo(supabase, profile.id);
  return info ? <ReferralCard info={info} /> : null;
}
