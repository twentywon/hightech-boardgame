export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * The one deck every card game here plays with: English-pattern faces from
 * Wikimedia Commons (see public/cards-license.txt), inlined so no game needs
 * a network request, and one shared back.
 */
export const CARD = { width: 1, height: 1.5, pixels: [280, 420] as [number, number] };
const pictures = new Map<string, HTMLImageElement>();
const sources = import.meta.glob<string>("./faces/*.webp", {
  query: "?inline",
  import: "default",
  eager: true,
});
// Decoded once when the app loads, long before a table is opened.
if (typeof Image !== "undefined")
  for (const [path, url] of Object.entries(sources)) {
    const image = new Image();
    image.src = url;
    pictures.set(path.match(/(\w+)\.webp$/)![1], image);
  }
const GLYPH: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const SYMBOL = '"Segoe UI Symbol", "Apple Symbols", "DejaVu Sans", sans-serif';
// The border of the card back.
const PAPER = "#f4efe2";
/** Reserve the visible edge of each card for a high-contrast index.
 * Cards in columns overlap from below, held cards overlap from the right. */
type IndexStyle = "column" | "hand" | "fan" | "single";
export const largeCards = () =>
  typeof matchMedia === "function" && matchMedia("(pointer: coarse), (max-height: 540px), (max-width: 620px)").matches;

function largeIndex(ctx: CanvasRenderingContext2D, w: number, h: number, key: string, style: IndexStyle, image?: HTMLImageElement) {
  const suit = key.slice(-1), rank = key.slice(0, -1);
  ctx.save();
  ctx.scale(w / 280, h / 420);
  ctx.fillStyle = suit === "H" || suit === "D" ? "#bc102c" : "#101926";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const number = (x: number, baseline: number, size: number, width: number) => {
    ctx.font = `900 ${size}px Arial, sans-serif`;
    ctx.fillText(rank, x, baseline, width);
  };
  const symbol = (x: number, baseline: number, size: number, width: number) => {
    ctx.font = `${size}px ${SYMBOL}`;
    ctx.fillText(GLYPH[suit], x, baseline, width);
  };
  if (style === "single") {
    number(140, 219, 248, 250);
    symbol(140, 370, 162, 150);
  } else {
    const column = style === "column";
    if (column) {
      number(78, 113, 137, 132);
      symbol(207, 111, 124, 111);
    } else if (style === "hand") {
      number(70, 137, 170, 118);
      symbol(66, 247, 116, 108);
    } else {
      // A tightly fanned Old Maid hand only exposes a narrow wedge.
      number(52, 114, 139, 82);
      symbol(52, 207, 96, 84);
    }
    const x = column ? 140 : 192, y = column ? 264 : 286;
    const half = column ? 80 : 67;
    if (image?.complete && image.naturalWidth && ["J", "Q", "K"].includes(rank)) {
      // Keep the painted court, without repeating the small original corners.
      const iw = image.naturalWidth, ih = image.naturalHeight;
      ctx.drawImage(image, iw * 0.17, ih * 0.055, iw * 0.66, ih * 0.89, x - half, y - half * 1.55, half * 2, half * 3.1);
    } else symbol(x, y + 78, 213, half * 2);
  }
  ctx.restore();
}

/** Paints the face of `key` (rank then suit letter, such as "10D"). */
export function drawFace(ctx: CanvasRenderingContext2D, w: number, h: number, key: string, style: IndexStyle) {
  const image = pictures.get(key);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  if (largeCards()) {
    largeIndex(ctx, w, h, key, style, image);
    return;
  }
  if (image?.complete && image.naturalWidth) ctx.drawImage(image, 0, 0, w, h);
  else {
    // A plain drawn face stands in for a picture that has not decoded.
    const suit = key.slice(-1),
      rank = key.slice(0, -1);
    ctx.fillStyle = suit === "H" || suit === "D" ? "#c8321f" : "#16181a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const index = () => {
      ctx.font = `700 ${rank === "10" ? 70 : 82}px "Helvetica Neue", Arial, sans-serif`;
      ctx.fillText(rank, 54, 62);
      ctx.font = `64px ${SYMBOL}`;
      ctx.fillText(GLYPH[suit], 54, 138);
    };
    index();
    ctx.save();
    ctx.translate(w, h);
    ctx.rotate(Math.PI);
    index();
    ctx.restore();
    ctx.font = `160px ${SYMBOL}`;
    ctx.fillText(GLYPH[suit], w / 2 + 16, h / 2 + 10);
  }
}
/** Paints the shared card back. */
export function drawBack(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#22355c";
  roundRect(ctx, 16, 16, w - 32, h - 32, 14);
  ctx.fill();
  ctx.strokeStyle = "#c9ab62";
  ctx.lineWidth = 2;
  for (let i = -h; i < w + h; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 16);
    ctx.lineTo(i + h, h - 16);
    ctx.moveTo(i + h, 16);
    ctx.lineTo(i, h - 16);
    ctx.stroke();
  }
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 16, w, 16);
  ctx.fillRect(0, 0, 16, h);
  ctx.fillRect(w - 16, 0, 16, h);
}

/** Two-colour foil print. A deck has one reverse, including every hidden network card. */
export function foilBack(base: string, shade: string, foil: string) {
  return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.save();
    ctx.fillStyle = "#fff6df";
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(w, w);
    const half = h / w / 2, ink = ctx.createLinearGradient(-0.4, -half, 0.4, half);
    ink.addColorStop(0, shade);
    ink.addColorStop(0.46, base);
    ink.addColorStop(1, shade);
    ctx.beginPath();
    ctx.roundRect(-0.465, -half + 0.035, 0.93, 2 * half - 0.07, 0.045);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = foil;
    ctx.lineWidth = 0.005;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    for (let i = -12; i <= 12; i++) {
      for (const sign of [-1, 1]) {
        ctx.moveTo(-0.5, i * 0.12 + sign * 0.5);
        ctx.lineTo(0.5, i * 0.12 - sign * 0.5);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 0.012;
    for (const d of [0.07, 0.1]) ctx.strokeRect(-0.5 + d, -half + d, 1 - 2 * d, 2 * (half - d));
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 0.007;
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.ellipse(0, 0.155, 0.067, 0.147, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.fillStyle = foil;
    ctx.fillRect(-0.065, -0.065, 0.13, 0.13);
    ctx.restore();
  };
}
