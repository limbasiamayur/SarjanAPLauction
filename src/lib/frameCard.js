// The framed card styles: Selected, Trading card and Polaroid. The viewer's photo sits inside a ready frame.
import { pts } from './theme.js';

export const FRAMES = ['selected', 'card', 'polaroid'];
export const LEAGUE_NAME = 'Atmiya Premier League Season 10';

export function drawFrame(style, { c, W, H, tall, person, logo, badge, cartoon, picture, zoom, shift, text, box, family, hand, showPoints }) {
  const cx = W / 2;
  const GOLD = '#FFD166';
  const shape = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const gold = () => {
    const g = c.createLinearGradient(0, 0, W, H);
    ['#FFD166', '#fff3c4', '#b8860b', '#FFD166'].forEach((colour, i) => g.addColorStop(i / 3, colour));
    return g;
  };
  /** The player's picture (or cartoon) filling a shaped space. */
  const photo = (x, y, w, h, r) => {
    c.save();
    shape(x, y, w, h, r);
    c.fillStyle = '#c7d6ea';
    c.fill();
    c.clip();
    if (picture) {
      const k = Math.max(w / picture.naturalWidth, h / picture.naturalHeight) * zoom;
      const [sw, sh] = [w / k, h / k];
      const room = picture.naturalHeight - sh;
      const sy = Math.max(Math.min(0, room), Math.min(Math.max(0, room), room * (0.15 + shift)));
      c.drawImage(picture, (picture.naturalWidth - sw) / 2, sy, sw, sh, x, y, w, h);
    } else if (cartoon) {
      const side = Math.min(w, h);
      c.drawImage(cartoon, x + (w - side) / 2, y + h - side, side, side);
    }
    c.restore();
  };
  const logoAt = (x, y, w, h) => {
    box(x, y, w, h, 30, '#fff');
    if (!logo) return;
    const s = Math.min((w - 30) / logo.naturalWidth, (h - 20) / logo.naturalHeight);
    c.drawImage(logo, x + (w - logo.naturalWidth * s) / 2, y + (h - logo.naturalHeight * s) / 2, logo.naturalWidth * s, logo.naturalHeight * s);
  };
  const role = person.price ? '' : person.role;

  if (style === 'selected') {
    c.fillStyle = '#06402b';
    c.fillRect(0, 0, W, H);
    if (tall) {
      box(40, 40, 1000, 1840, 50, gold());
      box(64, 64, 952, 1792, 34, '#0b5c3c');
      logoAt(360, 105, 360, 285);
      box(126, 426, 828, 1060, [414, 414, 30, 30], GOLD);
      photo(140, 440, 800, 1040, [400, 400, 30, 30]);
    } else {
      logoAt(415, 30, 250, 195);
      box(316, 241, 448, 448, 224, GOLD);
      photo(330, 255, 420, 420, 210);
    }
    const [y, h, l, r] = tall ? [1370, 190, 20, W - 20] : [670, 110, 190, W - 190];
    const ribbon = c.createLinearGradient(0, y, 0, y + h);
    ribbon.addColorStop(0, '#22c55e');
    ribbon.addColorStop(1, '#15803d');
    c.beginPath();
    [[l, y], [r, y], [r - 50, y + h / 2], [r, y + h], [l, y + h], [l + 50, y + h / 2]].forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath(); c.fillStyle = ribbon; c.fill();
    text(person.price ? 'SELECTED' : role.toUpperCase(), y + h / 2 + 5, tall ? 130 : 72, 800, '#fff', { spacing: tall ? 12 : 8, maxWidth: r - l - 160 });
    text(person.name, tall ? 1645 : 850, tall ? 100 : 66, 800, '#fff', { maxWidth: tall ? 880 : 760 });
    text(person.team, tall ? 1740 : 925, tall ? 60 : 44, 700, GOLD, { maxWidth: tall ? 880 : 660 });
    text(LEAGUE_NAME, tall ? 1815 : 988, tall ? 44 : 30, 600, '#fff', { maxWidth: tall ? 880 : 560 });
    return;
  }

  if (style === 'card') {
    c.fillStyle = '#14183a';
    c.fillRect(0, 0, W, H);
    const at = tall
      ? { outer: [60, 90, 960, 1740], photo: [120, 150, 840, 1060], logo: [720, 170, 220, 180], bar: [120, 1230, 840, 150], name: 86, teamY: 1440, team: 60, tiles: [1500, 200], label: 38, value: 76, leagueY: 1755, league: 46 }
      : { outer: [150, 30, 780, 1020], photo: [195, 70, 690, 560], logo: [700, 85, 170, 135], bar: [195, 645, 690, 100], name: 60, teamY: 785, team: 42, tiles: [825, 125], label: 26, value: 50, leagueY: 990, league: 30 };
    const [x, y, w, h] = at.outer;
    box(x, y, w, h, 60, gold());
    const edge = tall ? 30 : 20;
    box(x + edge, y + edge, w - 2 * edge, h - 2 * edge, 40, '#fff');
    photo(...at.photo, 26);
    logoAt(...at.logo);
    const [bx, by, bw, bh] = at.bar;
    box(bx, by, bw, bh, 24, person.color);
    text(person.name, by + bh / 2 + 5, at.name, 800, '#fff', { maxWidth: bw - 50 });
    text(person.team, at.teamY, at.team, 700, '#14183a', { maxWidth: bw });
    const tiles = [];
    if (person.price && showPoints) {
      tiles.push(['Points', pts(person.price)]);
      if (person.rank) tiles.push(['Rank', `#${person.rank}`]);
    } else if (role) tiles.push(['Role', role]);
    tiles.push(['Season', '10']);
    const gap = 22;
    const tw = (bw - 2 * gap) / 3;
    const [ty, th] = at.tiles;
    let tx = cx - (tiles.length * tw + (tiles.length - 1) * gap) / 2;
    for (const [title, value] of tiles) {
      box(tx, ty, tw, th, 24, '#f1f3fa');
      text(title, ty + th * 0.27, at.label, 600, '#14183a', { x: tx + tw / 2, maxWidth: tw - 20 });
      text(value, ty + th * 0.66, at.value, 800, '#14183a', { x: tx + tw / 2, maxWidth: tw - 24 });
      tx += tw + gap;
    }
    text(LEAGUE_NAME, at.leagueY, at.league, 800, '#1d2f9e', { maxWidth: tall ? bw : 540 });
    return;
  }

  // Polaroid: a tilted instant photo on lined paper, with handwritten words.
  c.fillStyle = '#f6efe2';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#e9dfcc';
  for (let y = 70; y < H; y += 73) c.fillRect(0, y, W, 3);
  const at = tall
    ? { logo: [340, 55, 400, 320], y: 1080, w: 860, h: 1240, pw: 770, ph: 940, name: [430, 90], team: [535, 54], leagueY: 1805, league: 60 }
    : { logo: [430, 18, 220, 172], y: 615, w: 600, h: 700, pw: 540, ph: 510, name: [240, 54], team: [305, 36], leagueY: 1012, league: 34 };
  logoAt(...at.logo);
  const handText = (value, y, px, colour, max) => {
    let s = px;
    do { c.font = `700 ${s}px ${hand}`; s -= 1; } while (s > 16 && c.measureText(value).width > max);
    c.letterSpacing = '0px';
    c.fillStyle = colour;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(value, 0, y);
  };
  c.save();
  c.translate(cx, at.y);
  c.rotate((-4 * Math.PI) / 180);
  c.shadowColor = 'rgba(0,0,0,0.35)';
  c.shadowBlur = 50;
  c.shadowOffsetY = 25;
  c.fillStyle = '#fff';
  c.fillRect(-at.w / 2, -at.h / 2, at.w, at.h);
  c.shadowColor = 'transparent';
  const top = -at.h / 2 + (at.w - at.pw) / 2;
  photo(-at.pw / 2, top, at.pw, at.ph, 0);
  if (badge) c.drawImage(badge, -at.pw / 2 + 16, top + 16, at.pw * 0.17, at.pw * 0.19);
  handText(person.name, at.name[0], at.name[1], '#1d2f9e', at.w - 60);
  handText(`${person.team} · ${person.price ? 'SOLD!' : role}`, at.team[0], at.team[1], '#c8202f', at.w - 60);
  c.fillStyle = 'rgba(247,215,116,0.8)';
  c.rotate((7 * Math.PI) / 180);
  c.fillRect(-160, -at.h / 2 - 40, 320, 80);
  c.restore();
  c.save();
  c.translate(cx, 0);
  handText(LEAGUE_NAME, at.leagueY, at.league, '#1d2f9e', tall ? W - 100 : 500);
  c.restore();
}
