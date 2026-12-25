// Referidos. Los porcentajes se calculan siempre sobre lo cobrado, no sobre el precio.
export const PCT = { agenda: 10, cierre: 20 } as const;
export type Mode = keyof typeof PCT;
export type RefStatus = "registrado" | "agendado" | "cerrado" | "perdido";
export type Referral = {
  id: string; user_id: string; name: string; phone: string; mode: Mode; status: RefStatus;
  ready_at: string | null; touched_at: string; collected_cents: number; paid_cents: number; created_at: string;
};

export type SellerStatus = "pendiente" | "aceptado" | "rechazado";
export type ReferralInfo = { url: string; clicks: number; seller: SellerStatus | null; note: string | null; links: Pick<PayLink, "id" | "label" | "url">[] };
export type PayLink = { id: string; label: string; url: string; position: number; active: boolean };

export const STATUS: Record<RefStatus, string> = { registrado: "Apuntado", agendado: "Llamada agendada", cerrado: "Venta cerrada", perdido: "No ha salido" };

/** VSL de Venta en Blanco, con la agenda del equipo debajo del vídeo. */
export const VSL_URL = "https://app.trudsales.com/step2";
export const PUBLIC_URL = "https://alumnos.trudsales.com";

/** El código viaja en utm_source: así se ve de quién viene el lead en GHL y en el panel. */
export function vslUrl(code?: string) {
  if (!code) return VSL_URL;
  return `${VSL_URL}?${new URLSearchParams({ utm_source: code, utm_medium: "referido", utm_campaign: "referidos-alumnos" })}`;
}

export const commission = (r: Pick<Referral, "mode" | "collected_cents">) => Math.round((r.collected_cents * PCT[r.mode]) / 100);
export const euros = (cents: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
