"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, MessageSquare, Mic, MicOff, MonitorUp, MonitorX, PhoneOff, Send, Settings2, Video, VideoOff, X } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { useCall } from "@/components/salas/SalasProvider";
import type { Call, CallState, Role, Room } from "@/components/salas/call";

const ROLES: [Role, string][] = [["closer", "Closer"], ["cliente", "Cliente"], ["observador", "Observador"]];

export function Salas({ name, avatar }: { name: string; avatar: string | null }) {
  const c = useCall();
  const call = c?.call;
  const inside = c?.s.status === "dentro";
  useEffect(() => {
    if (!call) return;
    void call.refresh();
    if (inside) return; // dentro ya se refresca con el latido
    const t = setInterval(() => { if (document.visibilityState === "visible") void call.refresh(); }, 5000);
    return () => clearInterval(t);
  }, [call, inside]);

  if (!c || !call) return <PageHeader title="Salas" emphasis="de roleplay." />;
  const { s } = c;
  const here = s.rooms?.find((r) => r.id === s.roomId);
  return (
    <div className="fade-in">
      {inside ? <Stage call={call} s={s} title={here?.name ?? "Sala"} name={name} avatar={avatar} /> : <PageHeader title="Salas" emphasis="de roleplay." />}
      {!inside && s.notice && <Notice text={s.notice} onClose={() => call.clearNotice()} />}
      {inside && <h2 className="label mt-10 mb-3">Otras salas</h2>}
      {!s.rooms ? <p className="text-ink-muted">Cargando salas…</p> : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {s.rooms.filter((r) => !inside || r.id !== s.roomId).map((r) => <RoomCard key={r.id} r={r} busy={s.status === "entrando"} joining={s.status === "entrando" && s.roomId === r.id} onJoin={() => void call.join(r.id)} move={inside} />)}
        </div>
      )}
    </div>
  );
}

function RoomCard({ r, busy, joining, move, onJoin }: { r: Room; busy: boolean; joining: boolean; move: boolean; onJoin: () => void }) {
  const full = r.people.length >= r.capacity;
  return (
    <section className="feed-card p-5 flex flex-col gap-4 min-h-[190px]">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold text-[18px] tracking-[-0.02em]">{r.name}</h3>
        <span className="text-sm text-ink-muted tabular-nums">{r.people.length} de {r.capacity}</span>
      </div>
      <div className="flex-1">
        {r.people.length === 0 ? <p className="text-sm text-ink-faint">Vacía</p> : (
          <ul className="space-y-2">
            {r.people.map((p) => <li key={p.conn} className="flex items-center gap-2.5 text-[15px] min-w-0"><Avatar name={p.name} url={p.avatar} size={28} /><span className="truncate">{p.name || "Miembro"}</span></li>)}
          </ul>
        )}
      </div>
      <button onClick={onJoin} disabled={full || busy} className={`btn justify-center ${r.people.length && !full ? "btn-brand" : "btn-ghost"}`}>{joining ? "Entrando…" : full ? "Llena" : move ? "Cambiar a esta" : "Entrar"}</button>
    </section>
  );
}

function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-[14px] bg-accent-soft text-ink px-4 py-3 text-[15px]">
      {text}<button onClick={onClose} aria-label="Cerrar aviso" className="cursor-pointer mt-0.5"><X size={17} /></button>
    </div>
  );
}

type Tile = { key: string; name: string; avatar: string | null; stream: MediaStream | null; screen: boolean; mirror: boolean; mic: boolean; speaking: boolean; role: Role | null; link: "conectando" | "ok" | "cortado" };

function Stage({ call, s, title, name, avatar }: { call: Call; s: CallState; title: string; name: string; avatar: string | null }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [panel, setPanel] = useState<"chat" | "ajustes" | null>(null);
  const [read, setRead] = useState(0);
  const last = s.chat.at(-1)?.id ?? 0;
  useEffect(() => { if (panel === "chat") setRead(last); }, [panel, last]);
  const unread = s.chat.filter((m) => !m.mine && m.id > read).length;
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(!!navigator.mediaDevices?.getDisplayMedia), []);

  const people: Tile[] = [
    { key: "yo", name: `${name} (tú)`, avatar, stream: s.cam ? s.camStream : null, screen: false, mirror: true, mic: s.mic, speaking: s.speaking && s.mic, role: s.role, link: "ok" },
    ...s.peers.map((p): Tile => ({ key: p.conn, name: p.name || "Miembro", avatar: p.avatar, stream: p.cam ? p.video : null, screen: false, mirror: false, mic: p.mic, speaking: p.speaking && p.mic, role: p.role, link: p.link })),
  ];
  const screens: Tile[] = [
    ...s.peers.filter((p) => p.screen).map((p): Tile => ({ key: `${p.conn}-pantalla`, name: `Pantalla de ${p.name || "Miembro"}`, avatar: null, stream: p.display, screen: true, mirror: false, mic: true, speaking: false, role: null, link: p.link })),
    ...(s.screen ? [{ key: "yo-pantalla", name: "Tu pantalla", avatar: null, stream: s.screenStream, screen: true, mirror: false, mic: true, speaking: false, role: null, link: "ok" as const }] : []),
  ];
  const tiles = [...screens, ...people];
  const big = tiles.find((t) => t.key === picked) ?? screens[0] ?? null;
  const rest = tiles.filter((t) => t !== big);
  const pick = (k: string) => setPicked((p) => (p === k ? null : k));
  const cols = rest.length <= 1 ? "" : rest.length <= 4 ? "sm:grid-cols-2" : "grid-cols-2 lg:grid-cols-3";

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold tracking-[-0.03em]">{title}</h1>
        <div role="group" aria-label="Tu papel" className="flex rounded-full bg-bg-badge p-1">
          {ROLES.map(([k, l]) => <button key={k} aria-pressed={s.role === k} onClick={() => call.setRole(s.role === k ? null : k)} className={`rounded-full px-3.5 py-1.5 text-sm cursor-pointer ${s.role === k ? "bg-ink text-bg" : "text-ink-muted hover:text-ink"}`}>{l}</button>)}
        </div>
      </div>
      {s.notice && <Notice text={s.notice} onClose={() => call.clearNotice()} />}
      <div className="rounded-[24px] bg-[#06120c] text-[#f5f4ef] p-2.5 sm:p-4">
        <div className={panel ? "grid lg:grid-cols-[1fr_300px] gap-3" : ""}>
          <div className="min-w-0">
            {big ? (
              <div className="space-y-2.5">
                <TileView t={big} big onPick={() => pick(big.key)} />
                <div className="flex gap-2.5 overflow-x-auto scrollbar-none">{rest.map((t) => <div key={t.key} className="w-40 sm:w-48 shrink-0"><TileView t={t} onPick={() => pick(t.key)} /></div>)}</div>
              </div>
            ) : (
              <div className={`grid gap-2.5 ${cols}`}>{rest.map((t) => <TileView key={t.key} t={t} onPick={() => pick(t.key)} alone={rest.length === 1} />)}</div>
            )}
            {s.peers.length === 0 && <p className="text-center text-sm text-[#a4a8a4] pt-4">Estás solo en la sala. Quien entre aparecerá aquí.</p>}
          </div>
          {panel === "chat" && <Chat call={call} s={s} />}
          {panel === "ajustes" && <Devices call={call} s={s} />}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-3 pt-4 pb-1">
          <Ctl on={s.mic} label={s.mic ? "Silenciar" : "Activar micrófono"} onClick={() => void call.toggleMic()}>{s.mic ? <Mic size={20} /> : <MicOff size={20} />}</Ctl>
          <Ctl on={s.cam} label={s.cam ? "Apagar cámara" : "Encender cámara"} onClick={() => void call.toggleCam()}>{s.cam ? <Video size={20} /> : <VideoOff size={20} />}</Ctl>
          {canShare && <Ctl on={!s.screen} label={s.screen ? "Dejar de compartir" : "Compartir pantalla"} onClick={() => void call.toggleScreen()}>{s.screen ? <MonitorX size={20} /> : <MonitorUp size={20} />}</Ctl>}
          <Ctl on={panel !== "chat"} label="Chat" onClick={() => setPanel(panel === "chat" ? null : "chat")}>
            <MessageSquare size={20} />
            {unread > 0 && panel !== "chat" && <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-accent text-on-accent text-[11px] font-semibold grid place-items-center">{unread}</span>}
          </Ctl>
          <Ctl on={panel !== "ajustes"} label="Micrófono y cámara" onClick={() => { void call.listDevices(); setPanel(panel === "ajustes" ? null : "ajustes"); }}><Settings2 size={20} /></Ctl>
          <button onClick={() => void call.leave()} aria-label="Salir" className="flex items-center justify-center gap-2 h-12 w-12 sm:w-auto sm:px-5 rounded-full bg-[#c8372d] text-white text-sm font-medium cursor-pointer"><PhoneOff size={18} /> <span className="hidden sm:inline">Salir</span></button>
        </div>
      </div>
    </section>
  );
}

function Ctl({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-label={label} title={label} className={`relative grid place-items-center w-12 h-12 rounded-full cursor-pointer transition-colors ${on ? "bg-white/12 hover:bg-white/20" : "bg-[#f5f4ef] text-black"}`}>{children}</button>;
}

function TileView({ t, big = false, alone = false, onPick }: { t: Tile; big?: boolean; alone?: boolean; onPick: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = ref.current; if (v && v.srcObject !== t.stream) { v.srcObject = t.stream; if (t.stream) v.play().catch(() => {}); } }, [t.stream]);
  return (
    <div className={`relative overflow-hidden rounded-[16px] bg-[#13261b] ${big ? "aspect-video max-h-[68vh] w-full" : alone ? "aspect-video max-h-[56vh] w-full" : "aspect-video"}`}>
      {/* El audio va aparte (SalasProvider), así sigue sonando fuera de esta página */}
      {t.stream && <video ref={ref} autoPlay playsInline muted className={`absolute inset-0 w-full h-full ${t.screen ? "object-contain bg-black" : "object-cover"} ${t.mirror ? "-scale-x-100" : ""}`} />}
      {!t.stream && <div className={`absolute inset-0 grid place-items-center ${big || alone ? "" : "pb-7"}`}><Avatar name={t.name} url={t.avatar} size={big || alone ? 96 : 48} /></div>}
      {t.link !== "ok" && <div className="absolute inset-0 grid place-items-center bg-black/55 px-3 text-center text-sm">{t.link === "conectando" ? "Conectando…" : "No conecta. Seguimos intentándolo."}</div>}
      <button onClick={onPick} aria-label={`${big ? "Reducir" : "Ampliar"}: ${t.name}`} className={`absolute inset-0 rounded-[16px] cursor-pointer ${t.speaking ? "ring-[3px] ring-inset ring-accent" : ""}`} />
      <div className="pointer-events-none absolute left-2 right-2 bottom-2 flex items-center gap-1.5 text-[13px]">
        <span className="flex items-center gap-1.5 min-w-0 rounded-full bg-black/60 px-2.5 py-1">{!t.mic && <MicOff size={13} className="shrink-0" />}<span className="truncate">{t.name}</span></span>
        {t.role && <span className="shrink-0 rounded-full bg-accent text-on-accent font-medium px-2.5 py-1">{ROLES.find(([k]) => k === t.role)?.[1]}</span>}
      </div>
      {t.screen && big && <button onClick={() => { const v = ref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null; if (v?.requestFullscreen) void v.requestFullscreen(); else v?.webkitEnterFullscreen?.(); }} aria-label="Pantalla completa" className="absolute top-2 right-2 grid place-items-center w-10 h-10 rounded-full bg-black/60 cursor-pointer"><Maximize2 size={17} /></button>}
    </div>
  );
}

function Chat({ call, s }: { call: Call; s: CallState }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [s.chat.length]);
  return (
    <div className="flex flex-col h-[340px] lg:h-auto lg:min-h-[340px] rounded-[16px] bg-white/6 p-3">
      <div ref={box} className="flex-1 basis-0 overflow-y-auto space-y-2.5 pr-1">
        {s.chat.length === 0 && <p className="text-sm text-[#a4a8a4]">Los mensajes se borran al salir de la sala.</p>}
        {s.chat.map((m) => <div key={m.id} className="text-[15px]"><p className="text-xs text-[#a4a8a4]">{m.name}</p><p className="whitespace-pre-line break-words">{m.text}</p></div>)}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); call.chat(text); setText(""); }} className="flex gap-2 pt-3">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Mensaje" placeholder="Escribe a la sala" className="flex-1 min-w-0 rounded-full bg-white/10 px-4 py-2.5 text-[16px] sm:text-[15px] outline-none focus:ring-2 focus:ring-accent placeholder:text-[#a4a8a4]" />
        <button aria-label="Enviar" className="grid place-items-center w-11 h-11 shrink-0 rounded-full bg-accent text-on-accent cursor-pointer"><Send size={17} /></button>
      </form>
    </div>
  );
}

function Devices({ call, s }: { call: Call; s: CallState }) {
  const sel = "w-full rounded-[12px] bg-[#13261b] border border-white/15 px-3 py-2.5 text-[15px]";
  return (
    <div className="rounded-[16px] bg-white/6 p-4 space-y-4 text-sm">
      <label className="block space-y-1.5"><span>Micrófono</span>
        <select className={sel} value={s.micId} onChange={(e) => void call.pickMic(e.target.value)}><option value="">Por defecto</option>{s.mics.filter((d) => d.deviceId !== "default").map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Micrófono ${i + 1}`}</option>)}</select>
      </label>
      <label className="block space-y-1.5"><span>Cámara</span>
        <select className={sel} value={s.camId} onChange={(e) => void call.pickCam(e.target.value)}><option value="">Por defecto</option>{s.cams.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Cámara ${i + 1}`}</option>)}</select>
      </label>
    </div>
  );
}
