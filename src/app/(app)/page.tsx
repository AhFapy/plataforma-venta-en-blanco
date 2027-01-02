import Link from "next/link";
import { shownAuthor, type LegacyAuthor, type Media } from "./comunidad/posts";
import { ArrowRight, CalendarDays, Heart, MessageCircle, Play, Trophy, Video } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { getCurriculum, getMyPoints, level } from "@/lib/data";
import { getNotifications, type Notification } from "@/lib/notifications";
import { firstName, fmtDateTime, timeAgo } from "@/lib/utils";
import { ProgressBar } from "@/components/Progress";
import { Avatar } from "@/components/Avatar";
import { NotificationIcon } from "@/components/NotificationIcon";
import { Stories, type StoryGroup, type StorySlide } from "@/components/Stories";
import { getSettings } from "@/lib/settings";
import { RosaAvatar } from "@/components/RosaAvatar";
import { GoalsCard } from "./GoalsCard";
import { EntrenaCard } from "./EntrenaCard";
import { ReferidosCard } from "./ReferidosCard";
import { groupReactions } from "@/lib/reactions";

type FeedPost = {
  id: string; body: string; created_at: string;
  author: { id: string; full_name: string | null; avatar_url: string | null; role: string } | null;
  channel: { name: string; slug: string; is_wins: boolean } | null;
  post_likes: { user_id: string }[];
  post_reactions: { user_id: string; emoji: string }[];
  comments: { count: number }[];
  legacy_author: LegacyAuthor | null;
  media: Media[] | null;
  legacy_likes: number | null;
};

type FeedItem = { at: string } & ({ type: "note"; n: Notification } | { type: "post"; p: FeedPost });

export default async function Home() {
  const { supabase, profile } = await requireMember();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [cur, pts, notes, { data: postsRaw }, { data: nextEvent }, { data: top }, { data: storyPostsRaw }, { data: userStoriesRaw }, settings, { data: lastEvent }] = await Promise.all([
    getCurriculum(supabase, profile),
    getMyPoints(supabase, profile.id),
    getNotifications(supabase, 20, profile.id),
    supabase
      .from("posts")
      .select("id,body,created_at,author:profiles!posts_author_id_fkey(id,full_name,avatar_url,role),channel:channels!inner(name,slug,is_wins,staff_only_post),post_likes(user_id),post_reactions(user_id,emoji),comments(count),legacy_author,media,legacy_likes")
      .eq("channel.staff_only_post", false)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("events").select("*").is("cancelled_at", null).gte("starts_at", new Date(Date.now() - 2 * 3600_000).toISOString()).order("starts_at").limit(1).maybeSingle(),
    supabase.from("leaderboard").select("user_id,full_name,avatar_url,points_month").order("points_month", { ascending: false }).limit(5),
    supabase
      .from("posts")
      .select("id,body,created_at,author:profiles!posts_author_id_fkey(id,full_name,avatar_url),channel:channels!inner(staff_only_post),post_likes(user_id)")
      .eq("channel.staff_only_post", false)
      .neq("author_id", profile.id)
      .gte("created_at", weekAgo)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("stories")
      .select("id,media_path,media_type,caption,created_at,author:profiles!stories_author_id_fkey(id,full_name,avatar_url)")
      .gt("expires_at", new Date().toISOString())
      .order("created_at")
      .limit(200),
    getSettings(supabase),
    supabase.from("events").select("id,title,starts_at,recording_url").lt("starts_at", new Date().toISOString()).not("recording_url", "is", null).order("starts_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  // Historias: novedades de los últimos 7 días + publicaciones recientes de la comunidad
  const recent = notes.filter((n) => n.created_at >= weekAgo).reverse(); // de más antigua a más nueva, como Instagram
  const slideOf = (n: Notification, cta: string) => ({ id: `n-${n.id}`, at: n.created_at, kind: n.kind, title: n.title, body: n.body, link: n.link, cta });
  const brandGroups: StoryGroup[] = [
    { id: "clases", name: "Clases", brand: true, icon: "clases", slides: recent.filter((n) => n.kind === "leccion" || n.kind === "curso").map((n) => slideOf(n, n.kind === "curso" ? "Ver curso" : "Ver clase")) },
    { id: "directos", name: "Directos", brand: true, icon: "directos", slides: recent.filter((n) => n.kind === "directo").map((n) => slideOf(n, "Ver directos")) },
    { id: "avisos", name: "Avisos", brand: true, icon: "avisos", slides: recent.filter((n) => n.kind === "anuncio" || n.kind === "aviso").map((n) => slideOf(n, "Ver más")) },
  ].filter((g) => g.slides.length > 0) as StoryGroup[];
  type SP = { id: string; body: string; created_at: string; post_likes: { user_id: string }[]; author: { id: string; full_name: string | null; avatar_url: string | null } | null };
  const byAuthor = new Map<string, StoryGroup>();
  for (const sp of ((storyPostsRaw ?? []) as unknown as SP[]).slice().reverse()) {
    if (!sp.author) continue;
    const g = byAuthor.get(sp.author.id) ?? { id: `u-${sp.author.id}`, name: firstName(sp.author.full_name) || "Miembro", avatar: sp.author.avatar_url, slides: [] };
    g.slides.push({ id: `p-${sp.id}`, at: sp.created_at, kind: "post", body: sp.body, link: `/comunidad/post/${sp.id}`, cta: "Ver publicación", postId: sp.id, liked: sp.post_likes.some((l) => l.user_id === profile.id) });
    byAuthor.set(sp.author.id, g);
  }
  // Historias subidas (foto/vídeo, 24 h): van primero dentro del círculo de cada persona
  type US = { id: string; media_path: string; media_type: "image" | "video"; caption: string | null; created_at: string; author: { id: string; full_name: string | null; avatar_url: string | null } | null };
  let mine: StoryGroup | null = null;
  const storySlides = new Map<string, StorySlide[]>();
  const storyIds = ((userStoriesRaw ?? []) as { id: string }[]).map((x) => x.id);
  const { data: myStoryLikes } = storyIds.length ? await supabase.from("story_likes").select("story_id").eq("user_id", profile.id).in("story_id", storyIds) : { data: [] };
  const likedStories = new Set((myStoryLikes ?? []).map((l) => l.story_id as string));
  for (const st of (userStoriesRaw ?? []) as unknown as US[]) {
    if (!st.author) continue;
    // La URL se calcula desde la ruta del archivo (nunca se usa una URL guardada por el alumno)
    const url = supabase.storage.from("stories").getPublicUrl(st.media_path).data.publicUrl;
    const slide: StorySlide = { id: `s-${st.id}`, at: st.created_at, kind: "story", body: st.caption, media: { url, type: st.media_type }, storyId: st.id, mine: st.author.id === profile.id, authorId: st.author.id, liked: likedStories.has(st.id) };
    if (st.author.id === profile.id) {
      mine = mine ?? { id: "mine", name: "Tu historia", avatar: profile.avatar_url, slides: [] };
      mine.slides.push(slide);
      continue;
    }
    storySlides.set(st.author.id, [...(storySlides.get(st.author.id) ?? []), slide]);
    if (!byAuthor.has(st.author.id)) byAuthor.set(st.author.id, { id: `u-${st.author.id}`, name: firstName(st.author.full_name) || "Miembro", avatar: st.author.avatar_url, slides: [] });
  }
  for (const [uid, g] of byAuthor) g.slides = [...(storySlides.get(uid) ?? []), ...g.slides];
  // Personas con historia subida primero
  const people = [...byAuthor.entries()].sort((a, b) => Number(storySlides.has(b[0])) - Number(storySlides.has(a[0]))).map(([, g]) => g);
  const storyGroups = [...brandGroups, ...people.slice(0, 30)];
  const rosa = { name: settings.rosa_name, avatar: settings.rosa_avatar_url };

  const posts = (postsRaw ?? []) as unknown as FeedPost[];
  // Bienvenida de Rosa: post fijado arriba del todo (se abre, se reacciona y se comenta)
  const { data: welcomeRow } = await supabase
    .from("posts")
    .select("id,body,created_at,author:profiles!posts_author_id_fkey(id,full_name,avatar_url,role),channel:channels!inner(name,slug,is_wins,staff_only_post),post_likes(user_id),post_reactions(user_id,emoji),comments(count),legacy_author,media,legacy_likes")
    .eq("ghl_id", "rosa:bienvenida").maybeSingle();
  const welcome = welcomeRow as unknown as FeedPost | null;
  const feed: FeedItem[] = [
    ...notes.map((n) => ({ type: "note" as const, n, at: n.created_at })),
    ...posts.filter((p) => p.id !== welcome?.id).map((p) => ({ type: "post" as const, p, at: p.created_at })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25);

  const seen = new Date(profile.notifications_seen_at ?? 0).getTime();
  const total = cur.ordered.length;
  const done = cur.ordered.filter((l) => cur.completed.has(l.id)).length;
  const lvl = level(pts.total);
  const ranked = (top ?? []).filter((r) => r.points_month > 0);

  return (
    <div className="fade-in grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_320px] gap-8 max-w-[1080px]">
      {/* ── Feed ── */}
      <div className="space-y-4 min-w-0">
        <Stories groups={storyGroups} mine={mine} me={{ id: profile.id, name: profile.full_name, avatar: profile.avatar_url }} />

        <h1 className="text-[28px] sm:text-[34px] leading-tight font-semibold tracking-[-0.035em] pt-2">
          Hola, {firstName(profile.full_name)}. <span className="em">A por ello.</span>
        </h1>

        {welcome && <PostCard p={welcome} me={profile.id} />}

        {/* Seguir donde lo dejaste (móvil y tablet; en escritorio va en la columna) */}
        <div className="xl:hidden"><EntrenaCard supabase={supabase} userId={profile.id} /></div>
        <div className="xl:hidden"><NextLessonCard cur={cur} done={done} total={total} /></div>
        <div className="xl:hidden"><ReferidosCard /></div>

        <Link href="/comunidad/resultados" className="feed-card flex items-center gap-3 p-3 pl-4 hover:border-brand transition-colors">
          <Avatar name={profile.full_name} url={profile.avatar_url} size={38} />
          <span className="flex-1 rounded-full bg-bg px-4 py-2.5 text-[15px] text-ink-faint">¿Qué has conseguido esta semana?</span>
        </Link>

        <div className="flex items-center justify-between pt-2">
          <h2 className="font-semibold text-lg tracking-[-0.02em]">Novedades</h2>
          <Link href="/comunidad" className="text-sm text-ink-muted hover:text-ink">Comunidad</Link>
        </div>

        {feed.length === 0 && (
          <div className="feed-card p-8 text-center text-ink-muted">Todavía no hay novedades. Las clases nuevas, los directos y los avisos del equipo aparecerán aquí.</div>
        )}

        {feed.map((item) =>
          item.type === "note" ? (
            <NoteCard key={`n-${item.n.id}`} n={item.n} isNew={new Date(item.n.created_at).getTime() > seen} rosa={rosa} />
          ) : (
            <PostCard key={`p-${item.p.id}`} p={item.p} me={profile.id} />
          )
        )}
      </div>

      {/* ── Columna lateral ── */}
      <aside className="space-y-4 min-w-0 xl:sticky xl:top-10 h-fit">
        <div className="hidden xl:block"><EntrenaCard supabase={supabase} userId={profile.id} /></div>
        <Link href="/ranking?t=puntos" className="block feed-card p-5 hover:border-brand transition-colors">
          <div className="flex items-center gap-3">
            <Avatar name={profile.full_name} url={profile.avatar_url} size={52} />
            <div className="min-w-0">
              <p className="font-semibold truncate">{profile.full_name}</p>
              <p className="text-sm text-ink-muted">{lvl.name} · {pts.total} pts</p>
            </div>
          </div>
          <div className="mt-4 space-y-1.5">
            <ProgressBar value={lvl.pct} />
            <p className="text-xs text-ink-faint">{lvl.next ? `${lvl.toNext} pts para ${lvl.next}` : "Nivel máximo"}</p>
          </div>
          <div className="mt-4 grid grid-cols-3 text-center border-t border-line pt-4">
            <Stat n={pts.rank ? `#${pts.rank}` : "–"} l="este mes" />
            <Stat n={`${done}`} l="clases" />
            <Stat n={`${pts.month}`} l="pts mes" />
          </div>
          <p className="mt-4 text-sm font-medium text-brand flex items-center gap-1">Ver mis puntos y rangos <ArrowRight size={14} /></p>
        </Link>

        <div className="hidden xl:block"><NextLessonCard cur={cur} done={done} total={total} /></div>
        <div className="hidden xl:block"><ReferidosCard /></div>

        {!nextEvent && lastEvent && (
          <a href={`/eventos/grabacion/${lastEvent.id}`} className="block feed-card p-5 space-y-2 hover:border-brand transition-colors">
            <p className="label flex items-center gap-2"><Play size={14} className="text-brand" /> Última sesión</p>
            <p className="font-semibold leading-snug">{lastEvent.title}</p>
            <p className="text-sm text-ink-muted capitalize">{fmtDateTime(lastEvent.starts_at)}</p>
            <p className="text-sm font-medium text-brand flex items-center gap-1">Ver grabación <ArrowRight size={14} /></p>
          </a>
        )}

        {nextEvent && (
          <section className="feed-card p-5 space-y-3">
            <p className="label flex items-center gap-2"><CalendarDays size={15} className="text-brand" /> Próximo directo</p>
            <div>
              <p className="font-semibold leading-snug">{nextEvent.title}</p>
              <p className="text-sm text-ink-muted capitalize">{fmtDateTime(nextEvent.starts_at)}</p>
            </div>
            {nextEvent.meeting_url ? (
              <a href={nextEvent.meeting_url} target="_blank" rel="noreferrer" className="btn btn-brand !py-2 w-full justify-center"><Video size={15} /> Entrar</a>
            ) : (
              <Link href="/eventos" className="btn btn-ghost !py-2 w-full justify-center">Ver calendario</Link>
            )}
          </section>
        )}

        <GoalsCard objectives={profile.objectives} improvements={profile.improvements} objectivesProgress={profile.objectives_progress ?? [0, 0, 0]} improvementsProgress={profile.improvements_progress ?? [0, 0, 0]} />

        <section className="feed-card p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="label flex items-center gap-2"><Trophy size={15} className="text-brand" /> Top del mes</p>
            <Link href="/ranking" className="text-xs text-ink-faint hover:text-ink">Ranking</Link>
          </div>
          {ranked.length === 0 ? (
            <p className="text-sm text-ink-muted">Nadie ha puntuado aún este mes.</p>
          ) : (
            <ul className="space-y-3">
              {ranked.map((r, i) => (
                <li key={r.user_id}>
                  <Link href={`/miembros/${r.user_id}`} className="flex items-center gap-3">
                    <span className="w-4 text-sm text-ink-faint tabular-nums">{i + 1}</span>
                    <Avatar name={r.full_name} url={r.avatar_url} size={30} />
                    <span className="flex-1 text-sm font-medium truncate">{r.full_name}</span>
                    <span className="text-sm text-ink-muted tabular-nums">{r.points_month}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function Stat({ n, l }: { n: string; l: string }) {
  return (
    <div>
      <p className="font-semibold tabular-nums">{n}</p>
      <p className="text-xs text-ink-faint">{l}</p>
    </div>
  );
}

function NextLessonCard({ cur, done, total }: { cur: Awaited<ReturnType<typeof getCurriculum>>; done: number; total: number }) {
  return (
    <section className="on-dark rounded-[20px] bg-bg-dark p-5 text-[#f5f4ef] space-y-4">
      <p className="text-sm text-[#a4a8a4]">{done === 0 ? "Empieza aquí" : "Sigue donde lo dejaste"}</p>
      {cur.next ? (
        <>
          <div>
            <p className="text-lg font-semibold leading-snug tracking-[-0.02em]">{cur.next.title}</p>
            <p className="text-sm text-[#a4a8a4] mt-0.5">{cur.next.module.title}</p>
          </div>
          <div className="space-y-1.5">
            <ProgressBar value={total ? done / total : 0} dark />
            <p className="text-xs text-[#a4a8a4]">{done} de {total} clases</p>
          </div>
          <Link href={`/formacion/leccion/${cur.next.id}`} className="btn bg-accent text-on-accent !py-2.5 w-full justify-center">
            <Play size={15} fill="currentColor" /> {done === 0 ? "Empezar" : "Continuar"}
          </Link>
        </>
      ) : (
        <p className="text-lg font-semibold">{total > 0 ? <>Formación completada. <span className="em">Bestia.</span></> : "Las clases llegan en breve."}</p>
      )}
    </section>
  );
}

function RosaAuthor({ at, rosa }: { at: string; rosa: { name: string; avatar: string | null } }) {
  return (
    <div className="flex items-center gap-3">
      <RosaAvatar url={rosa.avatar} size={40} />
      <div>
        <p className="font-semibold leading-tight">{rosa.name} <span className="text-ink-faint font-normal">· Equipo</span></p>
        <p className="text-xs text-ink-faint">{timeAgo(at)}</p>
      </div>
    </div>
  );
}

function NoteCard({ n, isNew, rosa }: { n: Notification; isNew: boolean; rosa: { name: string; avatar: string | null } }) {
  const isMedia = n.kind === "leccion" || n.kind === "curso";
  const fromPerson = (n.kind === "anuncio" || n.kind === "aviso") && n.author;
  const body = (
    <article className={`feed-card p-5 space-y-4 transition-colors ${n.link ? "hover:border-brand" : ""}`}>
      <header className="flex items-start justify-between gap-3">
        {fromPerson ? (
          <div className="flex items-center gap-3">
            <Avatar name={n.author!.full_name} url={n.author!.avatar_url} size={40} />
            <div>
              <p className="font-semibold leading-tight">{n.author!.full_name} <span className="text-ink-faint font-normal">· Equipo</span></p>
              <p className="text-xs text-ink-faint">{timeAgo(n.created_at)}</p>
            </div>
          </div>
        ) : (
          <RosaAuthor at={n.created_at} rosa={rosa} />
        )}
        {isNew && <span className="badge !bg-accent-soft !text-brand-deep">Nuevo</span>}
      </header>

      {isMedia ? (
        <div className="on-dark rounded-[16px] bg-bg-dark p-5 sm:p-6 flex items-center gap-4 text-[#f5f4ef]">
          <span className="grid place-items-center w-12 h-12 rounded-full bg-accent text-on-accent shrink-0">
            <Play size={20} fill="currentColor" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold leading-snug">{n.title}</p>
            {n.body && <p className="text-sm text-[#a4a8a4] truncate">{n.body}</p>}
          </div>
        </div>
      ) : n.kind === "directo" ? (
        <div className="flex items-center gap-4 rounded-[16px] bg-accent-soft/60 p-4">
          <NotificationIcon kind="directo" size={44} />
          <div>
            <p className="font-semibold leading-snug">{n.title}</p>
            {n.body && <p className="text-sm text-ink-muted">{n.body}</p>}
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          {(n.kind === "aviso" || n.kind === "recordatorio") && <p className="font-semibold text-[17px] leading-snug">{n.title}</p>}
          {n.body && <p className="text-[15px] leading-relaxed whitespace-pre-line line-clamp-6">{n.body}</p>}
        </div>
      )}

      {n.link && (
        <p className="text-sm font-medium text-brand flex items-center gap-1">
          {isMedia ? "Ver clase" : n.kind === "directo" ? "Ver directos" : "Ver más"} <ArrowRight size={14} />
        </p>
      )}
    </article>
  );
  return n.link ? <Link href={n.link} className="block">{body}</Link> : body;
}

function PostCard({ p, me }: { p: FeedPost; me: string }) {
  const likes = p.post_likes.length + (p.legacy_likes ?? 0);
  const au = shownAuthor(p.author, p.legacy_author);
  const firstImg = p.media?.find((m) => m.type.startsWith("image/"));
  const liked = p.post_likes.some((l) => l.user_id === me);
  const comments = p.comments?.[0]?.count ?? 0;
  return (
    <Link href={`/comunidad/post/${p.id}`} className="block">
      <article className="feed-card p-5 space-y-3 hover:border-brand transition-colors">
        <header className="flex items-center gap-3">
          <Avatar name={au.name} url={au.avatar} size={40} />
          <div className="min-w-0">
            <p className="font-semibold leading-tight truncate">
              {au.name}
              {au.staff && <span className="text-ink-faint font-normal"> · Equipo</span>}
            </p>
            <p className="text-xs text-ink-faint">{p.channel?.name} · {timeAgo(p.created_at)}</p>
          </div>
          {p.channel?.is_wins && <span className="ml-auto badge !bg-accent-soft !text-brand-deep"><Trophy size={12} /> Resultado</span>}
        </header>
        <p className="text-[15px] leading-relaxed whitespace-pre-line line-clamp-6 break-words">{p.body}</p>
        {firstImg && <img src={firstImg.url} alt="" loading="lazy" className="w-full max-h-[360px] object-cover rounded-[14px] bg-bg-badge" />}
        <footer className="flex items-center gap-5 text-sm text-ink-muted pt-1">
          <span className={`flex items-center gap-1.5 ${liked ? "text-brand" : ""}`}><Heart size={16} fill={liked ? "currentColor" : "none"} /> {likes}</span>
          <span className="flex items-center gap-1.5"><MessageCircle size={16} /> {comments}</span>
          {groupReactions(p.post_reactions ?? [], me).length > 0 && (
            <span className="flex items-center gap-2">
              {groupReactions(p.post_reactions ?? [], me).map((g) => (
                <span key={g.emoji} className={`flex items-center gap-0.5 tabular-nums ${g.mine ? "text-brand" : ""}`}><span className="text-[15px]">{g.emoji}</span>{g.count}</span>
              ))}
            </span>
          )}
        </footer>
      </article>
    </Link>
  );
}
