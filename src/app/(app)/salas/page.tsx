import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { Salas } from "./Salas";

export const metadata = { title: "Salas" };

export default async function SalasPage() {
  const { supabase, profile } = await requireMember();
  const { data: open } = await supabase.rpc("salas_open");
  if (!open) redirect("/");
  return <Salas name={profile.full_name || "Tú"} avatar={profile.avatar_url} />;
}
