import { BadgesRow } from "@/components/BadgesRow";
import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { ProfileForm } from "@/components/ProfileForm";
import { AvatarUpload } from "./AvatarUpload";
import Link from "next/link";
import { when } from "@/components/RulesBadge";
import { ThemePicker } from "@/components/ThemePicker";

export const metadata = { title: "Mi perfil" };

export default async function MyProfile() {
  const { supabase, profile } = await requireMember();
  const { data: rules } = await supabase.from("rules_acceptances").select("accepted_at").eq("user_id", profile.id).maybeSingle();
  return (
    <div className="fade-in max-w-2xl">
      <PageHeader title="Tu" emphasis="perfil." />
      <AvatarUpload name={profile.full_name} url={profile.avatar_url} />
      <p className="text-sm text-ink-muted mt-6">Email de acceso: <b className="text-ink">{profile.email}</b></p>
      <section className="feed-card mt-8 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Las normas de la casa</p>
          {rules?.accepted_at && <p className="text-sm text-brand">Las aceptaste el {when(rules.accepted_at)}</p>}
        </div>
        <Link href="/normas" className="btn btn-ghost !py-2">Ver normas</Link>
      </section>
      <section className="mt-8 mb-10 space-y-3">
        <p className="label">Color de la plataforma</p>
        <ThemePicker />
      </section>
      <div className="mb-10"><BadgesRow userId={profile.id} /></div>
      <ProfileForm profile={profile} submitLabel="Guardar cambios" />
    </div>
  );
}
