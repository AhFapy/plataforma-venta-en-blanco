// Referidos. Los porcentajes se calculan siempre sobre lo cobrado, no sobre el precio.
export const PCT = { agenda: 10, cierre: 20 } as const;
export type Mode = keyof typeof PCT;
export type RefStatus = "registrado" | "agendado" | "cerrado" | "perdido";
export type Referral = {
  id: string; user_id: string; name: string; phone: string; mode: Mode; status: RefStatus;
  ready_at: string | null; collected_cents: number; paid_cents: number; created_at: string;
};

export const STATUS: Record<RefStatus, string> = { registrado: "Apuntado", agendado: "Llamada agendada", cerrado: "Venta cerrada", perdido: "No ha salido" };

/** Agenda del equipo (calendario "Admisión - Venta en Blanco" de GHL). */
export const AGENDA_URL = "https://api.leadconnectorhq.com/widget/bookings/admision-venta-en-blanco";
export const PUBLIC_URL = "https://alumnos.trudsales.com";

/** El código viaja en utm_source: así se ve de quién viene la agenda en GHL y en el panel. */
export function agendaUrl(code?: string) {
  if (!code) return AGENDA_URL;
  return `${AGENDA_URL}?${new URLSearchParams({ utm_source: code, utm_medium: "referido", utm_campaign: "referidos-alumnos" })}`;
}

export const commission = (r: Pick<Referral, "mode" | "collected_cents">) => Math.round((r.collected_cents * PCT[r.mode]) / 100);
export const euros = (cents: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
