import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { RulesList } from "@/components/RulesList";

export const metadata = { title: "Normas" };

export default async function Normas() {
  await requireMember();
  return (
    <div className="fade-in max-w-2xl">
      <PageHeader title="Las normas" emphasis="de la casa." />
      <section className="feed-card p-6 sm:p-7"><RulesList /></section>
    </div>
  );
}
