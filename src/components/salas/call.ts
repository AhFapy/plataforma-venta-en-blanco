import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import { iceServers, type IceServer } from "@/app/(app)/salas/actions";

export type Role = "closer" | "cliente" | "observador";
export type Person = { conn: string; user_id: string; name: string | null; avatar: string | null };
export type Room = { id: string; name: string; capacity: number; people: Person[] };
export type Shared = { mic: boolean; cam: boolean; screen: boolean; role: Role | null };
export type PeerView = Person & Shared & { link: "conectando" | "ok" | "cortado"; speaking: boolean; audio: MediaStream | null; video: MediaStream | null; display: MediaStream | null; displayAudio: MediaStream | null };
export type ChatMsg = { id: number; conn: string; name: string; text: string; mine: boolean };
export type CallState = Shared & {
  status: "fuera" | "entrando" | "dentro"; rooms: Room[] | null; roomId: string | null; me: string; notice: string | null;
  speaking: boolean; camStream: MediaStream | null; screenStream: MediaStream | null; peers: PeerView[]; chat: ChatMsg[];
  mics: MediaDeviceInfo[]; cams: MediaDeviceInfo[]; micId: string; camId: string;
};

type Sig =
  | { t: "hola"; from: string; to?: string; fresh?: boolean }
  | { t: "adios"; from: string }
  | { t: "sdp"; from: string; to: string; sid: string; desc: RTCSessionDescriptionInit }
  | { t: "ice"; from: string; to: string; sid: string; list: RTCIceCandidateInit[] };

type Peer = {
  sid: string; born: number; pc: RTCPeerConnection; dc: RTCDataChannel; tx: RTCRtpTransceiver[];
  shared: Shared; early: RTCIceCandidateInit[]; out: RTCIceCandidateInit[]; timer?: ReturnType<typeof setTimeout>;
  audio: MediaStream | null; video: MediaStream | null; display: MediaStream | null; displayAudio: MediaStream | null;
};

const OFF: Shared = { mic: false, cam: false, screen: false, role: null };
// Orden fijo de pistas en cada conexión: así encender cámara o pantalla no obliga a renegociar
const KINDS = ["audio", "video", "video", "audio"] as const;
const BEAT = 10_000, HEAL = 15_000;

/**
 * Llamada de una sala: cada navegador conecta directo con los demás (máx. 6).
 * Supabase Realtime solo pasa los avisos de conexión. De cada pareja, ofrece siempre el `conn` menor.
 */
export class Call {
  state: CallState = {
    ...OFF, status: "fuera", rooms: null, roomId: null, me: "", notice: null, speaking: false, camStream: null, screenStream: null,
    peers: [], chat: [], mics: [], cams: [], micId: "", camId: "",
  };
  private subs = new Set<() => void>();
  private sb: SupabaseClient = createClient();
  private ch: RealtimeChannel | null = null;
  private live = false;
  private run = 0; // cambia al entrar o salir: invalida lo que quedara a medias
  private ice: IceServer[] = [];
  private peers = new Map<string, Peer>();
  private firstSeen = new Map<string, number>();
  private queue = new Map<string, Promise<void>>();
  private tracks: { mic: MediaStreamTrack | null; cam: MediaStreamTrack | null; screen: MediaStreamTrack | null; screenAudio: MediaStreamTrack | null } = { mic: null, cam: null, screen: null, screenAudio: null };
  private timers: ReturnType<typeof setInterval>[] = [];
  private ctx: AudioContext | null = null;
  private meters = new Map<string, { an: AnalyserNode; src: MediaStreamAudioSourceNode; until: number }>();
  private msgId = 0;
  private token = "";

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  get = () => this.state;
  private set(p: Partial<CallState>) { this.state = { ...this.state, ...p }; this.subs.forEach((f) => f()); }

  /** Rehace la lista visible a partir de la gente sentada y de las conexiones vivas. */
  private sync() {
    const now = Date.now();
    const peers = this.others().map((p): PeerView => {
      const c = this.peers.get(p.conn), st = c?.pc.connectionState;
      const link = st === "connected" ? "ok" : now - (this.firstSeen.get(p.conn) ?? now) > 25_000 ? "cortado" : "conectando";
      return { ...p, ...(c?.shared ?? OFF), link, speaking: (this.meters.get(p.conn)?.until ?? 0) > now, audio: c?.audio ?? null, video: c?.video ?? null, display: c?.display ?? null, displayAudio: c?.displayAudio ?? null };
    });
    this.set({ peers, speaking: (this.meters.get("yo")?.until ?? 0) > now });
  }
  private others() { return this.state.rooms?.find((r) => r.id === this.state.roomId)?.people.filter((p) => p.conn !== this.state.me) ?? []; }

  async refresh() {
    const { data, error } = await this.sb.rpc("salas_state");
    if (error || !data) return;
    this.set({ rooms: data as Room[] });
    if (this.state.status !== "dentro") return;
    const ids = new Set(this.others().map((p) => p.conn));
    ids.forEach((id) => { if (!this.firstSeen.has(id)) this.firstSeen.set(id, Date.now()); });
    for (const id of [...this.peers.keys()]) if (!ids.has(id)) this.drop(id);
    for (const id of [...this.firstSeen.keys()]) if (!ids.has(id)) this.firstSeen.delete(id);
    this.sync();
  }

  async join(roomId: string) {
    if (this.state.status === "entrando" || (this.state.status === "dentro" && this.state.roomId === roomId)) return;
    await this.leave();
    const run = ++this.run, me = crypto.randomUUID();
    this.set({ status: "entrando", roomId, me, notice: null, chat: [], role: null });
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
    let notice: string | null = null;
    try {
      const mic = await this.grab("audio", this.state.micId);
      if (run !== this.run) { mic.stop(); return; }
      this.useMic(mic);
    } catch (e) { if (run !== this.run) return; notice = why(e, "micrófono"); }

    const [{ data, error }, ice, { data: ses }] = await Promise.all([
      this.sb.rpc("sala_join", { p_room: roomId, p_conn: me }),
      iceServers().catch(() => [] as IceServer[]),
      this.sb.auth.getSession(),
    ]);
    if (run !== this.run) { void this.sb.rpc("sala_leave", { p_conn: me }); return; }
    if (error || data !== "ok") {
      await this.leave();
      this.set({ notice: data === "llena" ? "Esa sala se acaba de llenar. Entra en otra." : "No se ha podido entrar en la sala. Prueba otra vez." });
      return this.refresh();
    }
    this.ice = ice;
    this.token = ses.session?.access_token ?? "";
    this.set({ status: "dentro", mic: !!this.tracks.mic, notice });
    void this.listDevices();
    await this.refresh();
    await this.sb.realtime.setAuth();
    if (run !== this.run) return;

    this.ch = this.sb.channel(`sala:${roomId}`, { config: { private: true, broadcast: { self: false } } })
      .on("broadcast", { event: "s" }, ({ payload }) => this.receive(payload as Sig))
      .subscribe((s) => {
        if (run !== this.run) return;
        this.live = s === "SUBSCRIBED";
        if (this.live) this.send({ t: "hola", from: me, fresh: true });
      });
    this.timers = [setInterval(() => void this.beat(run), BEAT), setInterval(() => this.heal(), 4000), setInterval(() => this.listen(), 150)];
  }

  async leave() {
    const { me, status } = this.state;
    if (status === "fuera") return;
    this.run++;
    this.timers.forEach(clearInterval); this.timers = [];
    if (this.live) this.send({ t: "adios", from: me });
    const ch = this.ch; this.ch = null; this.live = false;
    [...this.peers.keys()].forEach((c) => this.drop(c));
    [...this.meters.keys()].forEach((c) => this.unmeter(c));
    Object.values(this.tracks).forEach((t) => t?.stop());
    this.tracks = { mic: null, cam: null, screen: null, screenAudio: null };
    this.firstSeen.clear(); this.queue.clear();
    this.set({ ...OFF, status: "fuera", roomId: null, peers: [], chat: [], camStream: null, screenStream: null, speaking: false });
    if (ch) setTimeout(() => void this.sb.removeChannel(ch), 300); // deja salir el "adiós"
    await this.sb.rpc("sala_leave", { p_conn: me });
    void this.refresh();
  }

  /** Al cerrar la pestaña no da tiempo a una llamada normal: keepalive. */
  bye() {
    if (this.state.status !== "dentro") return;
    if (this.live) this.send({ t: "adios", from: this.state.me });
    void fetch(`${SUPABASE_URL}/rest/v1/rpc/sala_leave`, {
      method: "POST", keepalive: true, body: JSON.stringify({ p_conn: this.state.me }),
      headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${this.token}` },
    }).catch(() => {});
  }

  private async beat(run: number) {
    const [{ data, error }, { data: ses }] = await Promise.all([this.sb.rpc("sala_beat", { p_conn: this.state.me }), this.sb.auth.getSession()]);
    if (run !== this.run) return;
    if (ses.session) this.token = ses.session.access_token;
    if (!error && data === false) {
      await this.leave();
      return this.set({ notice: "Has salido de la sala: has entrado desde otra pestaña o dispositivo." });
    }
    await this.refresh();
  }

  // ───── Conexiones ─────
  private send(s: Sig) { if (this.ch && this.live) void this.ch.send({ type: "broadcast", event: "s", payload: s }); }

  private receive(s: Sig) {
    if (this.state.status !== "dentro" || s.from === this.state.me || ("to" in s && s.to && s.to !== this.state.me)) return;
    if (s.t === "adios") { this.drop(s.from); void this.refresh(); return; }
    // En orden por persona: un candidato no puede adelantar a su oferta
    const run = this.run;
    const next = (this.queue.get(s.from) ?? Promise.resolve()).then(() => (run === this.run ? this.handle(s) : undefined)).catch((e) => console.warn("sala", e));
    this.queue.set(s.from, next);
  }

  private async handle(s: Exclude<Sig, { t: "adios" }>) {
    // Solo se conecta con quien la base de datos dice que está sentado aquí
    if (!this.others().some((p) => p.conn === s.from)) await this.refresh();
    if (!this.others().some((p) => p.conn === s.from)) return;
    const cur = this.peers.get(s.from);

    if (s.t === "hola") {
      if (cur?.pc.connectionState === "connected") return;
      if (this.state.me > s.from) { if (s.fresh || !s.to) this.send({ t: "hola", from: this.state.me, to: s.from }); return; }
      if (cur && !s.fresh && Date.now() - cur.born < HEAL) return;
      return this.offer(s.from);
    }
    if (s.t === "ice") {
      if (!cur || cur.sid !== s.sid) return;
      if (!cur.pc.remoteDescription) { cur.early.push(...s.list); return; }
      for (const c of s.list) await cur.pc.addIceCandidate(c).catch(() => {});
      return;
    }
    if (s.desc.type === "offer") {
      if (s.from > this.state.me) return;
      const p = this.open(s.from, s.sid);
      await p.pc.setRemoteDescription(s.desc);
      p.tx = p.pc.getTransceivers();
      p.tx.forEach((t) => { t.direction = "sendrecv"; });
      await this.wire(s.from, p);
      await p.pc.setLocalDescription();
      this.send({ t: "sdp", from: this.state.me, to: s.from, sid: s.sid, desc: p.pc.localDescription!.toJSON() });
      await this.flushEarly(p);
    } else if (cur && cur.sid === s.sid && cur.pc.signalingState === "have-local-offer") {
      await cur.pc.setRemoteDescription(s.desc);
      await this.flushEarly(cur);
    }
  }
  private async flushEarly(p: Peer) { for (const c of p.early.splice(0)) await p.pc.addIceCandidate(c).catch(() => {}); }

  private async offer(conn: string) {
    const p = this.open(conn, crypto.randomUUID());
    p.tx = KINDS.map((k) => p.pc.addTransceiver(k, { direction: "sendrecv" }));
    await this.wire(conn, p);
    await p.pc.setLocalDescription();
    this.send({ t: "sdp", from: this.state.me, to: conn, sid: p.sid, desc: p.pc.localDescription!.toJSON() });
  }

  private open(conn: string, sid: string): Peer {
    this.drop(conn);
    const pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: "max-bundle" });
    const dc = pc.createDataChannel("sala", { negotiated: true, id: 0 });
    const p: Peer = { sid, born: Date.now(), pc, dc, tx: [], shared: OFF, early: [], out: [], audio: null, video: null, display: null, displayAudio: null };
    this.peers.set(conn, p);
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      p.out.push(candidate.toJSON());
      p.timer ??= setTimeout(() => { p.timer = undefined; this.send({ t: "ice", from: this.state.me, to: conn, sid, list: p.out.splice(0) }); }, 120);
    };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(conn) !== p) return;
      if (pc.connectionState === "connected") this.limits();
      if (pc.connectionState === "failed") { this.firstSeen.set(conn, Date.now()); p.born = 0; this.heal(); }
      this.sync();
    };
    dc.onopen = () => dc.send(JSON.stringify({ estado: this.shared() }));
    dc.onmessage = ({ data }) => {
      try {
        const m = JSON.parse(data as string) as { estado?: Shared; chat?: string };
        if (m.estado) { p.shared = { mic: !!m.estado.mic, cam: !!m.estado.cam, screen: !!m.estado.screen, role: m.estado.role ?? null }; this.sync(); }
        if (typeof m.chat === "string") this.addChat(conn, this.others().find((o) => o.conn === conn)?.name ?? "Miembro", m.chat.slice(0, 2000), false);
      } catch { /* mensaje ajeno */ }
    };
    return p;
  }

  private async wire(conn: string, p: Peer) {
    const [a, v, d, da] = p.tx.map((t) => new MediaStream([t.receiver.track]));
    p.audio = a; p.video = v; p.display = d; p.displayAudio = da;
    this.meter(conn, a);
    const t = this.tracks;
    await Promise.all([t.mic, t.cam, t.screen, t.screenAudio].map((tr, i) => p.tx[i].sender.replaceTrack(tr)));
    this.sync();
  }

  private drop(conn: string) {
    const p = this.peers.get(conn);
    this.unmeter(conn);
    if (!p) return;
    this.peers.delete(conn);
    clearTimeout(p.timer);
    p.pc.onconnectionstatechange = null; p.pc.onicecandidate = null; p.dc.onmessage = null;
    p.pc.close();
    this.limits();
    this.sync();
  }

  /** Si alguien sentado no está conectado, se reintenta solo. */
  private heal() {
    if (!this.live) return;
    const now = Date.now();
    for (const { conn } of this.others()) {
      const p = this.peers.get(conn);
      if (p && (p.pc.connectionState === "connected" || now - p.born < HEAL)) continue;
      if (!p && now - (this.firstSeen.get(conn) ?? now) < 4000) continue;
      if (this.state.me < conn) this.offer(conn).catch((e) => console.warn("sala", e));
      else this.send({ t: "hola", from: this.state.me, to: conn });
    }
    this.sync();
  }

  /** Cada uno sube su vídeo una vez por persona: con más gente, menos calidad por copia. */
  private limits() {
    const n = this.peers.size;
    const cap = [32_000, n <= 2 ? 700_000 : n <= 3 ? 450_000 : 250_000, n <= 2 ? 1_800_000 : n <= 3 ? 1_200_000 : 700_000, 64_000];
    this.peers.forEach((p) => p.tx.forEach((t, i) => {
      const q = t.sender.getParameters();
      if (!q.encodings?.length) return;
      q.encodings[0].maxBitrate = cap[i];
      t.sender.setParameters(q).catch(() => {});
    }));
  }

  // ───── Lo mío ─────
  private shared(): Shared { const { mic, cam, screen, role } = this.state; return { mic, cam, screen, role }; }
  private tell(m: object) { const s = JSON.stringify(m); this.peers.forEach((p) => { if (p.dc.readyState === "open") p.dc.send(s); }); }
  private mine(p: Partial<CallState>) { this.set(p); this.tell({ estado: this.shared() }); }
  private put(i: number, t: MediaStreamTrack | null) { this.peers.forEach((p) => void p.tx[i]?.sender.replaceTrack(t).catch(() => {})); }

  private async grab(kind: "audio" | "video", id: string) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin soporte");
    const deviceId = id ? { exact: id } : undefined;
    const ask = (d?: { exact: string }) => navigator.mediaDevices.getUserMedia(kind === "audio"
      ? { audio: { deviceId: d, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }
      : { video: { deviceId: d, width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24, max: 30 } } });
    // Si el dispositivo elegido ya no está enchufado, el de por defecto
    const s = await ask(deviceId).catch((e) => { if (d(e) === "OverconstrainedError") return ask(); throw e; });
    return s.getTracks()[0];
  }
  private useMic(t: MediaStreamTrack) {
    const old = this.tracks.mic;
    this.tracks.mic = t;
    this.put(0, t);
    old?.stop();
    this.meter("yo", new MediaStream([t]));
    t.onended = () => { if (this.tracks.mic === t) { this.tracks.mic = null; this.put(0, null); this.mine({ mic: false, notice: "El micrófono se ha desconectado." }); } };
  }

  async toggleMic() {
    if (this.tracks.mic) { const on = !this.state.mic; this.tracks.mic.enabled = on; return this.mine({ mic: on, notice: null }); }
    const run = this.run;
    try {
      const t = await this.grab("audio", this.state.micId);
      if (run !== this.run) return t.stop();
      this.useMic(t); this.mine({ mic: true, notice: null }); void this.listDevices();
    } catch (e) { this.set({ notice: why(e, "micrófono") }); }
  }

  async toggleCam() {
    if (this.tracks.cam) return this.stopCam();
    const run = this.run;
    try {
      const t = await this.grab("video", this.state.camId);
      if (run !== this.run || this.tracks.cam) return t.stop();
      this.tracks.cam = t; t.contentHint = "motion"; t.onended = () => { if (this.tracks.cam === t) this.stopCam(); };
      this.put(1, t); this.limits();
      this.mine({ cam: true, camStream: new MediaStream([t]), notice: null }); void this.listDevices();
    } catch (e) { this.set({ notice: why(e, "cámara") }); }
  }
  private stopCam() { this.tracks.cam?.stop(); this.tracks.cam = null; this.put(1, null); this.mine({ cam: false, camStream: null }); }

  async toggleScreen() {
    if (this.tracks.screen) return this.stopScreen();
    const run = this.run;
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 24 } }, audio: true });
      const v = s.getVideoTracks()[0], a = s.getAudioTracks()[0] ?? null;
      if (run !== this.run || this.tracks.screen) return s.getTracks().forEach((t) => t.stop());
      v.contentHint = "detail"; v.onended = () => { if (this.tracks.screen === v) this.stopScreen(); };
      this.tracks.screen = v; this.tracks.screenAudio = a;
      this.put(2, v); this.put(3, a); this.limits();
      this.mine({ screen: true, screenStream: new MediaStream([v]), notice: null });
    } catch (e) { if (d(e) !== "NotAllowedError") this.set({ notice: "No se ha podido compartir la pantalla." }); }
  }
  private stopScreen() {
    this.tracks.screen?.stop(); this.tracks.screenAudio?.stop();
    this.tracks.screen = this.tracks.screenAudio = null;
    this.put(2, null); this.put(3, null);
    this.mine({ screen: false, screenStream: null });
  }

  setRole(role: Role | null) { this.mine({ role }); }
  clearNotice() { this.set({ notice: null }); }

  chat(text: string) {
    const t = text.trim().slice(0, 2000);
    if (!t) return;
    this.tell({ chat: t });
    this.addChat(this.state.me, "Tú", t, true);
  }
  private addChat(conn: string, name: string, text: string, mine: boolean) { this.set({ chat: [...this.state.chat.slice(-199), { id: ++this.msgId, conn, name, text, mine }] }); }

  async listDevices() {
    const all = await navigator.mediaDevices?.enumerateDevices().catch(() => []) ?? [];
    this.set({ mics: all.filter((x) => x.kind === "audioinput" && x.deviceId), cams: all.filter((x) => x.kind === "videoinput" && x.deviceId) });
  }
  async pickMic(id: string) {
    this.set({ micId: id });
    if (!this.tracks.mic) return;
    const run = this.run;
    try { const t = await this.grab("audio", id); if (run !== this.run) return t.stop(); t.enabled = this.state.mic; this.useMic(t); } catch (e) { this.set({ notice: why(e, "micrófono") }); }
  }
  async pickCam(id: string) { this.set({ camId: id }); if (this.tracks.cam) { this.stopCam(); await this.toggleCam(); } }

  // ───── Quién habla ─────
  private meter(k: string, s: MediaStream) {
    this.unmeter(k);
    if (!this.ctx) return;
    const src = this.ctx.createMediaStreamSource(s), an = this.ctx.createAnalyser();
    an.fftSize = 512; src.connect(an);
    this.meters.set(k, { an, src, until: 0 });
  }
  private unmeter(k: string) { this.meters.get(k)?.src.disconnect(); this.meters.delete(k); }
  private listen() {
    const buf = new Uint8Array(512), now = Date.now();
    let changed = false;
    this.meters.forEach((m, k) => {
      m.an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const b of buf) sum += ((b - 128) / 128) ** 2;
      if (Math.sqrt(sum / buf.length) > 0.02) m.until = now + 400;
      const was = k === "yo" ? this.state.speaking : this.state.peers.find((p) => p.conn === k)?.speaking;
      if (was !== m.until > now) changed = true;
    });
    if (changed) this.sync();
  }
}

const d = (e: unknown) => (e instanceof DOMException ? e.name : "");
function why(e: unknown, what: "micrófono" | "cámara") {
  const art = what === "cámara" ? "la cámara" : "el micrófono";
  if (d(e) === "NotAllowedError") return `El navegador tiene bloqueado el permiso para ${art}. Actívalo en el icono junto a la dirección y vuelve a pulsar el botón.`;
  if (d(e) === "NotFoundError") return `No se encuentra ${what === "cámara" ? "ninguna cámara" : "ningún micrófono"}.`;
  if (d(e) === "NotReadableError") return `Otra aplicación está usando ${art}. Ciérrala y vuelve a pulsar el botón.`;
  return `No se ha podido encender ${art}.`;
}
