"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Video } from "lucide-react";

/** Cámara encendida mientras dura el examen. Solo se ve en la pantalla de quien se examina: no se graba ni se envía. */
export function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ask = useCallback(async () => {
    setError(null);
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } } }));
    } catch {
      setError("No podemos usar tu cámara. Dale permiso en los ajustes de la página, cierra otras aplicaciones que la estén usando y vuelve a pulsar.");
    }
  }, []);
  useEffect(() => {
    const t = stream?.getVideoTracks()[0];
    if (!stream || !t) return;
    const sync = () => setLive(t.readyState === "live" && !t.muted);
    sync();
    const evs = ["ended", "mute", "unmute"] as const;
    evs.forEach((e) => t.addEventListener(e, sync));
    return () => { evs.forEach((e) => t.removeEventListener(e, sync)); stream.getTracks().forEach((x) => x.stop()); setLive(false); };
  }, [stream]);
  return { stream, live, error, ask };
}

export function CameraView({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream; }, [stream]);
  return <video ref={ref} autoPlay muted playsInline aria-label="Tu cámara" className="h-11 w-[60px] rounded-[10px] object-cover bg-bg-badge -scale-x-100" />;
}

export function CameraGate({ running, error, ask }: { running: boolean; error: string | null; ask: () => void }) {
  return (
    <div className="fixed inset-0 z-[5] bg-bg grid place-items-center px-4">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-[32px] sm:text-[40px] leading-[1.05] font-semibold tracking-[-0.035em]">{running ? "Se ha apagado la cámara" : "Enciende la cámara"}</h1>
        <p className="text-[17px] text-ink-muted">{running ? "Vuelve a encenderla para seguir. El reloj no para." : "Tiene que estar encendida hasta que termines. Solo te ves tú: no se graba."}</p>
        <button type="button" className="btn btn-dark min-h-11" onClick={ask}><Video size={16} /> Activar la cámara</button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
