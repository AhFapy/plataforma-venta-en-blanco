"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ExamItem, ExamView } from "@/lib/examen";
import { examVoice } from "../actions";

const MAX = 60;

type Recog = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** Lo que va entendiendo el navegador. Solo se usa si falla el servicio que transcribe la grabación. */
function listen() {
  const w = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!C) return async () => null;
  let text = "", live = true, done = () => {};
  const ended = new Promise<void>((r) => { done = r; });
  try {
    const r = new C();
    r.lang = "es-ES"; r.continuous = true; r.interimResults = false;
    r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += ` ${e.results[i][0].transcript}`; };
    r.onend = () => { live = false; done(); };
    r.onerror = () => {};
    r.start();
    return async () => {
      if (live) { r.stop(); await Promise.race([ended, new Promise((x) => setTimeout(x, 1500))]); }
      return text.trim() || null;
    };
  } catch { return async () => null; }
}

export function useMic() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ask = useCallback(async () => {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      setStream(s);
      return s;
    } catch {
      setError("El navegador no nos deja usar el micrófono. Dale permiso en los ajustes de la página y vuelve a pulsar.");
      return null;
    }
  }, []);
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  return { stream, ready: !!stream, error, ask };
}

/** Lee la objeción: con la grabación si la hay; si no, con la voz del dispositivo. */
function play(item: ExamItem) {
  return new Promise<void>((done) => {
    const words = (item.objection ?? "").split(/\s+/).length;
    // Si el dispositivo no avisa de que ha terminado, no se queda colgado
    const guard = setTimeout(done, 4000 + words * 700);
    const end = () => { clearTimeout(guard); done(); };
    if (item.audio_url) {
      const a = new Audio(item.audio_url);
      a.onended = end; a.onerror = end;
      a.play().catch(end);
      return;
    }
    const s = window.speechSynthesis;
    if (!s) return end();
    s.cancel();
    const u = new SpeechSynthesisUtterance(item.objection);
    const voices = s.getVoices().filter((x) => x.lang.toLowerCase().startsWith("es"));
    u.lang = "es-ES";
    u.voice = voices.find((x) => x.lang === "es-ES" && /google|natural|premium|enhanced|mejorad/i.test(x.name)) ?? voices.find((x) => x.lang === "es-ES") ?? voices[0] ?? null;
    u.onend = end; u.onerror = end;
    s.speak(u);
  });
}

type Phase = "listo" | "suena" | "cuenta" | "graba" | "sube" | "falla";

export function Voice({ v, item, userId, stream, askMic, out, apply }: { v: ExamView; item: ExamItem; userId: string; stream: MediaStream | null; askMic: () => Promise<MediaStream | null>; out: boolean; apply: (r: { data?: ExamView; error?: string }) => boolean }) {
  const [phase, setPhase] = useState<Phase>("listo");
  const [count, setCount] = useState(3);
  const [secs, setSecs] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const clip = useRef<{ blob: Blob | null; secs: number; heard?: string | null; path?: string }>({ blob: null, secs: 0 });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; window.speechSynthesis?.cancel(); if (rec.current?.state === "recording") rec.current.stop(); }; }, []);

  const send = useCallback(async () => {
    setPhase("sube");
    try {
      const { blob } = clip.current;
      if (blob && !clip.current.path) {
        const type = blob.type.split(";")[0] || "audio/webm";
        const path = `${userId}/${v.id}/${v.idx}-${Date.now()}.${type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm"}`;
        const { error } = await createClient().storage.from("examen").upload(path, blob, { contentType: type });
        if (error) throw error;
        clip.current.path = path;
      }
      if (!apply(await examVoice(v.id, v.idx, clip.current.path ?? null, clip.current.secs, clip.current.heard ?? null))) setPhase("falla");
    } catch { setPhase("falla"); }
  }, [apply, userId, v.id, v.idx]);

  // Sin tiempo y sin estar grabando: esta se queda en blanco
  useEffect(() => { if (out && phase === "listo") void send(); }, [out, phase, send]);

  useEffect(() => {
    if (phase !== "graba") return;
    const t0 = Date.now();
    const t = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      setSecs(Math.floor(s));
      if (s >= MAX && rec.current?.state === "recording") rec.current.stop();
    }, 200);
    return () => clearInterval(t);
  }, [phase]);

  async function go() {
    // Tras recargar la página hay que volver a pedir el micrófono
    const s = stream ?? (await askMic());
    if (!s) return;
    setPhase("suena");
    await play(item);
    if (!alive.current) return;
    setPhase("cuenta");
    for (let n = 3; n > 0; n--) { setCount(n); await new Promise((r) => setTimeout(r, 1000)); if (!alive.current) return; }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(s, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined);
    const chunks: Blob[] = [];
    const t0 = Date.now();
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = async () => {
      if (!alive.current) return;
      const secs = Math.min(MAX, (Date.now() - t0) / 1000);
      setPhase("sube");
      clip.current = { blob: new Blob(chunks, { type: r.mimeType || "audio/webm" }), secs, heard: await heard() };
      void send();
    };
    rec.current = r;
    r.start();
    const heard = listen();
    setSecs(0); setPhase("graba");
  }

  return (
    <section className="fade-in space-y-6">
      <p className="label tabular-nums">Objeción {v.idx + 1} de {v.total}</p>
      <p className="text-[17px] text-ink-muted">{item.context}</p>
      {phase !== "listo" && <blockquote className="fade-in w-fit max-w-[92%] rounded-[20px] rounded-bl-[6px] bg-bg-badge px-5 py-4 text-[21px] leading-[1.35] font-medium">«{item.objection}»</blockquote>}
      <div className="feed-card p-6 grid place-items-center text-center gap-4 min-h-[220px]">
        {phase === "listo" && <button type="button" className="btn btn-dark min-h-11" onClick={go} disabled={out}><Volume2 size={16} /> Escuchar al lead</button>}
        {phase === "suena" && <p className="text-ink-muted inline-flex items-center gap-2"><Volume2 size={18} /> Está hablando…</p>}
        {phase === "cuenta" && <p className="text-[72px] leading-none font-semibold tabular-nums" aria-live="assertive">{count}</p>}
        {phase === "graba" && (
          <>
            <p className="inline-flex items-center gap-2 font-semibold text-red-700"><Mic size={18} className="animate-pulse" /> Grabando · {secs} s de {MAX}</p>
            <div className="w-full max-w-xs h-1.5 rounded-full bg-bg-badge overflow-hidden"><div className="h-full bg-red-700" style={{ width: `${(secs / MAX) * 100}%` }} /></div>
            <button type="button" className="btn btn-dark min-h-11" onClick={() => rec.current?.state === "recording" && rec.current.stop()} disabled={secs < 1}><Square size={14} /> He terminado</button>
          </>
        )}
        {phase === "sube" && <p className="text-ink-muted">Guardando tu respuesta…</p>}
        {phase === "falla" && <><p className="text-[15px]">No se ha podido guardar. Tu grabación sigue aquí.</p><button type="button" className="btn btn-dark min-h-11" onClick={send}>Reintentar</button></>}
      </div>
    </section>
  );
}
