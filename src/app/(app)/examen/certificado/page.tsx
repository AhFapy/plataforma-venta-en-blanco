import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import type { ExamResult } from "@/lib/examen";
import { isCsmRole } from "@/lib/types";
import { CertActions } from "./CertActions";
import { Certificate } from "./Certificate";

export const metadata = { title: "Certificado" };

export default async function Certificado({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const { supabase, profile } = await requireMember();
  const team = isCsmRole(profile.role);
  if (!id && !team) notFound();
  let sample = true;
  let name = profile.full_name ?? "", date = new Date(), code = "VB-0000";
  if (id) {
    const { data } = await supabase.rpc("exam_result", { p_id: id });
    const r = data as ExamResult | null;
    if (!r || r.status !== "apto" || !r.code) notFound();
    name = r.name ?? ""; date = new Date(r.graded_at!); code = r.code;
    sample = team && r.user_id === profile.id;
  }
  return (
    <div className="cert-page fixed inset-0 z-50 overflow-auto bg-bg-badge">
      <CertActions back={id ? `/examen/${id}` : "/seguimiento/examen"} />
      <div className="cert-wrap">
        <Certificate name={name} date={date} code={code} sample={sample} />
      </div>
    </div>
  );
}
