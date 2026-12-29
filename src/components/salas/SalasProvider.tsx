"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { Call, type CallState } from "./call";

const Ctx = createContext<Call | null>(null);
const idle = () => () => {};
const none = () => null;

export function useCall(): { call: Call; s: CallState } | null {
  const call = useContext(Ctx);
  const s = useSyncExternalStore(call?.subscribe ?? idle, call?.get ?? none, none);
  return call && s ? { call, s } : null;
}

/** Vive en el layout: la llamada sigue mientras el alumno se mueve por la plataforma. */
export function SalasProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [call, setCall] = useState<Call | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const c = new Call();
    setCall(c);
    const bye = () => c.bye(), dev = () => void c.listDevices();
    window.addEventListener("pagehide", bye);
    navigator.mediaDevices?.addEventListener?.("devicechange", dev);
    return () => {
      window.removeEventListener("pagehide", bye);
      navigator.mediaDevices?.removeEventListener?.("devicechange", dev);
      void c.leave(); setCall(null);
    };
  }, [enabled]);
  return <Ctx.Provider value={call}>{children}{call && <Dock />}</Ctx.Provider>;
}

function Dock() {
  const path = usePathname();
  const c = useCall();
  if (!c || c.s.status !== "dentro") return null;
  const { call, s } = c;
  const room = s.rooms?.find((r) => r.id === s.roomId);
  return (
    <>
      {s.peers.map((p) => <span key={p.conn}><Sound stream={p.audio} /><Sound stream={p.displayAudio} /></span>)}
      {path !== "/salas" && (
        <div className="fixed z-50 right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:right-6 lg:bottom-6 flex items-center gap-1.5 rounded-full bg-bg-dark text-[#f5f4ef] pl-5 pr-2 py-2 shadow-xl">
          <Link href="/salas" className="text-sm font-medium pr-2">
            {room?.name} <span className="text-[#a4a8a4] font-normal">· {s.peers.length === 0 ? "solo tú" : `${s.peers.length + 1} dentro`}</span>
          </Link>
          <button onClick={() => void call.toggleMic()} aria-label={s.mic ? "Silenciar" : "Activar micrófono"} className={`grid place-items-center w-10 h-10 rounded-full cursor-pointer ${s.mic ? "bg-white/10" : "bg-white text-black"}`}>{s.mic ? <Mic size={17} /> : <MicOff size={17} />}</button>
          <button onClick={() => void call.leave()} aria-label="Salir de la sala" className="grid place-items-center w-10 h-10 rounded-full bg-[#c8372d] text-white cursor-pointer"><PhoneOff size={17} /></button>
        </div>
      )}
    </>
  );
}

function Sound({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => { const a = ref.current; if (a) { a.srcObject = stream; if (stream) a.play().catch(() => {}); } }, [stream]);
  return <audio ref={ref} autoPlay />;
}
