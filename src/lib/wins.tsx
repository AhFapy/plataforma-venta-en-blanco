import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { createAdminClient } from "@/lib/supabase/admin";
import { timeAgo } from "@/lib/utils";

type Admin = ReturnType<typeof createAdminClient>;
export type Win = { body: string; created_at: string; media: { url: string; type: string }[] | null; author: { full_name: string | null; avatar_url: string | null } | null };
export const WIN_SELECT = "body,created_at,media,author:profiles!posts_author_id_fkey(full_name,avatar_url)";

const W = 1080, H = 1920, SIDE = 90, TEXT_W = W - SIDE * 2, MAX_H = 1060;

const font = (f: string) => readFile(path.join(process.cwd(), "src/assets", `roboto-${f}-normal.woff`));

/** A JPEG o PNG dentro de la propia imagen: satori no lee WebP ni HEIC y no gira las fotos de móvil. */
async function inline(url: string | null | undefined, w: number, h: number, fit: "cover" | "inside") {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const { data, info } = await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(w, h, { fit, withoutEnlargement: fit === "inside" }).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true });
    return { src: `data:image/jpeg;base64,${data.toString("base64")}`, w: info.width, h: info.height };
  } catch {
    return null;
  }
}

const lines = (text: string, size: number) => text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * size * 0.49) / TEXT_W)), 0);

/** La historia de la destacada «exito» de @ventaenblanco: TRUD arriba y el win debajo, sobre blanco. */
export async function winStory(win: Win): Promise<Buffer> {
  const photo = (win.media ?? []).find((m) => m.type.startsWith("image/"));
  const [avatar, pic, r4, r7, x4, x7] = await Promise.all([
    inline(win.author?.avatar_url, 88, 88, "cover"),
    inline(photo?.url, TEXT_W, 560, "inside"),
    font("latin-400"), font("latin-700"), font("latin-ext-400"), font("latin-ext-700"),
  ]);
  const name = win.author?.full_name?.trim() || "Alumno";
  const room = MAX_H - 130 - (pic ? pic.h + 36 : 0);
  let text = win.body.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  let size = 36;
  while (size > 20 && lines(text, size) * size * 1.5 > room) size -= 1;
  if (lines(text, size) * size * 1.5 > room) {
    while (text && lines(`${text}…`, size) * size * 1.5 > room) text = text.slice(0, -20);
    text = `${text.trimEnd()}…`;
  }

  const draw = (text: string) => new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#ffffff", fontFamily: "Roboto, RobotoExt", color: "#1f2937" }}>
        <div style={{ position: "absolute", top: 372, left: 0, width: W, display: "flex", justifyContent: "center", fontSize: 72, fontWeight: 700, color: "#1fbf5c" }}>TRUD</div>
        <div style={{ position: "absolute", top: 520, left: SIDE, width: TEXT_W, height: MAX_H, display: "flex", flexDirection: "column", justifyContent: size > 30 ? "center" : "flex-start" }}>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 36 }}>
            {avatar
              // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
              ? <img src={avatar.src} width={88} height={88} style={{ borderRadius: 44 }} />
              : <div style={{ width: 88, height: 88, borderRadius: 44, background: "#e5ebe7", color: "#16734b", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 36, fontWeight: 700 }}>{name[0].toUpperCase()}</div>}
            <div style={{ display: "flex", flexDirection: "column", marginLeft: 22 }}>
              <div style={{ fontSize: 32, fontWeight: 700 }}>{name}</div>
              <div style={{ fontSize: 24, color: "#9ca3af", marginTop: 4 }}>{timeAgo(win.created_at)}</div>
            </div>
          </div>
          {text ? <div style={{ display: "flex", fontSize: size, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{text}</div> : null}
          {pic
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            ? <img src={pic.src} width={pic.w} height={pic.h} style={{ borderRadius: 20, marginTop: 36 }} /> : null}
        </div>
      </div>
    ),
    { width: W, height: H, emoji: "twemoji", fonts: [
      { name: "Roboto", data: r4, weight: 400 }, { name: "Roboto", data: r7, weight: 700 },
      { name: "RobotoExt", data: x4, weight: 400 }, { name: "RobotoExt", data: x7, weight: 700 },
    ] },
  ).arrayBuffer();
  // Los emojis se bajan de un CDN: si falla, sale sin ellos en vez de no salir
  const png = await draw(text).catch(() => null) ?? await draw(text.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]/gu, ""));
  // Instagram solo acepta JPEG en las historias por API
  return sharp(Buffer.from(png)).flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer();
}

/** La imagen solo se hace pública al aprobarla. */
export async function uploadStory(admin: Admin, postId: string, img: Buffer) {
  const file = `historias/${postId}-${Date.now()}.jpg`;
  const { error } = await admin.storage.from("testimonios").upload(file, img, { contentType: "image/jpeg" });
  return error ? null : { file, url: admin.storage.from("testimonios").getPublicUrl(file).data.publicUrl };
}
