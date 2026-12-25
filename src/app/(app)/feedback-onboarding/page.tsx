import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { FeedbackForm } from "./Form";

export const metadata = { title: "Tu llamada con Javi" };

export default async function FeedbackOnboarding() {
  const { supabase, user } = await requireMember();
  const { data } = await supabase.from("onboarding_feedback").select("user_id").eq("user_id", user.id).maybeSingle();
  return (
    <div className="fade-in max-w-2xl">
      <PageHeader title="Tu llamada" emphasis="con Javi." />
      {data ? <p className="text-lg">Ya nos has contestado. Gracias.</p> : <FeedbackForm />}
    </div>
  );
}
