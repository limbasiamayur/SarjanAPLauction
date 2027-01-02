// A player's own card as a PNG: tall for WhatsApp status, square for a profile picture.
import { createElement } from 'react';
import { Cartoon, TeamBadge } from '../components/Avatar.jsx';
import { FAMILY, loadFonts, loadImage, loadPhoto, svgImages } from './teamCard.js';
import { pts, teamColor } from './theme.js';
import { drawFrame, FRAMES, LEAGUE_NAME } from './frameCard.js';
import hand4 from '../assets/fonts/kalam-latin-400-normal.woff2?url';
import hand7 from '../assets/fonts/kalam-latin-700-normal.woff2?url';
import deva4 from '../assets/fonts/kalam-devanagari-400-normal.woff2?url';
import deva7 from '../assets/fonts/kalam-devanagari-700-normal.woff2?url';

// Handwritten lettering: Latin and Hindi come in separate files.
const HAND = '"APL Hand", "APL Hand Hindi", cursive';
let handReady;
function loadHand() {
  handReady ||= Promise.all(
    [['APL Hand', '400', hand4], ['APL Hand', '700', hand7], ['APL Hand Hindi', '400', deva4], ['APL Hand Hindi', '700', deva7]].map(async ([family, weight, url]) => {
      document.fonts.add(await new FontFace(family, `url(${url})`, { weight }).load());
    }),
  ).catch(() => { handReady = null; });
  return handReady;
}

export const SIZES = { status: [1080, 1920], profile: [1080, 1080] };

export const BACKGROUNDS = [
  { id: 'league', label: 'League' },
  { id: 'sold', label: 'Sold!' },
  { id: 'selected', label: 'Selected' },
  { id: 'card', label: 'Trading card' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'team', label: 'Team' },
  { id: 'notebook', label: 'Notebook' },
  { id: 'night', label: 'Night', from: '#0b1030', to: '#2b3a8c' },
  { id: 'sunset', label: 'Sunset', from: '#a4262c', to: '#f28a1e' },
  { id: 'field', label: 'Field', from: '#06402b', to: '#1f9d55' },
  { id: 'purple', label: 'Royal', from: '#2e1065', to: '#a21caf' },
  { id: 'black', label: 'Black & gold', from: '#0a0a0a', to: '#3b2f0b' },
  { id: 'custom', label: 'My colour' },
  { id: 'mine', label: 'My picture' },
];

const mix = (hex, to, t) => {
  const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [n(hex), n(to)];
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

/** Everyone who belongs to a team: captains, retained players, mentors and sold players. */
export function cardPeople(state) {
  const out = [];
  for (const t of state.teams) {
    const color = teamColor(state, t.id);
    const bought = state.players.filter((p) => p.soldTo === t.id && p.status === 'sold');
    const mates = [t.captain, ...(t.retained || []), ...bought.map((p) => p.name)].filter(Boolean);
    const base = (name) => ({ key: `${t.id}|${name}`, name, team: t.name, color, mates, captain: t.captain, photo: t.photos?.[name] || '' });
    if (t.mentor) out.push({ ...base(t.mentor), role: 'Mentor' });
    if (t.captain) out.push({ ...base(t.captain), role: 'Captain' });
    (t.retained || []).forEach((n) => out.push({ ...base(n), role: 'Retained' }));
    const top = Math.max(0, ...bought.map((p) => p.price));
    for (const p of bought) out.push({ ...base(p.name), photo: p.photo, role: p.category || p.round, price: p.price, teamTop: p.price === top });
  }
  // Rank among all buys; equal prices share a rank.
  const prices = out.filter((x) => x.price).map((x) => x.price);
  for (const x of out) if (x.price) x.rank = 1 + prices.filter((v) => v > x.price).length;
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function highlights(person) {
  const out = [];
  if (person.rank && person.rank <= 10) out.push(`#${person.rank} highest bid of the auction`);
  if (person.teamTop) out.push('Top buy of the team');
  return out;
}

const ROLE_TITLE = { Captain: 'Team Captain', Retained: 'Retained Player', Mentor: 'Team Mentor' };
/** "Team Captain" and so on; bought players have no title on their card. */
const titleOf = (person) => (person.price ? '' : ROLE_TITLE[person.role] || '');
const mateName = (person, n) => (n === person.captain ? `${n} (Captain)` : n);

/** options: { size, background, colour, photo (own picture), zoom, shift, showPoints, showTeam, showPhotos } */
export async function drawPlayerCard(person, options) {
  const { size = 'status', background = 'league', colour = '#1D4ED8', photo, backdrop, font = 'classic', zoom = 1, shift = 0, showPoints = true, showTeam = true, showPhotos } = options;
  const notebook = background === 'notebook';
  const league = background === 'league';
  const family = notebook || font === 'hand' ? HAND : `"${FAMILY}", sans-serif`;
  const [W, H] = SIZES[size];
  const tall = size === 'status';
  const preset = BACKGROUNDS.find((b) => b.id === background);
  const main = background === 'custom' ? colour : person.color;
  const from = preset?.from || mix(main, '#000000', 0.55);
  const to = preset?.to || main;
  const gold = '#FFD166';

  const [, , logo, drawn, picture, behind] = await Promise.all([
    loadFonts(),
    loadHand(),
    loadImage('/apl-logo.png'),
    svgImages([
      createElement(Cartoon, { key: 'face', plain: size === 'status' || FRAMES.includes(background), name: person.name, category: person.role === 'Captain' ? 'captain' : person.role, jersey: person.color, size: 600 }),
      createElement(TeamBadge, { key: 'badge', name: person.team, color: person.color, size: 200 }),
    ]),
    photo ? loadImage(photo) : showPhotos ? loadPhoto(person.photo) : null,
    background === 'mine' && backdrop ? loadImage(backdrop) : null,
  ]);
  const [cartoon, badge] = drawn;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  const box = (x, y, w, h, r, fill) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
  const circle = (x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); };
  const text = (value, y, px, weight, fill, { x = W / 2, maxWidth = W - 120, spacing = 0, align = 'center' } = {}) => {
    c.letterSpacing = `${spacing}px`;
    let s = px;
    do { c.font = `${weight} ${s}px ${family}`; s -= 1; } while (maxWidth && s > 16 && c.measureText(value).width > maxWidth);
    c.fillStyle = fill;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(value, x, y);
  };

  if (background === 'sold') {
    drawSold({ c, W, H, tall, person, logo, badge, img: picture || cartoon, picture, zoom, shift, text, box, circle, family, showPoints });
    return canvas;
  }

  if (FRAMES.includes(background)) {
    drawFrame(background, { c, W, H, tall, person, logo, badge, cartoon, picture, zoom, shift, text, box, family, hand: HAND, showPoints });
    return canvas;
  }

  // One layout for every other background: only the colours and lettering change.
  const BLUE = '#1d2f9e';
  const RED = '#c8202f';
  const NAVY = '#0a1a5c';
  const PINK = '#e5237f';
  const ORANGE = '#f7941d';
  const ink = league
    ? { head: '#fff', name: '#fff', nameBox: NAVY, teamBox: PINK, team: '#fff', chip: '#eef4ff', chipText: NAVY, chipLine: '#c9d8f5', note: NAVY, panel: '#eef4ff', panelLine: '#c9d8f5', title: NAVY, mate: NAVY, captain: PINK }
    : notebook
    ? { head: RED, name: '#16161d', nameBox: '#fff3a6', teamBox: person.color, team: '#fff', chip: '#fff', chipText: RED, chipLine: RED, note: BLUE, panel: '#fffef9', panelLine: RED, title: RED, mate: BLUE, captain: RED }
    : { head: gold, name: '#1b2559', nameBox: gold, teamBox: '#fff', team: mix(person.color, '#000000', 0.15), chip: 'rgba(0,0,0,0.35)', chipText: '#fff', chipLine: null, note: gold, panel: 'rgba(0,0,0,0.32)', panelLine: null, title: gold, mate: '#fff', captain: gold };
  const outline = (color, width = 5) => { if (color) { c.strokeStyle = color; c.lineWidth = width; c.stroke(); } };
  const width = (value, px, weight) => { c.letterSpacing = '0px'; c.font = `${weight} ${px}px ${family}`; return c.measureText(value).width; };
  /** A rounded label just wide enough for its words. */
  const label = (value, y, px, { height, fill, colour: words, line, max = W - 100 }) => {
    const w = Math.min(max, width(value, px, 800) + 90);
    box(W / 2 - w / 2, y - height / 2, w, height, Math.min(34, height / 2), fill);
    outline(line);
    text(value, y + 4, px, 800, words, { maxWidth: w - 50 });
  };
  /** The league logo on its white plate: on every card. */
  const logoAt = (y, w, h) => {
    box(W / 2 - w / 2, y, w, h, 36, '#fff');
    outline(notebook ? RED : gold, 6);
    drawLogo(y, w, h);
  };
  const drawLogo = (y, w, h) => {
    if (!logo) return;
    const s = Math.min((w - 30) / logo.naturalWidth, (h - 22) / logo.naturalHeight);
    if (league) c.globalCompositeOperation = 'multiply'; // the logo file's white background disappears into the page
    c.drawImage(logo, W / 2 - (logo.naturalWidth * s) / 2, y + h / 2 - (logo.naturalHeight * s) / 2, logo.naturalWidth * s, logo.naturalHeight * s);
    c.globalCompositeOperation = 'source-over';
  };

  /** A colour fading from left to right across a space. */
  const fade = (x1, x2, ...stops) => {
    const g = c.createLinearGradient(x1, 0, x2, 0);
    stops.forEach((colourAt, i) => g.addColorStop(i / (stops.length - 1), colourAt));
    return g;
  };
  /** A curved stripe of colour for the corners: start, then two curves out and back. */
  const swoosh = (fill, [x, y], out, back) => {
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(...out); c.quadraticCurveTo(...back); c.closePath();
    c.fillStyle = fill; c.fill();
  };

  if (league) {
    const page = c.createLinearGradient(0, 0, 0, H);
    page.addColorStop(0, '#ffffff');
    page.addColorStop(1, '#eaf2ff');
    c.fillStyle = page;
    c.fillRect(0, 0, W, H);
    for (let row = 0; row < 16; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        const r = 5 * (1 - (row + col) / 26);
        circle(W - 12 - col * 24, 12 + row * 24, r, 'rgba(38,99,235,0.22)');
        circle(12 + col * 24, H - 12 - row * 24, r, 'rgba(229,35,127,0.16)');
      }
    }
    swoosh(fade(0, 380, ORANGE, PINK), [0, 0], [200, 0, 380, 0], [110, 50, 0, 290]);
    swoosh(fade(0, 300, '#1e5bd8', '#38bdf8'), [0, 290], [40, 130, 190, 55], [60, 190, 0, 400]);
    swoosh(fade(W - 330, W, '#38bdf8', '#1e3a8a'), [W - 330, 0], [W - 90, 30, W, 260], [W, 120, W, 0]);
    const low = 56;
    swoosh(fade(0, 620, ORANGE, PINK), [0, H - low], [240, H - 20, 620, H], [300, H, 0, H]);
    swoosh(fade(W - 700, W, '#1e5bd8', NAVY), [W - 700, H], [W - 200, H - 10, W, H - low - 10], [W, H - 10, W, H]);
  } else if (notebook) {
    c.fillStyle = '#fdfcf8';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#dfe3ee';
    for (let y = 60; y < H; y += 56) c.fillRect(0, y, W, 2);
  } else {
    const shade = c.createLinearGradient(0, 0, W, H);
    shade.addColorStop(0, from);
    shade.addColorStop(1, to);
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);
    circle(W - 60, 80, 330, 'rgba(255,255,255,0.07)');
    circle(40, H - 220, 380, 'rgba(255,255,255,0.06)');
    if (behind) {
      // The viewer's own background, filling the card and darkened so the words stay readable.
      const k = Math.max(W / behind.naturalWidth, H / behind.naturalHeight);
      c.drawImage(behind, (W - behind.naturalWidth * k) / 2, (H - behind.naturalHeight * k) / 2, behind.naturalWidth * k, behind.naturalHeight * k);
      c.fillStyle = 'rgba(0,0,0,0.5)';
      c.fillRect(0, 0, W, H);
    }
  }

  const sold = person.price ? (showPoints ? `SOLD FOR ${pts(person.price)} POINTS` : '') : titleOf(person).toUpperCase();

  /** The part of the picture to show in a w × h space. Own photos can be zoomed and moved. */
  const crop = (img, w, h) => {
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * (picture ? zoom : 1);
    const [sw, sh] = [w / k, h / k];
    const room = img.naturalHeight - sh;
    const sy = Math.max(Math.min(0, room), Math.min(Math.max(0, room), room * (0.15 + (picture ? shift : 0))));
    return [(img.naturalWidth - sw) / 2, sy, sw, sh];
  };

  if (!tall) {
    // A profile picture is shown as a circle, so everything stays near the middle.
    if (league) drawLogo(30, 320, 240);
    else logoAt(36, 290, 222);
    label(person.team, 310, 56, { height: 82, fill: ink.teamBox, colour: ink.team, max: 760 });
    const [x, y, d] = [W / 2, 586, 430];
    circle(x, y, d / 2 + 14, league ? fade(x - d / 2, x + d / 2, ORANGE, PINK) : notebook ? RED : gold);
    c.save();
    c.beginPath(); c.arc(x, y, d / 2, 0, Math.PI * 2);
    c.fillStyle = '#fff'; c.fill(); c.clip();
    const img = picture || cartoon;
    if (img) c.drawImage(img, ...crop(img, d, d), x - d / 2, y - d / 2, d, d);
    c.restore();
    label(person.name, 850, 76, { height: 104, fill: ink.nameBox, colour: ink.name, max: 800 });
    if (sold) text(sold, 945, 38, 800, league ? NAVY : notebook ? RED : gold, { maxWidth: 500 });
    return canvas;
  }

  // Status: logo, team, a large picture, the name, then the team list at the foot of the card.
  if (league) {
    drawLogo(12, 460, 362);
    // A navy brush stroke for the title and a ribbon for the team.
    c.beginPath();
    [[46, 392], [300, 378], [610, 388], [1046, 374], [1012, 406], [1052, 414], [1002, 440], [1030, 456], [700, 452], [360, 462], [30, 454], [70, 434], [24, 420], [74, 410]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath(); c.fillStyle = fade(0, W, NAVY, '#1e3a9a', NAVY); c.fill();
    text(LEAGUE_NAME, 419, 60, 'italic 800', '#fff', { maxWidth: 900 });
    const w = Math.min(860, width(person.team, 60, 800) + 190);
    const [l, r] = [W / 2 - w / 2, W / 2 + w / 2];
    c.beginPath();
    [[l, 466], [r, 466], [r - 34, 511], [r, 556], [l, 556], [l + 34, 511]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath(); c.fillStyle = fade(l, r, ORANGE, PINK, '#c2187a'); c.fill();
    text(person.team, 515, 60, 'italic 800', '#fff', { maxWidth: w - 110 });
  } else {
    logoAt(28, 430, 340);
  }
  if (notebook) {
    for (const dir of [-1, 1]) {
      for (const [dy, tilt] of [[-40, -18], [0, 0], [40, 18]]) {
        const x = W / 2 + dir * 260;
        c.beginPath(); c.moveTo(x, 200 + dy); c.lineTo(x + dir * 66, 200 + dy + tilt);
        c.lineCap = 'round'; outline(RED, 7);
      }
    }
  }
  if (!league) {
    text(LEAGUE_NAME.toUpperCase(), 413, 46, 800, ink.head, { spacing: 2, maxWidth: W - 80 });
    label(person.team, 500, 66, { height: 100, fill: ink.teamBox, colour: ink.team, line: notebook ? person.color : null });
  }

  const mates = showTeam ? person.mates.filter((n) => n !== person.name) : [];
  const captain = mates.find((n) => n === person.captain);
  const others = mates.filter((n) => n !== captain);
  const rows = (captain ? 1 : 0) + Math.ceil(others.length / 2);
  const foot = H - (league ? 62 : 30);
  const panelH = mates.length ? 112 + rows * 52 : 0;
  const panelTop = foot - panelH;
  const extras = showPoints ? highlights(person).map((l) => (l.startsWith('#') ? `★ ${l.replace(' of the auction', '')}` : `★ ${l}`)).join('   ') : '';
  // The League look shows the figures as small cards, like the statistics page.
  const tiles = [];
  if (league && person.price && showPoints) {
    tiles.push(['Sold for', `${pts(person.price)} points`, PINK]);
    if (person.rank && person.rank <= 10) tiles.push(['Auction rank', `#${person.rank} highest bid`, ORANGE]);
    else if (person.teamTop) tiles.push(['Star', 'Top buy of team', ORANGE]);
  }
  const info = 110 + (tiles.length ? 150 : (sold ? 100 : 0) + (extras ? 58 : 0));

  // The picture takes all the height that is left.
  const px = 70;
  const py = 570;
  const pw = W - 2 * px;
  const ph = (mates.length ? panelTop - 55 : foot - 10) - info - py;
  box(px - 12, py - 12, pw + 24, ph + 24, 60, league ? fade(px, px + pw, ORANGE, PINK, '#1e5bd8') : notebook ? RED : gold);
  c.save();
  c.beginPath(); c.roundRect(px, py, pw, ph, 48); c.clip();
  const light = c.createRadialGradient(W / 2, py + ph * 0.35, 40, W / 2, py + ph * 0.35, Math.max(pw, ph) * 0.75);
  light.addColorStop(0, '#ffffff');
  light.addColorStop(1, mix(person.color, '#ffffff', 0.55));
  c.fillStyle = light;
  c.fillRect(px, py, pw, ph);
  if (picture) c.drawImage(picture, ...crop(picture, pw, ph), px, py, pw, ph);
  else if (cartoon) {
    const side = Math.min(pw, ph);
    c.drawImage(cartoon, W / 2 - side / 2, py + ph - side, side, side);
  }
  c.restore();
  if (badge) c.drawImage(badge, px + 20, py + 20, 150, 167);

  let y = py + ph + 20;
  label(person.name, y, 100, { height: 140, fill: ink.nameBox, colour: ink.name, line: notebook || league ? null : '#fff', max: W - 80 });
  y += 140;
  if (tiles.length) {
    const w = tiles.length > 1 ? 470 : 620;
    let x = W / 2 - (tiles.length * w + (tiles.length - 1) * 30) / 2;
    for (const [title, value, colour] of tiles) {
      box(x, y - 55, w, 132, 30, ink.panel);
      outline(ink.panelLine, 3);
      box(x + 26, y - 30, 8, 82, 4, colour);
      text(title, y - 18, 34, 600, NAVY, { x: x + 56, align: 'left', maxWidth: w - 76 });
      text(value, y + 35, 52, 800, NAVY, { x: x + 56, align: 'left', maxWidth: w - 76 });
      x += w + 30;
    }
  } else if (sold) {
    label(sold, y, 52, { height: 88, fill: ink.chip, colour: ink.chipText, line: ink.chipLine });
    y += 88;
  }
  if (extras && !tiles.length) text(extras, y, 40, 700, ink.note);

  if (mates.length) {
    box(40, panelTop, W - 80, panelH, 40, ink.panel);
    outline(ink.panelLine, 4);
    text('MY TEAM', panelTop + 48, 40, 800, ink.title, { spacing: 6 });
    let row = panelTop + 112;
    const entry = (n, x, colourOf, max) => {
      circle(x, row, 8, colourOf);
      text(mateName(person, n), row, 42, 700, colourOf, { x: x + 26, align: 'left', maxWidth: max });
    };
    if (captain) {
      entry(captain, 90, ink.captain, W - 200);
      row += 52;
    }
    others.forEach((n, i) => {
      entry(n, i % 2 ? 570 : 90, ink.mate, 440);
      if (i % 2) row += 52;
    });
  }
  return canvas;
}

/** The moment of the sale, as it pops up on the auction screen: rays, confetti, SOLD!, team and captain. */
function drawSold({ c, W, H, tall, person, logo, badge, img, picture, zoom, shift, text, box, circle, family, showPoints }) {
  const team = person.color;
  const cx = W / 2;
  // The profile picture is a circle, so its parts are smaller and closer to the middle.
  const at = tall
    ? { logoY: 24, logoW: 370, logoH: 285, faceY: 685, d: 540, stampY: 990, stamp: 190, nameY: 1190, name: 108, joinY: 1320, teamY: 1455, capY: 1580, pointsY: 1745 }
    : { logoY: 24, logoW: 250, logoH: 190, faceY: 440, d: 320, stampY: 625, stamp: 110, nameY: 745, name: 70, joinY: 0, teamY: 835, capY: 915, pointsY: 985 };

  c.fillStyle = '#0d1440';
  c.fillRect(0, 0, W, H);
  // Light rays in the team colour, with the streak colours between them.
  const reach = Math.hypot(W, H);
  const ray = (from, to, colour) => {
    c.beginPath(); c.moveTo(cx, at.faceY);
    c.arc(cx, at.faceY, reach, (from * Math.PI) / 180, (to * Math.PI) / 180);
    c.closePath(); c.fillStyle = colour; c.fill();
  };
  c.globalAlpha = 0.26;
  for (let a = 0; a < 360; a += 40) {
    ray(a, a + 7, team);
    ray(a + 18, a + 21, '#4CC3DE');
    ray(a + 30, a + 33, '#F5821F');
  }
  c.globalAlpha = 1;
  const glow = c.createRadialGradient(cx, at.faceY, 0, cx, at.faceY, W * 0.75);
  glow.addColorStop(0, `${team}99`);
  glow.addColorStop(1, `${team}00`);
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  // Confetti: always in the same places, so the picture does not change between two downloads.
  const colours = [team, '#4CC3DE', '#E9488A', '#F5821F', '#FFFFFF', '#FFD166'];
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 170; i += 1) {
    const edge = random() < 0.5 ? random() * W * 0.22 : W - random() * W * 0.22;
    const x = i % 3 ? edge : random() * W;
    const y = i % 3 ? random() * H : random() * H * 0.2;
    c.save();
    c.translate(x, y);
    c.rotate(random() * Math.PI);
    c.fillStyle = colours[i % colours.length];
    c.fillRect(-11, -6, 22, 12);
    c.restore();
  }

  box(cx - at.logoW / 2, at.logoY, at.logoW, at.logoH, 40, '#fff');
  if (logo) {
    const k = Math.min((at.logoW - 30) / logo.naturalWidth, (at.logoH - 22) / logo.naturalHeight);
    c.drawImage(logo, cx - (logo.naturalWidth * k) / 2, at.logoY + (at.logoH - logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
  }

  circle(cx, at.faceY, at.d / 2 + 30, team);
  circle(cx, at.faceY, at.d / 2 + 14, '#fff');
  c.save();
  c.beginPath(); c.arc(cx, at.faceY, at.d / 2, 0, Math.PI * 2); c.clip();
  c.fillStyle = '#fff';
  c.fill();
  if (img) {
    const side = Math.min(img.naturalWidth, img.naturalHeight) / (picture ? zoom : 1);
    const room = img.naturalHeight - side;
    const sy = Math.max(Math.min(0, room), Math.min(Math.max(0, room), room * (0.15 + (picture ? shift : 0))));
    c.drawImage(img, (img.naturalWidth - side) / 2, sy, side, side, cx - at.d / 2, at.faceY - at.d / 2, at.d, at.d);
  }
  c.restore();

  // The stamp, a little tilted, like on the screen. Captains and retained players were not sold.
  const word = person.price ? 'SOLD!' : person.role.toUpperCase();
  const size = person.price ? at.stamp : at.stamp * 0.72;
  c.save();
  c.translate(cx, at.stampY);
  c.rotate((-7 * Math.PI) / 180);
  c.letterSpacing = '6px';
  c.font = `800 ${size}px ${family}`;
  const w = Math.min(W - 140, c.measureText(word).width + size * 0.6);
  const h = at.stamp * 1.18;
  const fade = c.createLinearGradient(-w / 2, 0, w / 2, 0);
  fade.addColorStop(0, '#E9488A');
  fade.addColorStop(1, '#F5821F');
  box(-w / 2, -h / 2, w, h, 40, fade);
  c.strokeStyle = '#fff';
  c.lineWidth = tall ? 14 : 9;
  c.stroke();
  text(word, 8, size, 800, '#fff', { x: 0, maxWidth: w - 50, spacing: 6 });
  c.restore();

  text(person.name, at.nameY, at.name, 800, '#fff', { maxWidth: tall ? W - 90 : 700 });
  // The league's full name, between the logo and the photo.
  text(LEAGUE_NAME, tall ? 352 : 248, tall ? 46 : 26, 800, '#FFD166', { maxWidth: tall ? W - 100 : 520 });

  const verb = person.price ? 'joins' : person.role === 'Captain' ? 'leads' : 'plays for';
  if (at.joinY) text(verb, at.joinY, 48, 500, 'rgba(255,255,255,0.75)');
  // Team badge and name side by side, centred together.
  const px = tall ? 80 : 48;
  const icon = tall ? 130 : 66;
  c.letterSpacing = '0px';
  c.font = `800 ${px}px ${family}`;
  const room = (tall ? W - 100 : 640) - icon - 24;
  const nameW = Math.min(room, c.measureText(person.team).width);
  const left = cx - (icon + 24 + nameW) / 2;
  if (badge) c.drawImage(badge, left, at.teamY - (icon * 1.11) / 2, icon, icon * 1.11);
  text(person.team, at.teamY, px, 800, '#fff', { x: left + icon + 24, align: 'left', maxWidth: room });

  if (person.captain && person.captain !== person.name) {
    const words = `Captain: ${person.captain}`;
    const cpx = tall ? 52 : 34;
    c.letterSpacing = '0px';
    c.font = `700 ${cpx}px ${family}`;
    const pill = Math.min(tall ? W - 100 : 620, c.measureText(words).width + 80);
    box(cx - pill / 2, at.capY - cpx * 0.9, pill, cpx * 1.8, cpx * 0.9, 'rgba(255,255,255,0.16)');
    text(words, at.capY + 3, cpx, 700, '#FFD166', { maxWidth: pill - 40 });
  }
  // Captains and retained players have no points: their squad fills the foot of the picture.
  if (tall && !person.price) {
    const mates = person.mates.filter((n) => n !== person.name && n !== person.captain);
    const top = person.role === 'Captain' ? 1560 : 1670;
    const step = Math.min(64, (H - 45 - top) / Math.ceil(mates.length / 2));
    mates.forEach((n, i) => text(n, top + Math.floor(i / 2) * step, 42, 600, '#fff', { x: i % 2 ? (W * 3) / 4 : W / 4, maxWidth: 470 }));
  }
  if (person.price && showPoints) {
    const value = pts(person.price);
    const [big, small] = tall ? [150, 54] : [54, 30];
    c.letterSpacing = '0px';
    c.font = `800 ${big}px ${family}`;
    const a = c.measureText(value).width;
    c.font = `600 ${small}px ${family}`;
    const b = c.measureText('points').width;
    const start = cx - (a + 20 + b) / 2;
    text(value, at.pointsY, big, 800, '#fff', { x: start, align: 'left', maxWidth: 0 });
    text('points', at.pointsY + big * 0.12, small, 600, 'rgba(255,255,255,0.75)', { x: start + a + 20, align: 'left', maxWidth: 0 });
  }
}
