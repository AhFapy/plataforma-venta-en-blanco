import { NORMAS } from "@/lib/normas";

export function RulesList() {
  return (
    <ol className="divide-y divide-line">
      {NORMAS.map((n, i) => (
        <li key={n.title} className="flex gap-4 py-4 first:pt-0 last:pb-0">
          <span className="em text-[26px] leading-none w-5 shrink-0" aria-hidden>{i + 1}</span>
          <div>
            <p className="font-semibold leading-snug">{n.title}</p>
            <p className="mt-0.5 text-[15px] text-ink-muted">{n.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
