import Link from "next/link";
import { ArrowRight, Gift } from "lucide-react";

export function ReferidosCard() {
  return (
    <Link href="/referidos" className="feed-card p-4 flex items-center gap-3 hover:border-brand transition-colors">
      <span className="grid place-items-center w-10 h-10 rounded-full bg-accent text-on-accent shrink-0"><Gift size={19} /></span>
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">Trae a un amigo</span>
        <span className="block text-sm text-ink-muted">Llévate el 10 %, o el 20 % si lo cierras tú</span>
      </span>
      <ArrowRight size={16} className="text-brand shrink-0" />
    </Link>
  );
}
