import { requireCsm } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { mondayOf, type Overview, type Weekly } from "@/lib/followup";
import { Sheet, type SheetRow } from "./Sheet";

export const metadata = { title: "Hoja de seguimiento" };

export default async function SheetPage({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const sp = await searchParams;
  const week = mondayOf(sp.semana);
  const { supabase } = await requireCsm();
  const [{ data: ov }, { data: fx }, { data: wk }] = await Promise.all([
    supabase.rpc("followup_overview"),
    supabase.from("followups").select("user_id,phase,track,goals_3m,needs,city"),
    supabase.from("csm_weekly").select("*").eq("week_start", week),
  ]);
  const extra = new Map((fx ?? []).map((f) => [f.user_id as string, f]));
  const weekly = new Map(((wk ?? []) as Weekly[]).map((w) => [w.user_id, w]));
  const rows: SheetRow[] = ((ov ?? []) as Overview[])
    .filter((o) => o.status === "activo")
    .map((o) => {
      const e = extra.get(o.user_id);
      const w = weekly.get(o.user_id);
      return {
        id: o.user_id, name: o.full_name || o.email || "—", avatar: o.avatar_url, phone: o.phone, month: o.month,
        atRisk: o.at_risk, progress: o.progress_pct, projects: o.active_projects, revenue: Number(o.revenue) || 0,
        phase: (e?.phase as number) ?? 1, track: (e?.track as string | null) ?? null,
        goal: (e?.goals_3m as string | null) ?? "", needs: (e?.needs as string | null) ?? "", city: (e?.city as string | null) ?? "",
        contacted: w?.contacted ?? false, contactedAt: w?.contacted_at ?? null, reply: w?.reply ?? "",
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <div className="space-y-6">
      <PageHeader title="Hoja de" emphasis="seguimiento." />
      <Sheet key={week} rows={rows} week={week} />
    </div>
  );
}
