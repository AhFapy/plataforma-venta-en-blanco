import "server-only";

/** El panel transcribe y puntúa la voz (tiene las claves). Contesta al momento y sigue por detrás; repetirlo no hace daño. */
export async function pedirCorreccion(id: string) {
  try {
    await fetch("https://panel.trudsales.com/api/examen/voz", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }), signal: AbortSignal.timeout(8000),
    });
  } catch (e) { console.error("examen: no se ha podido pedir la corrección", e); }
}
