import { notFound } from "next/navigation";
import { requireCsm } from "@/lib/auth";
import type { ExamResult, ExamView } from "@/lib/examen";
import { Exam } from "./Exam";
import { Result } from "./Result";

export const metadata = { title: "Examen" };
export const dynamic = "force-dynamic";

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireCsm();
  const { data } = await supabase.rpc("exam_state", { p_id: id });
  const view = data as ExamView | null;
  if (!view) notFound();
  if (view.status === "en_curso") return <Exam first={view} userId={profile.id} />;
  const { data: r } = await supabase.rpc("exam_result", { p_id: id });
  return <Result first={r as ExamResult} />;
}
