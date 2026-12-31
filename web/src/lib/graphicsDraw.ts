// 20a graphicsDraw.ts
// Browser only. Draws a graphic on a canvas; the same drawing is used for the preview and the download.
import type {LayerT, SpecT, TextLayerT} from '@/lib/graphics';

const FONT = '"Segoe UI", system-ui, -apple-system, Arial, sans-serif';

export async function loadImages(urls: Record<string, string>): Promise<Record<string, HTMLImageElement>> {
  const out: Record<string, HTMLImageElement> = {};
  await Promise.all(
    Object.entries(urls).map(
      ([path, url]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            out[path] = img;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        }),
    ),
  );
  return out;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(test).width > maxW) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, fit: 'cover' | 'contain') {
  const s = fit === 'cover' ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawText(ctx: CanvasRenderingContext2D, l: TextLayerT, W: number, H: number) {
  const bx = l.x * W;
  const by = l.y * H;
  const bw = l.w * W;
  const bh = l.h * H;
  let px = l.size * W;
  let lines: string[] = [];
  const pad = (p: number) => (l.bg ? p * 0.6 : 0);
  // Shrink the text until it fits its box.
  for (let i = 0; i < 40; i++) {
    ctx.font = `${l.weight} ${px}px ${FONT}`;
    lines = wrap(ctx, l.text, bw - pad(px) * 2);
    if (lines.length * px * 1.18 + pad(px) * 2 <= bh || px < 10) break;
    px *= 0.94;
  }
  const lh = px * 1.18;
  const total = lines.length * lh;
  // Text sits in the middle of its box from top to bottom.
  const top = by + (bh - total) / 2;
  ctx.textBaseline = 'top';
  ctx.textAlign = l.align;
  const tx = l.align === 'left' ? bx + pad(px) : l.align === 'right' ? bx + bw - pad(px) : bx + bw / 2;
  if (l.bg) {
    const widest = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
    const pw = widest + pad(px) * 2;
    const ph = total + pad(px) * 1.2;
    const rx = l.align === 'left' ? bx : l.align === 'right' ? bx + bw - pw : bx + (bw - pw) / 2;
    ctx.fillStyle = l.bg;
    roundRect(ctx, rx, top - pad(px) * 0.6, pw, ph, ph / 2);
    ctx.fill();
  }
  ctx.fillStyle = l.color;
  lines.forEach((ln, i) => ctx.fillText(ln, tx, top + i * lh + (lh - px) / 2));
}

export function drawGraphic(ctx: CanvasRenderingContext2D, spec: SpecT, imgs: Record<string, HTMLImageElement>) {
  const W = spec.width;
  const H = spec.height;
  ctx.clearRect(0, 0, W, H);

  if (spec.background.color2) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, spec.background.color);
    g.addColorStop(1, spec.background.color2);
    ctx.fillStyle = g;
  } else ctx.fillStyle = spec.background.color;
  ctx.fillRect(0, 0, W, H);

  const bg = spec.background.imagePath ? imgs[spec.background.imagePath] : undefined;
  if (bg) drawCover(ctx, bg, 0, 0, W, H, 'cover');
  if (spec.background.overlay > 0) {
    ctx.fillStyle = `rgba(0,0,0,${spec.background.overlay})`;
    ctx.fillRect(0, 0, W, H);
  }

  for (const l of spec.layers as LayerT[]) {
    ctx.save();
    if (l.type === 'shape') {
      ctx.globalAlpha = l.opacity;
      ctx.fillStyle = l.color;
      roundRect(ctx, l.x * W, l.y * H, l.w * W, l.h * H, l.radius * Math.min(l.w * W, l.h * H));
      ctx.fill();
    } else if (l.type === 'image') {
      const img = imgs[l.path];
      if (img) {
        roundRect(ctx, l.x * W, l.y * H, l.w * W, l.h * H, l.radius * W);
        ctx.clip();
        drawCover(ctx, img, l.x * W, l.y * H, l.w * W, l.h * H, l.fit);
      }
    } else {
      drawText(ctx, l, W, H);
    }
    ctx.restore();
  }
}
