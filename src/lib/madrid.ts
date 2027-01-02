// datetime-local llega sin zona: se interpreta como hora de España
export function madridToUtc(local: string) {
  const asUtc = new Date(local + ":00Z");
  const madrid = new Date(asUtc.toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  const utc = new Date(asUtc.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(asUtc.getTime() - (madrid.getTime() - utc.getTime())).toISOString();
}
