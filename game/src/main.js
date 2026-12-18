// Emberfall — Duel of the Ashen Court.
// A complete card duel in one canvas: three keepers, a 24-card deck that grows
// between duels, suit chains that reward planning a whole hand, weakness hits
// on the ember-thorn-tide wheel, telegraphed enemy intents, burn, shield and
// energy. Mouse or keyboard, synthesized sound, no network, no assets.

import { SUITS, CARDS, CARD_BY_ID, KEEPERS, starterDeck, rewardPool, weaknessSuit } from './cards.js';
import { Sfx } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sfx = new Sfx();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 0) || (Math.random() * 1e9) | 0;

function rng() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const G = {
  screen: 'title', // title | play | reward | win | loss
  help: false, paused: false, busy: false, frozen: false,
  duel: 0, turn: 1, score: 0,
  player: null, enemy: null, intent: null,
  deck: [], hand: [], discard: [], played: [],
  energy: 3, energyMax: 3, chainSuit: null, chain: 0,
  banner: null, log: '', rewardChoices: [],
  stats: { damage: 0, bestChain: 0, cards: 0, turns: 0 },
  time: 0, shake: 0, enemyFlash: 0, playerFlash: 0,
  floaters: [], particles: [], embers: [],
  hoverCard: -1, mouse: { x: -99, y: -99 },
};
let buttons = [];

for (let i = 0; i < 80; i++) {
  G.embers.push({ x: rng() * W, y: rng() * H, r: 1 + rng() * 2.6, s: 12 + rng() * 30, drift: rng() * 6.28, hue: pick(['#ffb26b', '#ff7a3c', '#ffd166', '#7ed957']) });
}

function say(text) { statusEl.textContent = text; }
function banner(text, sub = '', color = '#ffd166') { G.banner = { text, sub, color, t: 0 }; }
function floater(x, y, text, color = '#fff', size = 30) {
  G.floaters.push({ x, y, text, color, size, t: 0 });
}
function burst(x, y, color, n = 26, speed = 260) {
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.283, v = speed * (0.3 + rng() * 0.9);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 2 + rng() * 4, color, t: 0, life: 0.55 + rng() * 0.6 });
  }
}

// ---------- run / duel flow ----------

function newRun() {
  G.score = 0;
  G.stats = { damage: 0, bestChain: 0, cards: 0, turns: 0 };
  G.player = { name: 'You, the Ember Knight', hp: 36, maxHp: 36, shield: 0, burn: 0 };
  G.deck = shuffle(starterDeck());
  G.discard = [];
  startDuel(0);
}

function startDuel(index) {
  G.duel = index;
  const k = KEEPERS[index];
  G.enemy = { ...k, hp: k.hp, maxHp: k.hp, shield: 0, burn: 0, charge: 0 };
  G.turn = 1;
  G.hand = [];
  G.played = [];
  G.screen = 'play';
  G.busy = false;
  chooseIntent();
  beginPlayerTurn(true);
  banner(`DUEL ${index + 1} — ${k.short.toUpperCase()}`, k.taunt, k.hue);
  say(`Duel ${index + 1}: ${k.name}. ${k.taunt}`);
}

function chooseIntent() {
  const moves = G.enemy.moves;
  let move = pick(moves);
  if (G.turn === 1 && move.kind !== 'attack') move = moves.find((m) => m.kind === 'attack') || move;
  if (move.kind === 'mend' && G.enemy.hp > G.enemy.maxHp * 0.75) move = moves[0];
  G.intent = { ...move };
}

function drawCards(n) {
  for (let i = 0; i < n; i++) {
    if (G.deck.length === 0) {
      if (G.discard.length === 0) return;
      G.deck = shuffle(G.discard);
      G.discard = [];
      G.log = 'Discard shuffled back into your deck.';
    }
    if (G.hand.length >= 8) return;
    G.hand.push(G.deck.pop());
  }
  sfx.draw();
}

function beginPlayerTurn(first = false) {
  G.energyMax = Math.min(5, 3 + Math.floor((G.turn - 1) / 3));
  G.energy = G.energyMax;
  G.chain = 0;
  G.chainSuit = null;
  G.played = [];
  G.player.shield = 0;
  if (G.player.burn > 0 && !first) {
    damagePlayer(G.player.burn, true);
    floater(150, 470, `BURN -${G.player.burn}`, '#ff9e5e', 24);
    if (checkEnd()) return;
  }
  drawCards(first ? 5 : 5 - Math.min(G.hand.length, 5) + 0);
  if (!first && G.hand.length < 5) drawCards(5 - G.hand.length);
  G.busy = false;
}

function chainBonus(card) {
  if (!G.chainSuit) return 0;
  if (card.suit === 'star' || G.chainSuit === 'star' || card.suit === G.chainSuit) return G.chain * 2;
  return 0;
}

function playCard(index) {
  if (G.screen !== 'play' || G.busy || G.paused || G.help) return;
  const card = G.hand[index];
  if (!card) return;
  if (card.cost > G.energy) { sfx.denied(); G.log = `Not enough energy for ${card.name} (cost ${card.cost}).`; return; }
  G.energy -= card.cost;
  G.hand.splice(index, 1);
  G.discard.push(card);
  G.played.push(card);
  G.stats.cards++;

  const continues = G.chainSuit && (card.suit === 'star' || G.chainSuit === 'star' || card.suit === G.chainSuit);
  const bonus = continues ? G.chain * 2 : 0;
  if (continues) {
    G.chain++;
    if (card.suit !== 'star') G.chainSuit = card.suit;
    G.stats.bestChain = Math.max(G.stats.bestChain, G.chain);
    if (G.chain >= 2) { banner(`CHAIN x${G.chain + 1}`, `+${bonus} bonus on ${card.name}`, SUITS[card.suit].color); sfx.chain(G.chain); }
  } else {
    G.chain = 1;
    G.chainSuit = card.suit;
  }
  sfx.playCard(card.suit);
  const suit = SUITS[card.suit];
  const weak = card.suit !== 'star' && suit.beats === G.enemy.affinity;
  const value = card.value + bonus;

  if (card.kind === 'strike' || card.kind === 'shatter' || card.kind === 'drain') {
    const total = value + (weak ? 3 : 0);
    damageEnemy(total, card.kind === 'shatter');
    floater(838, 168, `-${total}${weak ? ' WEAKNESS!' : ''}`, weak ? '#ffd166' : '#ffffff', weak ? 36 : 32);
    if (card.kind === 'drain') healPlayer(Math.ceil(value / 2));
    G.score += total * 10 + (weak ? 50 : 0) + G.chain * 15;
  } else if (card.kind === 'burn') {
    G.enemy.burn += value;
    floater(838, 168, `BURN ${value}`, '#ff9e5e', 30);
    burst(640, 165, '#ff7a3c', 30);
    G.score += value * 12;
  } else if (card.kind === 'guard') {
    G.player.shield += value;
    floater(150, 470, `SHIELD +${value}`, '#9be7ff', 26);
    sfx.guard();
    G.score += value * 4;
  } else if (card.kind === 'mend') {
    healPlayer(value);
    G.score += value * 4;
  } else if (card.kind === 'draw') {
    drawCards(value);
    floater(640, 430, `DRAW ${value}`, '#c8f2ff', 26);
  } else if (card.kind === 'surge') {
    G.energy += value;
    floater(150, 430, `ENERGY +${value}`, '#ffd166', 26);
  } else if (card.kind === 'focus') {
    drawCards(2);
    G.energy += 1;
    floater(640, 430, 'DRAW 2 · ENERGY +1', '#fff3c4', 24);
  }
  if (card.draw) drawCards(card.draw);
  G.log = `${card.name}${bonus ? ` (chain +${bonus})` : ''}${weak ? ' — weakness!' : ''}`;
  say(G.log);
  checkEnd();
}

function damageEnemy(amount, pierce = false) {
  let left = amount;
  if (!pierce && G.enemy.shield > 0) {
    const absorbed = Math.min(G.enemy.shield, left);
    G.enemy.shield -= absorbed;
    left -= absorbed;
    if (absorbed) floater(760, 250, `shield -${absorbed}`, '#9be7ff', 20);
  }
  G.enemy.hp = Math.max(0, G.enemy.hp - left);
  G.stats.damage += left;
  G.enemyFlash = 0.35;
  G.shake = Math.max(G.shake, amount >= 12 ? 10 : 5);
  burst(640, 165, '#ffb26b', amount >= 12 ? 44 : 24);
  sfx.hit(amount >= 12);
}

function damagePlayer(amount, pierce = false) {
  let left = amount;
  if (!pierce && G.player.shield > 0) {
    const absorbed = Math.min(G.player.shield, left);
    G.player.shield -= absorbed;
    left -= absorbed;
  }
  G.player.hp = Math.max(0, G.player.hp - left);
  if (left > 0) { G.playerFlash = 0.35; G.shake = Math.max(G.shake, 7); sfx.hurt(); }
  floater(150, 500, left > 0 ? `-${left}` : 'BLOCKED', left > 0 ? '#ff8fa3' : '#9be7ff', 30);
}

function healPlayer(amount) {
  const before = G.player.hp;
  G.player.hp = Math.min(G.player.maxHp, G.player.hp + amount);
  floater(150, 470, `+${G.player.hp - before} LIFE`, '#a7f3a0', 26);
  burst(150, 545, '#a7f3a0', 22, 170);
  sfx.heal();
}

function endTurn() {
  if (G.screen !== 'play' || G.busy || G.paused || G.help) return;
  G.busy = true;
  G.stats.turns++;
  G.discard.push(...G.hand);
  G.hand = [];
  sfx.turn();
  setTimeout(enemyTurn, 550);
}

function enemyTurn() {
  if (G.screen !== 'play') return;
  G.enemy.shield = 0;
  if (G.enemy.burn > 0) {
    G.enemy.hp = Math.max(0, G.enemy.hp - G.enemy.burn);
    floater(640, 210, `BURN -${G.enemy.burn}`, '#ff9e5e', 28);
    burst(640, 165, '#ff7a3c', 26);
    if (checkEnd()) return;
  }
  const move = G.intent;
  banner(`${G.enemy.short.toUpperCase()}: ${move.label.toUpperCase()}`, '', G.enemy.hue);
  setTimeout(() => {
    if (G.screen !== 'play') return;
    if (move.kind === 'attack') {
      const hits = move.hits || 1;
      for (let i = 0; i < hits; i++) {
        setTimeout(() => { if (G.screen === 'play') { damagePlayer(move.value + G.enemy.charge); checkEnd(); } }, i * 380);
      }
      G.enemy.charge = 0;
      setTimeout(nextTurn, hits * 380 + 420);
    } else if (move.kind === 'guard') {
      G.enemy.shield += move.value;
      floater(640, 250, `SHIELD +${move.value}`, '#9be7ff', 26);
      sfx.guard();
      setTimeout(nextTurn, 650);
    } else if (move.kind === 'charge') {
      G.enemy.charge += move.value;
      floater(640, 250, `NEXT ATTACK +${move.value}`, '#ffd166', 24);
      burst(640, 165, G.enemy.hue, 30);
      setTimeout(nextTurn, 650);
    } else if (move.kind === 'burn') {
      G.player.burn += move.value;
      floater(150, 470, `BURNED ${move.value}`, '#ff9e5e', 26);
      sfx.hurt();
      setTimeout(nextTurn, 650);
    } else if (move.kind === 'mend') {
      G.enemy.hp = Math.min(G.enemy.maxHp, G.enemy.hp + move.value);
      floater(640, 210, `+${move.value} LIFE`, '#a7f3a0', 26);
      sfx.heal();
      setTimeout(nextTurn, 650);
    }
  }, 620);
}

function nextTurn() {
  if (G.screen !== 'play' || checkEnd()) return;
  G.turn++;
  chooseIntent();
  beginPlayerTurn();
  banner(`YOUR TURN ${G.turn}`, `Energy ${G.energyMax} · ${G.enemy.short} plans ${G.intent.label}`, '#ffffff');
}

function checkEnd() {
  if (G.enemy && G.enemy.hp <= 0 && G.screen === 'play') {
    G.score += 500 + G.player.hp * 10;
    burst(640, 165, '#ffd166', 90, 420);
    if (G.duel >= KEEPERS.length - 1) {
      G.screen = 'win';
      G.score += 1000;
      sfx.win();
      say('Victory. The Ashen Court is yours.');
    } else {
      G.rewardChoices = shuffle(rewardPool().slice()).slice(0, 3)
        .map((c, i) => ({ ...c, uid: `r${G.duel}-${i}-${c.id}` }));
      G.screen = 'reward';
      sfx.win();
      say(`${G.enemy.short} defeated. Choose a reward card.`);
    }
    G.busy = false;
    return true;
  }
  if (G.player && G.player.hp <= 0 && G.screen === 'play') {
    G.screen = 'loss';
    sfx.lose();
    say('Defeat. The court keeps its crown.');
    G.busy = false;
    return true;
  }
  return false;
}

function chooseReward(i) {
  const card = G.rewardChoices[i];
  if (!card) return;
  G.deck.push(card);
  shuffle(G.deck);
  G.player.hp = Math.min(G.player.maxHp, G.player.hp + 8);
  G.player.burn = 0;
  G.score += 150;
  sfx.heal();
  startDuel(G.duel + 1);
}

// ---------- drawing helpers ----------

function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size = 18, color = '#fff', align = 'center', weight = 700, font = 'Georgia, serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, color, lh = size * 1.25) {
  ctx.font = `600 ${size}px Verdana, sans-serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if (ctx.measureText(`${line} ${w}`).width > maxW && line) { lines.push(line); line = w; }
    else line = line ? `${line} ${w}` : w;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(l, x, y + i * lh, size, color, 'center', 600, 'Verdana, sans-serif'));
  return lines.length;
}
function shadowText(str, x, y, size, color, align = 'center', weight = 800) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  text(str, x, y, size, color, align, weight);
  ctx.restore();
}

function drawBackground() {
  const g = ctx.createRadialGradient(640, 330, 80, 640, 360, 820);
  g.addColorStop(0, '#3d1e33');
  g.addColorStop(0.45, '#251226');
  g.addColorStop(1, '#0d0714');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // arched court windows
  for (let i = 0; i < 5; i++) {
    const x = 110 + i * 265;
    const wg = ctx.createLinearGradient(x, 40, x, 430);
    wg.addColorStop(0, 'rgba(255,166,88,0.20)');
    wg.addColorStop(1, 'rgba(120,40,90,0.03)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(x - 62, 430);
    ctx.lineTo(x - 62, 150);
    ctx.quadraticCurveTo(x, 30, x + 62, 150);
    ctx.lineTo(x + 62, 430);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // the great table
  ctx.save();
  ctx.translate(640, 405);
  ctx.scale(1, 0.42);
  const tg = ctx.createRadialGradient(0, 0, 60, 0, 0, 560);
  tg.addColorStop(0, '#5a2d3a');
  tg.addColorStop(0.7, '#3a1b2c');
  tg.addColorStop(1, '#22101f');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.arc(0, 0, 560, 0, 6.284); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 545, 0, 6.284); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,209,102,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 470, 0, 6.284); ctx.stroke();
  ctx.restore();
  // suit sigils etched on the table
  const sigils = ['ember', 'thorn', 'tide', 'star'];
  sigils.forEach((s, i) => {
    const a = G.time * 0.05 + i * Math.PI / 2;
    text(SUITS[s].glyph, 640 + Math.cos(a) * 300, 405 + Math.sin(a) * 118, 34, SUITS[s].color + '55');
  });
  for (const e of G.embers) {
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(G.time + e.drift));
    ctx.fillStyle = e.hue;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.284); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPortrait(x, y, r, who, flash) {
  ctx.save();
  ctx.translate(x, y);
  const halo = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.7);
  halo.addColorStop(0, who.hue + '66');
  halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, 6.284); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.284); ctx.clip();
  const bg = ctx.createLinearGradient(0, -r, 0, r);
  bg.addColorStop(0, who.robe);
  bg.addColorStop(1, '#140a18');
  ctx.fillStyle = bg;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  // robe / shoulders
  ctx.fillStyle = who.robe;
  ctx.beginPath();
  ctx.moveTo(-r * 0.95, r);
  ctx.quadraticCurveTo(-r * 0.8, r * 0.25, -r * 0.3, r * 0.18);
  ctx.lineTo(r * 0.3, r * 0.18);
  ctx.quadraticCurveTo(r * 0.8, r * 0.25, r * 0.95, r);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = who.hue;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.18); ctx.lineTo(0, r * 0.62); ctx.lineTo(r * 0.3, r * 0.18); ctx.stroke();
  // hair behind face
  ctx.fillStyle = who.hair;
  ctx.beginPath(); ctx.ellipse(0, -r * 0.28, r * 0.46, r * 0.62, 0, 0, 6.284); ctx.fill();
  // face
  ctx.fillStyle = who.skin;
  ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.33, r * 0.42, 0, 0, 6.284); ctx.fill();
  // hair sweep
  ctx.fillStyle = who.hair;
  ctx.beginPath(); ctx.ellipse(0, -r * 0.62, r * 0.36, r * 0.2, 0, Math.PI, 6.284); ctx.fill();
  // eyes + mouth
  ctx.fillStyle = '#241318';
  ctx.beginPath(); ctx.ellipse(-r * 0.13, -r * 0.32, r * 0.045, r * 0.07, 0, 0, 6.284); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.13, -r * 0.32, r * 0.045, r * 0.07, 0, 0, 6.284); ctx.fill();
  ctx.strokeStyle = '#8a4a3a';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, -r * 0.08, r * 0.11, 0.25, Math.PI - 0.25); ctx.stroke();
  if (who.crown) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    const cw = r * 0.62, cy = -r * 0.86;
    ctx.moveTo(-cw / 2, cy + r * 0.22);
    for (let i = 0; i <= 4; i++) {
      ctx.lineTo(-cw / 2 + (cw / 4) * i, cy + (i % 2 ? r * 0.2 : 0));
    }
    ctx.lineTo(cw / 2, cy + r * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath(); ctx.arc(0, cy + r * 0.13, r * 0.06, 0, 6.284); ctx.fill();
  }
  if (who.helm) {
    ctx.strokeStyle = '#cfd8e3';
    ctx.lineWidth = r * 0.09;
    ctx.beginPath(); ctx.arc(0, -r * 0.34, r * 0.42, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.98);
    ctx.quadraticCurveTo(r * 0.34, -r * 0.72, r * 0.1, -r * 0.58);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.74, 0, -r * 0.98);
    ctx.fill();
  }
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,70,60,${Math.min(0.55, flash)})`;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  }
  ctx.restore();
  ctx.strokeStyle = who.hue;
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.284); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, y, r + 6, 0, 6.284); ctx.stroke();
}

const PLAYER_LOOK = { hue: '#ffb26b', robe: '#31435f', skin: '#e8b48c', hair: '#2a1a12', helm: true };
const QUEEN_LOOK = { ...KEEPERS[2], crown: true };

function hpBar(x, y, w, hp, maxHp, color) {
  rr(x - w / 2, y, w, 20, 10);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  const frac = Math.max(0, hp / maxHp);
  if (frac > 0) {
    const g = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
    g.addColorStop(0, color);
    g.addColorStop(1, '#ffd166');
    rr(x - w / 2 + 2, y + 2, (w - 4) * frac, 16, 8);
    ctx.fillStyle = g; ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,209,102,0.7)';
  ctx.lineWidth = 1.5;
  rr(x - w / 2, y, w, 20, 10); ctx.stroke();
  text(`${hp} / ${maxHp} LIFE`, x, y + 10.5, 13, '#fff', 'center', 800, 'Verdana, sans-serif');
}

function drawCardFace(x, y, w, h, card, opts = {}) {
  const suit = SUITS[card.suit];
  ctx.save();
  ctx.translate(x, y);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = opts.glow ? 26 : 12;
  ctx.shadowOffsetY = 6;
  if (opts.glow) ctx.shadowColor = suit.color;
  const body = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  body.addColorStop(0, '#fff8ea');
  body.addColorStop(0.55, suit.pale);
  body.addColorStop(1, '#f3dfc2');
  rr(-w / 2, -h / 2, w, h, 14);
  ctx.fillStyle = body; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = card.rarity === 'epic' ? '#ffd166' : suit.deep;
  ctx.lineWidth = card.rarity === 'epic' ? 4 : 2.6;
  rr(-w / 2, -h / 2, w, h, 14); ctx.stroke();
  rr(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 10);
  ctx.strokeStyle = suit.color + '88';
  ctx.lineWidth = 1.4; ctx.stroke();
  // art window
  const compact = h < 150;
  const aw = w - 26, ah = h * (compact ? 0.3 : 0.4);
  const art = ctx.createRadialGradient(0, -h * 0.14, 6, 0, -h * 0.14, aw * 0.75);
  art.addColorStop(0, suit.color);
  art.addColorStop(1, suit.deep);
  rr(-aw / 2, -h / 2 + 34, aw, ah, 10);
  ctx.fillStyle = art; ctx.fill();
  ctx.save();
  rr(-aw / 2, -h / 2 + 34, aw, ah, 10); ctx.clip();
  for (let i = 0; i < 14; i++) {
    const px = ((i * 53) % aw) - aw / 2;
    const py = -h / 2 + 34 + ((i * 37) % ah);
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px, py, 2.2, 0, 6.284); ctx.fill();
  }
  ctx.globalAlpha = 1;
  shadowText(suit.glyph, 0, -h / 2 + 34 + ah / 2 + 2, h * 0.3, '#ffffff');
  ctx.restore();
  // cost orb
  ctx.beginPath(); ctx.arc(-w / 2 + 19, -h / 2 + 19, 16, 0, 6.284);
  const cg = ctx.createRadialGradient(-w / 2 + 13, -h / 2 + 12, 2, -w / 2 + 19, -h / 2 + 19, 17);
  cg.addColorStop(0, '#ffe9a8'); cg.addColorStop(1, '#d98a1f');
  ctx.fillStyle = cg; ctx.fill();
  ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 2; ctx.stroke();
  text(String(card.cost), -w / 2 + 19, -h / 2 + 20, 19, '#4a2a00', 'center', 900, 'Verdana, sans-serif');
  // suit + rarity top right
  text(suit.glyph, w / 2 - 19, -h / 2 + 19, 22, suit.deep);
  // name
  const nameSize = w > 150 ? 19 : w > 110 ? 15.5 : 12.5;
  text(card.name.toUpperCase(), 0, -h / 2 + 34 + ah + (compact ? 15 : 17), nameSize, '#33241a', 'center', 800);
  if (!compact) text(`${suit.name.toUpperCase()} · ${card.rarity.toUpperCase()}`, 0, -h / 2 + 34 + ah + 36, 10.5, suit.deep, 'center', 800, 'Verdana, sans-serif');
  // value badge + rules
  const kindWord = { strike: 'DMG', shatter: 'PIERCE', drain: 'DRAIN', guard: 'SHIELD', mend: 'HEAL', burn: 'BURN', draw: 'DRAW', surge: 'ENERGY', focus: 'FOCUS' }[card.kind];
  const badgeTop = compact ? h / 2 - 28 : h / 2 - 58;
  rr(-w / 2 + 12, badgeTop, w - 24, 24, 12);
  ctx.fillStyle = suit.deep; ctx.fill();
  text(`${card.value} ${kindWord}`, 0, badgeTop + 12.5, compact ? 12 : 14, '#fff', 'center', 900, 'Verdana, sans-serif');
  if (h > 170) wrap(card.text, 0, h / 2 - 24, w - 22, 10.5, '#5a4232', 13);
  if (opts.dim) {
    rr(-w / 2, -h / 2, w, h, 14);
    ctx.fillStyle = 'rgba(20,10,24,0.52)'; ctx.fill();
  }
  if (opts.key != null) {
    ctx.beginPath(); ctx.arc(w / 2 - 15, h / 2 - 15, 11, 0, 6.284);
    ctx.fillStyle = 'rgba(20,10,24,0.82)'; ctx.fill();
    text(String(opts.key), w / 2 - 15, h / 2 - 14.5, 12, '#ffd166', 'center', 900, 'Verdana, sans-serif');
  }
  ctx.restore();
}

function drawCardBack(x, y, w, h, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, '#4a1f3d');
  g.addColorStop(1, '#1d0f26');
  rr(-w / 2, -h / 2, w, h, 12);
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2.4;
  rr(-w / 2, -h / 2, w, h, 12); ctx.stroke();
  rr(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 9);
  ctx.strokeStyle = 'rgba(255,209,102,0.45)';
  ctx.lineWidth = 1.3; ctx.stroke();
  text('◆', 0, -h * 0.16, h * 0.3, '#ff7a3c');
  text('EMBERFALL', 0, h * 0.22, Math.max(9, w * 0.11), '#ffd166', 'center', 800, 'Verdana, sans-serif');
  ctx.restore();
}

function button(x, y, w, h, label, action, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (opts.ghost) { g.addColorStop(0, 'rgba(40,22,48,0.9)'); g.addColorStop(1, 'rgba(24,12,32,0.9)'); }
  else { g.addColorStop(0, hover ? '#ffb26b' : '#ff8a4a'); g.addColorStop(1, hover ? '#e85d2a' : '#c74a1e'); }
  rr(x, y, w, h, h / 2);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = hover ? 3 : 2;
  rr(x, y, w, h, h / 2); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 19, opts.ghost ? '#ffd9b0' : '#fff7ea', 'center', 800, 'Verdana, sans-serif');
  buttons.push({ x, y, w, h, action });
  return hover;
}

function pill(x, y, label, color, size = 14) {
  ctx.font = `800 ${size}px Verdana, sans-serif`;
  const w = ctx.measureText(label).width + 30;
  rr(x - w / 2, y - 16, w, 32, 16);
  ctx.fillStyle = 'rgba(16,8,22,0.82)'; ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.8;
  rr(x - w / 2, y - 16, w, 32, 16); ctx.stroke();
  text(label, x, y + 1, size, color, 'center', 800, 'Verdana, sans-serif');
  return w;
}

// ---------- screens ----------

function drawTitle() {
  drawPortrait(215, 330, 105, PLAYER_LOOK, 0);
  text('THE EMBER KNIGHT', 215, 472, 15, '#ffb26b', 'center', 800, 'Verdana, sans-serif');
  drawPortrait(1065, 330, 105, QUEEN_LOOK, 0);
  text('SERAPHELLE, ASHEN QUEEN', 1065, 472, 15, '#ff9e5e', 'center', 800, 'Verdana, sans-serif');
  const fan = [CARD_BY_ID['inferno-arc'], CARD_BY_ID['starfall'], CARD_BY_ID['sap-drain']];
  fan.forEach((card, i) => {
    const bob = Math.sin(G.time * 1.4 + i * 2.1) * 7;
    drawCardFace(640 + (i - 1) * 168, 408 + bob + Math.abs(i - 1) * 16, 164, 234, card, { rot: (i - 1) * 0.14, glow: i === 1 });
  });
  shadowText('EMBERFALL', 640, 108, 92, '#ffd166');
  text('D U E L   O F   T H E   A S H E N   C O U R T', 640, 162, 21, '#ffe9c9', 'center', 700, 'Verdana, sans-serif');
  text('Chain one suit to grow stronger. Strike the weakness. Outlast three keepers.', 640, 196, 18, '#e8d5ff', 'center', 600, 'Verdana, sans-serif');
  pill(452, 238, '3 DUELS', '#7ed957');
  pill(640, 238, 'SUIT CHAINS x5', '#ffd166');
  pill(838, 238, 'WEAKNESS +3', '#ff9e5e');
  button(515, 580, 250, 58, '▶  BEGIN THE DUEL', () => { sfx.ensure(); sfx.startPad(); newRun(); }, { size: 20 });
  button(545, 650, 190, 42, 'HOW TO PLAY', () => { G.help = true; }, { ghost: true, size: 15 });
}

function handLayout() {
  const n = G.hand.length;
  const w = 138, h = 196;
  const spread = Math.min(108, n > 1 ? 640 / (n - 1) : 0);
  const startX = 640 - ((n - 1) * spread) / 2;
  return G.hand.map((card, i) => ({
    card, w, h,
    x: startX + i * spread,
    y: 598 + Math.abs(i - (n - 1) / 2) * 7,
    rot: (i - (n - 1) / 2) * 0.045,
  }));
}

function intentLabel() {
  const m = G.intent;
  if (!m) return '';
  if (m.kind === 'attack') return `INTENT: ${m.label} — ${m.value + G.enemy.charge} DMG${m.hits ? ` x${m.hits}` : ''}`;
  if (m.kind === 'guard') return `INTENT: ${m.label} — +${m.value} SHIELD`;
  if (m.kind === 'charge') return `INTENT: ${m.label} — NEXT ATTACK +${m.value}`;
  if (m.kind === 'burn') return `INTENT: ${m.label} — BURN ${m.value}`;
  return `INTENT: ${m.label} — HEAL ${m.value}`;
}

function drawPlay() {
  const e = G.enemy, p = G.player;
  // top bar
  rr(0, 0, W, 52, 0);
  ctx.fillStyle = 'rgba(12,6,18,0.78)'; ctx.fill();
  text(`DUEL ${G.duel + 1} / 3`, 92, 27, 16, '#ffd166', 'center', 900, 'Verdana, sans-serif');
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(168 + i * 26, 26, 8, 0, 6.284);
    ctx.fillStyle = i < G.duel ? '#7ed957' : i === G.duel ? '#ffd166' : 'rgba(255,255,255,0.22)';
    ctx.fill();
  }
  text(`TURN ${G.turn}`, 330, 27, 16, '#fff', 'center', 800, 'Verdana, sans-serif');
  shadowText('EMBERFALL', 640, 27, 24, '#ffd166');
  text(`SCORE ${G.score.toLocaleString()}`, 905, 27, 17, '#ffe9c9', 'center', 900, 'Verdana, sans-serif');
  button(1052, 8, 62, 36, G.paused ? '▶' : 'II', () => { G.paused = !G.paused; }, { ghost: true, size: 15 });
  button(1122, 8, 62, 36, sfx.muted ? '♪✕' : '♪', () => { sfx.ensure(); sfx.toggleMute(); }, { ghost: true, size: 16 });
  button(1192, 8, 62, 36, '?', () => { G.help = true; }, { ghost: true, size: 17 });

  // enemy hand (backs) top-left, deck piles top-right
  text(`${e.short.toUpperCase()}'S HAND`, 225, 76, 13, '#e8d5ff', 'center', 800, 'Verdana, sans-serif');
  for (let i = 0; i < 5; i++) drawCardBack(140 + i * 44, 138, 76, 108, (i - 2) * 0.09);
  drawCardBack(1115, 138, 82, 116, 0.05);
  text(`DECK ${G.deck.length}`, 1115, 212, 13, '#ffe9c9', 'center', 800, 'Verdana, sans-serif');
  if (G.discard.length) drawCardFace(1018, 138, 82, 116, G.discard[G.discard.length - 1], { rot: -0.06 });
  else drawCardBack(1018, 138, 82, 116, -0.06);
  text(`DISCARD ${G.discard.length}`, 1018, 212, 13, '#cbb8dd', 'center', 800, 'Verdana, sans-serif');

  // enemy portrait + life + intent
  const look = G.duel === 2 ? QUEEN_LOOK : e;
  drawPortrait(640, 158, 66, look, G.enemyFlash);
  shadowText(e.name.toUpperCase(), 640, 72, 21, e.hue);
  hpBar(640, 236, 330, e.hp, e.maxHp, '#e84a5f');
  const weak = weaknessSuit(e.affinity);
  pill(640, 282, `${SUITS[e.affinity].glyph} ${SUITS[e.affinity].name.toUpperCase()} KEEPER · WEAK TO ${SUITS[weak].glyph} ${SUITS[weak].name.toUpperCase()} (+3)`, SUITS[weak].color, 13);
  if (e.shield > 0) pill(430, 236, `SHIELD ${e.shield}`, '#9be7ff', 14);
  if (e.burn > 0) pill(850, 236, `BURN ${e.burn}/TURN`, '#ff9e5e', 14);
  pill(640, 322, intentLabel(), '#ff8fa3', 15);

  // cards played this turn, centre table
  if (G.played.length) {
    const n = Math.min(G.played.length, 5);
    G.played.slice(-5).forEach((card, i) => {
      drawCardFace(640 + (i - (n - 1) / 2) * 100, 406, 92, 130, card, { rot: (i - (n - 1) / 2) * 0.07, glow: i === n - 1 });
    });
  } else {
    text('Play cards from your hand — same suit back to back builds your chain.', 640, 412, 16, 'rgba(255,233,201,0.75)', 'center', 600, 'Verdana, sans-serif');
  }
  if (G.chain >= 1) {
    const cs = SUITS[G.chainSuit];
    pill(268, 392, `CHAIN x${G.chain + 1} ${cs.glyph} ${cs.name.toUpperCase()}`, cs.color, 16);
    text(`next ${cs.name} or Star card: +${G.chain * 2}`, 268, 424, 13, '#ffe9c9', 'center', 600, 'Verdana, sans-serif');
  }
  if (G.log) text(G.log, 640, 486, 13.5, '#e8d5ff', 'center', 600, 'Verdana, sans-serif');

  // player panel
  drawPortrait(112, 560, 52, PLAYER_LOOK, G.playerFlash);
  text('YOU', 112, 492, 15, '#ffb26b', 'center', 900, 'Verdana, sans-serif');
  hpBar(112, 622, 196, p.hp, p.maxHp, '#58c472');
  if (p.shield > 0) pill(112, 658, `SHIELD ${p.shield}`, '#9be7ff', 12);
  if (p.burn > 0 && p.shield === 0) pill(112, 658, `BURN ${p.burn}/TURN`, '#ff9e5e', 12);
  text('ENERGY', 40, 692, 11, '#ffd166', 'center', 900, 'Verdana, sans-serif');
  for (let i = 0; i < G.energyMax; i++) {
    ctx.beginPath(); ctx.arc(128 + (i - (G.energyMax - 1) / 2) * 28, 692, 10, 0, 6.284);
    const on = i < G.energy;
    const og = ctx.createRadialGradient(124 + (i - (G.energyMax - 1) / 2) * 28, 688, 2, 128 + (i - (G.energyMax - 1) / 2) * 28, 692, 11);
    og.addColorStop(0, on ? '#fff3c4' : '#4a3a52');
    og.addColorStop(1, on ? '#e89b1f' : '#241a2e');
    ctx.fillStyle = og; ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6; ctx.stroke();
  }

  // player hand
  const layout = handLayout();
  G.hoverCard = -1;
  layout.forEach((slot, i) => {
    if (Math.abs(G.mouse.x - slot.x) < slot.w / 2 && Math.abs(G.mouse.y - slot.y) < slot.h / 2 + 30) G.hoverCard = i;
  });
  layout.forEach((slot, i) => {
    const hover = i === G.hoverCard && !G.busy;
    const afford = slot.card.cost <= G.energy;
    drawCardFace(slot.x, slot.y - (hover ? 42 : 0), slot.w, slot.h, slot.card, {
      rot: hover ? 0 : slot.rot, glow: hover && afford, dim: !afford, key: i + 1,
    });
    if (hover && afford) {
      const bonus = chainBonus(slot.card);
      const weakHit = slot.card.suit !== 'star' && SUITS[slot.card.suit].beats === e.affinity;
      if (bonus || weakHit) pill(slot.x, slot.y - slot.h / 2 - 66, `${bonus ? `CHAIN +${bonus}` : ''}${bonus && weakHit ? ' · ' : ''}${weakHit ? 'WEAKNESS +3' : ''}`, '#ffd166', 13);
    }
  });
  text('YOUR HAND — click a card or press 1-8', 640, 710, 12, 'rgba(255,233,201,0.8)', 'center', 800, 'Verdana, sans-serif');

  button(1058, 548, 190, 58, G.busy ? 'KEEPER ACTS…' : 'END TURN ⏎', endTurn, { size: 18 });
  text('Shield fades at your next turn.', 1153, 626, 12.5, '#cbb8dd', 'center', 600, 'Verdana, sans-serif');
  text('Energy grows every 3 turns.', 1153, 646, 12.5, '#cbb8dd', 'center', 600, 'Verdana, sans-serif');
}

function drawReward() {
  shadowText(`${G.enemy.short.toUpperCase()} FALLS!`, 640, 110, 54, '#ffd166');
  text('The court yields a card. Choose one for your deck — and mend 8 life.', 640, 162, 19, '#ffe9c9', 'center', 600, 'Verdana, sans-serif');
  pill(640, 206, `LIFE ${G.player.hp}/${G.player.maxHp} · SCORE ${G.score.toLocaleString()} · NEXT: ${KEEPERS[G.duel + 1].name.toUpperCase()}`, '#7ed957', 14);
  G.rewardChoices.forEach((card, i) => {
    const x = 640 + (i - 1) * 268;
    const hover = Math.abs(G.mouse.x - x) < 100 && Math.abs(G.mouse.y - 420) < 150;
    const bob = Math.sin(G.time * 1.6 + i * 2) * 6;
    drawCardFace(x, 420 + bob - (hover ? 14 : 0), 196, 278, card, { glow: hover, key: i + 1 });
    buttons.push({ x: x - 98, y: 420 - 139, w: 196, h: 278, action: () => chooseReward(i) });
  });
  text('Click a card, or press 1 · 2 · 3', 640, 616, 16, '#e8d5ff', 'center', 700, 'Verdana, sans-serif');
}

function drawEnd(win) {
  if (win) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + G.time * 0.12;
      ctx.save();
      ctx.translate(640, 300);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(255,209,102,0.13)';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(520, -26); ctx.lineTo(520, 26);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    drawPortrait(640, 268, 92, PLAYER_LOOK, 0);
    shadowText('THE COURT IS YOURS', 640, 420, 58, '#ffd166');
    text('Seraphelle bows. The ember crown passes to the knight who chained fire, thorn, tide and star.', 640, 466, 18, '#ffe9c9', 'center', 600, 'Verdana, sans-serif');
  } else {
    drawPortrait(640, 268, 92, QUEEN_LOOK, 0);
    const broken = CARD_BY_ID['starfall'];
    drawCardFace(448, 300, 120, 170, broken, { rot: -0.5, dim: true });
    drawCardFace(832, 300, 120, 170, CARD_BY_ID['inferno-arc'], { rot: 0.5, dim: true });
    shadowText('THE COURT KEEPS ITS CROWN', 640, 420, 50, '#ff8fa3');
    text(`You fell in duel ${G.duel + 1} against ${G.enemy ? G.enemy.name : 'the court'}. Chain earlier, guard the big intent, strike the weakness.`, 640, 466, 18, '#ffe9c9', 'center', 600, 'Verdana, sans-serif');
  }
  const s = G.stats;
  pill(640, 522, `SCORE ${G.score.toLocaleString()} · DAMAGE ${s.damage} · BEST CHAIN x${s.bestChain + 1} · CARDS ${s.cards} · TURNS ${s.turns}`, '#ffd166', 15);
  button(520, 562, 240, 56, win ? '▶  PLAY AGAIN' : '▶  TRY AGAIN', () => { sfx.ensure(); sfx.startPad(); newRun(); }, { size: 19 });
  button(545, 634, 190, 42, 'TITLE SCREEN', () => { G.screen = 'title'; }, { ghost: true, size: 15 });
}

function drawHelp() {
  ctx.fillStyle = 'rgba(8,4,14,0.78)';
  ctx.fillRect(0, 0, W, H);
  rr(300, 84, 680, 552, 22);
  const g = ctx.createLinearGradient(0, 84, 0, 636);
  g.addColorStop(0, '#2c1836');
  g.addColorStop(1, '#180d22');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5;
  rr(300, 84, 680, 552, 22); ctx.stroke();
  shadowText('HOW TO PLAY', 640, 132, 38, '#ffd166');
  const lines = [
    ['GOAL', 'Defeat three keepers of the Ashen Court in a row. Win a duel, draft a stronger card, mend 8 life.'],
    ['YOUR TURN', 'You draw to 5 cards and gain energy (3, growing to 5). Click a card or press 1-8 to play it. Enter ends your turn.'],
    ['THE CHAIN', 'Play cards of the same suit back to back: each chained card gains +2, then +4, then +6… Star cards keep any chain alive.'],
    ['WEAKNESS', 'Ember beats Thorn, Thorn beats Tide, Tide beats Ember. Hitting a keeper\'s weakness deals +3 bonus damage.'],
    ['INTENT', 'The keeper\'s next move is always shown. Guard before a big hit, race them when they charge or mend.'],
    ['SHIELD & BURN', 'Shield absorbs damage, then fades at the start of your next turn. Burn deals damage every turn until the duel ends.'],
    ['KEYS', '1-8 play card · Enter end turn · H help · P pause · M mute · R restart'],
  ];
  let y = 182;
  for (const [head, body] of lines) {
    text(head, 348, y, 15, '#ffd166', 'left', 900, 'Verdana, sans-serif');
    const n = wrap(body, 690, y - 2, 470, 14.5, '#f3e9ff', 19);
    y += Math.max(34, n * 19 + 14);
  }
  button(545, 566, 190, 46, 'CLOSE  (H)', () => { G.help = false; }, { size: 16 });
}

function drawPaused() {
  ctx.fillStyle = 'rgba(8,4,14,0.72)';
  ctx.fillRect(0, 0, W, H);
  shadowText('PAUSED', 640, 300, 56, '#ffd166');
  button(530, 352, 220, 54, '▶  RESUME', () => { G.paused = false; }, { size: 18 });
  button(530, 420, 220, 48, 'RESTART RUN', () => { G.paused = false; newRun(); }, { ghost: true, size: 16 });
}

// ---------- input ----------

function toGame(ev) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / W, rect.height / H);
  const ox = (rect.width - W * scale) / 2;
  const oy = (rect.height - H * scale) / 2;
  return { x: (ev.clientX - rect.left - ox) / scale, y: (ev.clientY - rect.top - oy) / scale };
}
canvas.addEventListener('pointermove', (ev) => { G.mouse = toGame(ev); });
canvas.addEventListener('pointerdown', (ev) => {
  sfx.ensure();
  G.mouse = toGame(ev);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h) {
      sfx.click();
      b.action();
      return;
    }
  }
  if (G.screen === 'play' && G.hoverCard >= 0) playCard(G.hoverCard);
});
window.addEventListener('keydown', (ev) => {
  sfx.ensure();
  const k = ev.key.toLowerCase();
  if (k === 'h') { G.help = !G.help; return; }
  if (k === 'm') { sfx.toggleMute(); return; }
  if (G.help) { if (k === 'escape' || k === 'enter') G.help = false; return; }
  if (k === 'p' && G.screen === 'play') { G.paused = !G.paused; return; }
  if (k === 'r' && G.screen !== 'title') { G.paused = false; newRun(); return; }
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { sfx.startPad(); newRun(); return; }
  if ((G.screen === 'win' || G.screen === 'loss') && k === 'enter') { sfx.startPad(); newRun(); return; }
  if (G.screen === 'reward' && ['1', '2', '3'].includes(k)) { chooseReward(Number(k) - 1); return; }
  if (G.screen === 'play' && !G.paused) {
    if (k === 'enter' || k === ' ') { ev.preventDefault(); endTurn(); }
    const n = Number(k);
    if (n >= 1 && n <= 8) playCard(n - 1);
  }
});

// ---------- staged screenshots (real renders of this code) ----------

function stageShot(name) {
  G.frozen = true;
  G.time = 2.4;
  if (name === 'title') { G.screen = 'title'; return; }
  newRun();
  if (name === 'play') {
    startDuel(1);
    G.turn = 4;
    G.score = 1240;
    G.enemy.hp = 27; G.enemy.shield = 6; G.enemy.burn = 3;
    G.player.hp = 26; G.player.shield = 9;
    G.energy = 2; G.energyMax = 4;
    G.intent = { kind: 'attack', value: 9, label: 'Riptide Slam' };
    const byId = (id, uid) => ({ ...CARD_BY_ID[id], uid });
    G.hand = [byId('flame-lash', 'a'), byId('inferno-arc', 'b'), byId('bramble-wall', 'c'), byId('starfall', 'd'), byId('wildbloom', 'e')];
    G.played = [byId('cinder-jab', 'p1'), byId('pyre-brand', 'p2'), byId('flame-lash', 'p3')];
    G.chain = 3; G.chainSuit = 'ember';
    G.log = 'Flame Lash (chain +4) — weakness! Corvin burns for 3.';
    G.banner = null;
    G.floaters = [{ x: 838, y: 168, text: '-16 WEAKNESS!', color: '#ffd166', size: 34, t: 0.25 }];
    burst(640, 165, '#ffb26b', 34);
    G.particles.forEach((p) => { p.t = 0.3; p.x += p.vx * 0.3; p.y += p.vy * 0.3; });
    G.mouse = { x: 1153, y: 577 };
    G.discard = ['tide-dart', 'mist-veil', 'briar-spike', 'deep-current', 'cinder-jab', 'vine-whip'].map((id, i) => byId(id, `d${i}`));
    G.deck = G.deck.slice(0, 13);
  } else if (name === 'win') {
    G.duel = 2;
    G.enemy = { ...KEEPERS[2], hp: 0, maxHp: KEEPERS[2].hp, shield: 0, burn: 0, charge: 0 };
    G.player.hp = 19;
    G.score = 4860;
    G.stats = { damage: 148, bestChain: 4, cards: 31, turns: 14 };
    G.screen = 'win';
  } else if (name === 'loss') {
    G.duel = 2;
    G.enemy = { ...KEEPERS[2], hp: 17, maxHp: KEEPERS[2].hp, shield: 0, burn: 0, charge: 0 };
    G.player.hp = 0;
    G.score = 2970;
    G.stats = { damage: 121, bestChain: 3, cards: 27, turns: 13 };
    G.screen = 'loss';
  }
  G.busy = false;
}

// ---------- main loop ----------

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = G.frozen ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;
  for (const e of G.embers) {
    e.y -= e.s * dt;
    e.x += Math.sin(G.time + e.drift) * 14 * dt;
    if (e.y < -6) { e.y = H + 6; e.x = rng() * W; }
  }
  G.floaters = G.floaters.filter((f) => (f.t += dt) < 1.5);
  G.particles = G.particles.filter((p) => {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt;
    return p.t < p.life;
  });
  if (G.banner) { G.banner.t += dt; if (G.banner.t > 2.1) G.banner = null; }
  G.shake = Math.max(0, G.shake - dt * 26);
  G.enemyFlash = Math.max(0, G.enemyFlash - dt);
  G.playerFlash = Math.max(0, G.playerFlash - dt);

  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d0714';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  if (G.shake > 0) ctx.translate((rng() - 0.5) * G.shake, (rng() - 0.5) * G.shake);

  buttons = [];
  drawBackground();
  if (G.screen === 'title') drawTitle();
  else if (G.screen === 'play') drawPlay();
  else if (G.screen === 'reward') drawReward();
  else if (G.screen === 'win') drawEnd(true);
  else if (G.screen === 'loss') drawEnd(false);

  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.284); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5);
    shadowText(f.text, f.x, f.y - f.t * 46, f.size, f.color);
  }
  ctx.globalAlpha = 1;

  if (G.banner && G.screen === 'play') {
    const a = G.banner.t < 0.18 ? G.banner.t / 0.18 : G.banner.t > 1.7 ? Math.max(0, (2.1 - G.banner.t) / 0.4) : 1;
    ctx.globalAlpha = a;
    rr(30, 248, 356, G.banner.sub ? 66 : 50, 18);
    ctx.fillStyle = 'rgba(14,7,20,0.82)'; ctx.fill();
    ctx.strokeStyle = G.banner.color; ctx.lineWidth = 2;
    rr(30, 248, 356, G.banner.sub ? 66 : 50, 18); ctx.stroke();
    shadowText(G.banner.text, 208, G.banner.sub ? 272 : 274, G.banner.text.length > 22 ? 18 : 25, G.banner.color);
    if (G.banner.sub) text(G.banner.sub, 208, 297, 13, '#ffe9c9', 'center', 600, 'Verdana, sans-serif');
    ctx.globalAlpha = 1;
  }
  if (G.paused && G.screen === 'play') drawPaused();
  if (G.help) drawHelp();

  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
window.EMBERFALL = { G, newRun, playCard, endTurn, chooseReward, CARDS };
requestAnimationFrame(frame);
