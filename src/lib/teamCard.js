// A team's squad as a 1080×1920 PNG (WhatsApp status size), drawn on a canvas.
import { createElement, Fragment } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Cartoon, TeamBadge } from '../components/Avatar.jsx';
import { pts } from './theme.js';
import w500 from '../assets/fonts/baloo-2-latin-500-normal.woff2?url';
import w600 from '../assets/fonts/baloo-2-latin-600-normal.woff2?url';
import w700 from '../assets/fonts/baloo-2-latin-700-normal.woff2?url';
import w800 from '../assets/fonts/baloo-2-latin-800-normal.woff2?url';

const W = 1080;
const H = 1920;
const INK = '#1b2559';
const ORANGE = '#B4560C';
export const FAMILY = 'APL Card';

let fontsReady;
export function loadFonts() {
  fontsReady ||= Promise.all(
    [[500, w500], [600, w600], [700, w700], [800, w800]].map(async ([weight, url]) => {
      document.fonts.add(await new FontFace(FAMILY, `url(${url})`, { weight: String(weight) }).load());
    }),
  ).catch(() => { fontsReady = null; }); // the card is still drawn, in the browser's own font
  return fontsReady;
}

export function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 8000);
    img.crossOrigin = 'anonymous'; // a picture the host does not share would block the download
    img.referrerPolicy = 'no-referrer';
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

/** The player's photo, or null so the cartoon is used. */
export async function loadPhoto(src) {
  if (!src) return null;
  const id = src.match(/drive\.google\.com\/thumbnail\?id=([\w-]+)/)?.[1];
  return (id && (await loadImage(`https://lh3.googleusercontent.com/d/${id}=w600`))) || loadImage(src);
}

/** The app's own SVG drawings (cartoons and team badge) as images. */
export async function svgImages(elements) {
  const holder = document.createElement('div');
  const root = createRoot(holder);
  flushSync(() => root.render(createElement(Fragment, null, ...elements)));
  const urls = [...holder.children].map((svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`);
  root.unmount();
  return Promise.all(urls.map(loadImage));
}

/** squad: { team, mentor, captain, retained, bought, color, photos, money } */
export async function drawTeamCard(squad, showPhotos) {
  const { team, mentor, captain, retained, bought, color, photos, money } = squad;
  const people = [
    ...(captain ? [{ name: captain, role: 'Captain' }] : []),
    ...retained.map((name) => ({ name, role: 'Retained' })),
    ...[...bought].sort((a, b) => b.price - a.price).map((p) => ({ name: p.name, sub: p.category || p.round, price: p.price })),
  ];
  const leaders = people.filter((p) => p.role).slice(0, 3);
  const rows = people.slice(leaders.length);

  const [, logo, drawn, faces] = await Promise.all([
    loadFonts(),
    loadImage('/apl-logo.png'),
    svgImages([
      createElement(TeamBadge, { key: 'badge', name: team, color: '#ffffff40', size: 260 }),
      ...people.map((p, i) => createElement(Cartoon, { key: i, name: p.name, category: p.role === 'Captain' ? 'captain' : p.sub, jersey: color, size: 300 })),
    ]),
    Promise.all(people.map((p) => (showPhotos ? loadPhoto(photos[p.name]) : null))),
  ]);
  const [badge, ...cartoons] = drawn;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');

  const box = (x, y, w, h, r, fill, stroke, line = 3) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
  };
  const circle = (x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); };
  /** Text, made smaller until it fits in maxWidth. */
  const text = (value, x, y, size, weight, fill, { align = 'left', maxWidth = 0, spacing = 0 } = {}) => {
    c.letterSpacing = `${spacing}px`;
    let s = size;
    do { c.font = `${weight} ${s}px "${FAMILY}", sans-serif`; s -= 1; } while (maxWidth && s > 18 && c.measureText(value).width > maxWidth);
    c.fillStyle = fill;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(value, x, y);
  };
  const face = (i, x, y, d) => {
    const img = faces[i] || cartoons[i];
    c.save();
    c.beginPath();
    c.arc(x, y, d / 2, 0, Math.PI * 2);
    c.fillStyle = '#fff';
    c.fill();
    c.clip();
    if (img) {
      // Fill the circle, keeping the top of a tall photo (the face).
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) * 0.15, side, side, x - d / 2, y - d / 2, d, d);
    }
    c.restore();
    c.beginPath();
    c.arc(x, y, d / 2, 0, Math.PI * 2);
    c.strokeStyle = `${color}80`;
    c.lineWidth = d > 150 ? 6 : 4;
    c.stroke();
  };

  // Page and card
  c.fillStyle = '#eef1fa';
  c.fillRect(0, 0, W, H);
  c.save();
  c.shadowColor = 'rgba(38,58,128,0.16)';
  c.shadowBlur = 40;
  c.shadowOffsetY = 14;
  box(32, 36, 1016, 1848, 48, '#fff');
  c.restore();

  // Header
  c.save();
  box(32, 36, 1016, 250, [48, 48, 0, 0]);
  c.clip();
  const shade = c.createLinearGradient(32, 36, 1048, 286);
  shade.addColorStop(0, color);
  shade.addColorStop(0.55, `${color}e6`);
  shade.addColorStop(1, `${color}b3`);
  c.fillStyle = shade;
  c.fillRect(32, 36, 1016, 250);
  circle(948, 86, 170, 'rgba(255,255,255,0.11)');
  circle(758, 286, 130, 'rgba(255,255,255,0.11)');
  c.restore();
  if (badge) c.drawImage(badge, 72, 89, 130, 146);
  text(team, 232, mentor ? 128 : 140, 70, 800, '#fff', { maxWidth: 590 });
  text(`${people.length} member${people.length === 1 ? '' : 's'}`, 232, mentor ? 192 : 207, 36, 600, 'rgba(255,255,255,0.85)');
  if (mentor) text(`Mentor: ${mentor}`, 232, 238, 32, 600, 'rgba(255,255,255,0.85)', { maxWidth: 590 });
  box(853, 95, 155, 132, 24, '#fff');
  if (logo) {
    const s = Math.min(139 / logo.naturalWidth, 116 / logo.naturalHeight);
    const w = logo.naturalWidth * s;
    const h = logo.naturalHeight * s;
    c.drawImage(logo, 930 - w / 2, 161 - h / 2, w, h);
  }

  // Purse
  [['Purse left', money.purse], ['Spent', money.spent]].forEach(([label, value], i) => {
    const x = 64 + i * 487;
    box(x, 314, 465, 134, 30, '#f4f6fc');
    text(label, x + 232, 347, 32, 600, '#606b8d', { align: 'center' });
    text(pts(value), x + 232, 408, 62, 800, INK, { align: 'center' });
  });

  // Captain and retained
  let top = 472;
  if (leaders.length) {
    const gap = 22;
    const count = Math.max(leaders.length, 2);
    const w = (952 - gap * (count - 1)) / count;
    const left = 64 + (952 - leaders.length * w - (leaders.length - 1) * gap) / 2;
    leaders.forEach((p, i) => {
      const x = left + i * (w + gap);
      const mid = x + w / 2;
      const isCaptain = p.role === 'Captain';
      box(x, top, w, 390, 38, `${color}12`, `${color}33`);
      text(String(i + 1), x + 28, top + 46, 54, 800, color);
      face(i, mid, top + 143, 232);
      circle(mid + 83, top + 223, 35, '#fff');
      circle(mid + 83, top + 223, 30, isCaptain ? color : '#F5821F');
      text(p.role[0], mid + 83, top + 226, 34, 800, '#fff', { align: 'center' });
      text(p.role.toUpperCase(), mid, top + 293, 28, 700, isCaptain ? color : ORANGE, { align: 'center', spacing: 7 });
      text(p.name, mid, top + 346, 48, 700, INK, { align: 'center', maxWidth: w - 30 });
    });
    top += 414;
  }

  // Everyone else, numbered on from the captain
  const rowH = (1860 - top) / Math.max(rows.length, 6);
  const d = Math.min(124, rowH - 12);
  rows.forEach((p, i) => {
    const y = top + i * rowH;
    const mid = y + rowH / 2;
    const n = leaders.length + i;
    if (i % 2 === 0) box(54, y, 972, rowH, 30, '#f7f9fe');
    text(String(n + 1), 106, mid, 40, 800, color, { align: 'right' });
    face(n, 192, mid, d);
    const small = rowH < 110;
    text(p.name, 278, p.sub ? mid - (small ? 13 : 19) : mid, small ? 40 : 52, 700, INK, { maxWidth: 530 });
    if (p.sub) text(p.sub, 278, mid + (small ? 24 : 32), small ? 22 : 30, 500, '#7b85a6', { maxWidth: 530 });
    if (p.price !== undefined) {
      text(pts(p.price), 1002, mid - 12, small ? 40 : 50, 800, INK, { align: 'right' });
      text('POINTS', 1002, mid + 30, 22, 700, ORANGE, { align: 'right', spacing: 3 });
    } else {
      text(p.role, 1002, mid, 30, 700, ORANGE, { align: 'right' });
    }
  });

  return canvas;
}

export async function downloadTeamCard(squad, showPhotos) {
  const canvas = await drawTeamCard(squad, showPhotos);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The picture could not be created.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${squad.team.replace(/[\\/:*?"<>|]+/g, '-')}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
