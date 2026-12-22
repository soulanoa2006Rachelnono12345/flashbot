/**
 * Renders an EditPlan into a real video file, entirely in the browser:
 * each rush plays into a canvas (crop, zoom, filter, texts) while MediaRecorder
 * records the canvas and the mixed audio (rush sound + music). Nothing is uploaded.
 * Rendering runs in real time: a 30 s video takes about 30 s.
 */
import type { EditPlan } from "./edit-plan";

export type RenderResult = { blob: Blob; mime: string; ext: "mp4" | "webm" };
export type Progress = (ratio: number, label: string) => void;

const FPS = 30;

export function pickMime(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const list: [string, "mp4" | "webm"][] = [
    ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"],
    ["video/mp4;codecs=avc1,mp4a", "mp4"],
    ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9,opus", "webm"],
    ["video/webm;codecs=vp8,opus", "webm"],
    ["video/webm", "webm"],
  ];
  for (const [mime, ext] of list) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  return null;
}

/** Can this browser render at all? Returns a French reason when it cannot. */
export function renderSupport(): string | null {
  if (typeof document === "undefined") return "Navigateur indisponible.";
  const c = document.createElement("canvas");
  if (typeof c.captureStream !== "function") return "Ce navigateur ne sait pas enregistrer une vidéo (mets à jour iOS / Safari).";
  if (!pickMime()) return "Ce navigateur ne sait pas créer de fichier vidéo (mets à jour iOS / Safari).";
  return null;
}

const once = (el: EventTarget, ev: string, timeoutMs = 15000) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`délai dépassé (${ev})`)), timeoutMs);
    el.addEventListener(ev, () => { clearTimeout(t); resolve(); }, { once: true });
    el.addEventListener("error", () => { clearTimeout(t); reject(new Error("fichier illisible par ce navigateur")); }, { once: true });
  });

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

const FILTERS: Record<EditPlan["filter"], string> = {
  none: "none",
  bw: "grayscale(1) contrast(1.1)",
  vintage: "sepia(0.55) contrast(1.05) saturate(0.85) brightness(1.02)",
  vivid: "saturate(1.4) contrast(1.15)",
  warm: "sepia(0.2) saturate(1.2) hue-rotate(-8deg)",
  cool: "saturate(1.05) hue-rotate(12deg) brightness(1.02)",
};

export async function renderVideo(plan: EditPlan, files: Map<string, File>, onProgress: Progress, signal: AbortSignal): Promise<RenderResult> {
  // The audio context must be created during the tap on GENERATE (iOS rule).
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = new AC();
  void ac.resume();
  const picked = pickMime();
  if (!picked) throw new Error("Ce navigateur ne sait pas créer de fichier vidéo.");

  const { width: W, height: H } = plan;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.filter = "blur(0px)";
  const canFilter = ctx.filter === "blur(0px)";
  ctx.filter = "none";
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";

  // Hidden stage: iOS decodes videos more reliably when they are in the page.
  const stage = document.createElement("div");
  stage.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;overflow:hidden;z-index:-1";
  document.body.appendChild(stage);
  const urls: string[] = [];
  const dest = ac.createMediaStreamDestination();
  const cleanup: (() => void)[] = [];

  try {
    onProgress(0, "Préparation des rushs…");
    const els: HTMLVideoElement[] = [];
    for (const clip of plan.clips) {
      const file = files.get(clip.rushId);
      if (!file) throw new Error(`${clip.label} introuvable`);
      const url = URL.createObjectURL(file);
      urls.push(url);
      const v = document.createElement("video");
      v.playsInline = true;
      v.setAttribute("playsinline", "");
      v.preload = "auto";
      v.src = url;
      stage.appendChild(v);
      await once(v, "loadedmetadata");
      const src = ac.createMediaElementSource(v);
      const g = ac.createGain();
      g.gain.value = plan.originalVolume;
      src.connect(g).connect(dest);
      v.currentTime = clip.start + 0.001;
      await once(v, "seeked");
      els.push(v);
    }

    let music: HTMLAudioElement | null = null;
    if (plan.music) {
      const file = files.get(plan.music.rushId);
      if (file) {
        const url = URL.createObjectURL(file);
        urls.push(url);
        music = document.createElement("audio");
        music.src = url;
        music.loop = true;
        music.preload = "auto";
        stage.appendChild(music);
        await once(music, "loadedmetadata").catch(() => undefined);
        const src = ac.createMediaElementSource(music);
        const g = ac.createGain();
        g.gain.value = plan.music.volume;
        src.connect(g).connect(dest);
        cleanup.push(() => music?.pause());
      }
    }

    const stream = canvas.captureStream(FPS);
    const track = dest.stream.getAudioTracks()[0];
    if (track) stream.addTrack(track);
    const rec = new MediaRecorder(stream, { mimeType: picked.mime, videoBitsPerSecond: W * H > 1.5e6 ? 9e6 : 6e6, audioBitsPerSecond: 160e3 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
    cleanup.push(() => {
      if (rec.state !== "inactive") rec.stop();
      stream.getTracks().forEach((t) => t.stop());
    });

    // — Drawing —
    const capStart = plan.hook ? plan.hook.duration : 0;
    const capEnd = plan.total - (plan.endText ? 3 : 0);
    const capLen = plan.captions.length ? Math.max(0.8, (capEnd - capStart) / plan.captions.length) : 0;
    const fs = (k: number) => Math.round(Math.min(W, H) * k);

    const drawFrame = (v: HTMLVideoElement, t: number, local: number, len: number, idx = 0) => {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      const vw = v.videoWidth || W;
      const vh = v.videoHeight || H;
      const z = plan.zoom ? 1 + 0.09 * Math.min(1, local / Math.max(len, 0.1)) : 1;
      const s = Math.max(W / vw, H / vh) * z;
      const dw = vw * s;
      const dh = vh * s;
      if (canFilter) ctx.filter = FILTERS[plan.filter];
      ctx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.filter = "none";
      if (!canFilter && plan.filter !== "none") {
        // Older Safari: approximate the look with blend modes.
        if (plan.filter === "bw" || plan.filter === "vintage") {
          ctx.globalCompositeOperation = "saturation";
          ctx.fillStyle = plan.filter === "bw" ? "#000" : "rgba(0,0,0,.55)";
          ctx.fillRect(0, 0, W, H);
        }
        const tint = { vintage: "rgba(160,110,50,.22)", warm: "rgba(255,150,60,.16)", cool: "rgba(70,140,255,.16)", vivid: "rgba(0,0,0,0)" } as Record<string, string>;
        if (tint[plan.filter]) {
          ctx.globalCompositeOperation = "soft-light";
          ctx.fillStyle = tint[plan.filter];
          ctx.fillRect(0, 0, W, H);
        }
        ctx.globalCompositeOperation = "source-over";
      }
      if (plan.transition) {
        const f = 0.28;
        const fadeIn = idx > 0 && local < f;
        const fadeOut = idx < plan.clips.length - 1 && len - local < f;
        const a = fadeIn ? 1 - local / f : fadeOut ? 1 - (len - local) / f : 0;
        if (a > 0) {
          ctx.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`;
          ctx.fillRect(0, 0, W, H);
        }
      }
      // Hook: top banner, pops in.
      if (plan.hook && t < plan.hook.duration) {
        const pop = Math.min(1, t / 0.25);
        const size = fs(0.062);
        ctx.font = `800 ${size}px ${family}`;
        const lines = wrap(ctx, plan.hook.text, W * 0.82);
        const lh = size * 1.22;
        const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.1;
        const bh = lines.length * lh + size * 0.9;
        const y = H * (H > W ? 0.13 : 0.08);
        ctx.save();
        ctx.translate(W / 2, y + bh / 2);
        ctx.scale(0.9 + 0.1 * pop, 0.9 + 0.1 * pop);
        ctx.globalAlpha = pop;
        ctx.fillStyle = "rgba(8,8,12,.78)";
        roundRect(ctx, -bw / 2, -bh / 2, bw, bh, size * 0.45);
        ctx.fill();
        ctx.fillStyle = "#ffd60a";
        roundRect(ctx, -bw / 2, bh / 2 - size * 0.16, bw, size * 0.16, size * 0.08);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        lines.forEach((l, i) => ctx.fillText(l, 0, -bh / 2 + size * 0.45 + lh * (i + 0.5)));
        ctx.restore();
      }
      // Captions: bottom, outlined.
      if (capLen && t >= capStart && t < capEnd) {
        const caption = Math.min(plan.captions.length - 1, Math.floor((t - capStart) / capLen));
        const size = fs(0.058);
        ctx.font = `900 ${size}px ${family}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = size * 0.2;
        ctx.strokeStyle = "#000";
        ctx.fillStyle = "#fff";
        const lines = wrap(ctx, plan.captions[caption], W * 0.84);
        const y0 = H * (H > W ? 0.74 : 0.8) - ((lines.length - 1) * size * 1.15) / 2;
        lines.forEach((l, i) => {
          ctx.strokeText(l, W / 2, y0 + i * size * 1.15);
          ctx.fillText(l, W / 2, y0 + i * size * 1.15);
        });
      }
      // End card.
      if (plan.endText && t > plan.total - 3) {
        const a = Math.min(1, (t - (plan.total - 3)) / 0.3);
        ctx.globalAlpha = a;
        ctx.fillStyle = "rgba(0,0,0,.45)";
        ctx.fillRect(0, 0, W, H);
        const size = fs(0.066);
        ctx.font = `900 ${size}px ${family}`;
        ctx.fillStyle = "#ffd60a";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const lines = wrap(ctx, plan.endText, W * 0.8);
        lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.2));
        ctx.globalAlpha = 1;
      }
      if (plan.progressBar) {
        ctx.fillStyle = "rgba(255,255,255,.2)";
        ctx.fillRect(0, 0, W, fs(0.008));
        ctx.fillStyle = "#ffd60a";
        ctx.fillRect(0, 0, W * Math.min(1, t / plan.total), fs(0.008));
      }
    };

    // First frame before recording starts, so the video doesn't open on black.
    if (els[0]) drawFrame(els[0], 0, 0, 1);
    rec.start(1000);
    if (music) {
      music.currentTime = 0;
      await music.play().catch(() => undefined);
    }

    let offset = 0;
    for (let i = 0; i < plan.clips.length; i++) {
      if (signal.aborted) throw new DOMException("annulé", "AbortError");
      const clip = plan.clips[i];
      const v = els[i];
      const len = (clip.end - clip.start) / clip.speed;
      v.playbackRate = clip.speed;
      onProgress(offset / plan.total, `Montage du ${clip.label.toLowerCase()} (${i + 1}/${plan.clips.length})…`);
      try {
        await v.play();
      } catch {
        throw new Error("Lecture bloquée par le navigateur : touche à nouveau GENERATE.");
      }
      await new Promise<void>((resolve, reject) => {
        let lastT = -1;
        let stuck = 0;
        const tick = () => {
          if (signal.aborted) return reject(new DOMException("annulé", "AbortError"));
          const local = Math.max(0, (v.currentTime - clip.start) / clip.speed);
          if (v.ended || v.currentTime >= clip.end - 0.03 || local >= len) {
            resolve();
            return;
          }
          stuck = v.currentTime === lastT ? stuck + 1 : 0;
          lastT = v.currentTime;
          if (stuck > FPS * 8) return reject(new Error(`${clip.label} : lecture bloquée (fichier trop lourd ?)`));
          drawFrame(v, offset + local, local, len, i);
          onProgress(Math.min(0.99, (offset + local) / plan.total), `Montage du ${clip.label.toLowerCase()} (${i + 1}/${plan.clips.length})…`);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      v.pause();
      offset += len;
    }
    onProgress(0.995, "Finalisation du fichier…");
    await new Promise((r) => setTimeout(r, 250));
    rec.stop();
    await stopped;
    const blob = new Blob(chunks, { type: picked.mime.split(";")[0] });
    if (!blob.size) throw new Error("Le fichier vidéo est vide.");
    onProgress(1, "Terminé");
    return { blob, mime: picked.mime.split(";")[0], ext: picked.ext };
  } finally {
    cleanup.forEach((f) => f());
    stage.remove();
    urls.forEach((u) => URL.revokeObjectURL(u));
    void ac.close().catch(() => undefined);
  }
}
