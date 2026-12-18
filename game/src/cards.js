// Emberfall card catalogue: four suits, eighteen original cards, three keepers.
// The hook is the Chain: cards of one suit played back to back in a turn grow
// stronger, and every keeper is weak to one suit in the ember-thorn-tide wheel.

export const SUITS = {
  ember: { name: 'Ember', glyph: '◆', color: '#ff7a3c', deep: '#8f2d12', pale: '#ffd9b0', beats: 'thorn' },
  thorn: { name: 'Thorn', glyph: '♣', color: '#7ed957', deep: '#2c6e2e', pale: '#dcffc4', beats: 'tide' },
  tide:  { name: 'Tide',  glyph: '●', color: '#4cc9f0', deep: '#14507a', pale: '#c8f2ff', beats: 'ember' },
  star:  { name: 'Star',  glyph: '★', color: '#ffd166', deep: '#8a5a00', pale: '#fff3c4', beats: null },
};

// kind: strike (damage), guard (shield), mend (heal), draw, burn (damage over
// time on the keeper), surge (energy), drain (damage + heal), shatter (damage
// that ignores shield), focus (draw + energy).
export const CARDS = [
  { id: 'cinder-jab',    name: 'Cinder Jab',    suit: 'ember', cost: 0, kind: 'strike', value: 4,  rarity: 'common',   text: 'Deal 4 damage.' },
  { id: 'flame-lash',    name: 'Flame Lash',    suit: 'ember', cost: 1, kind: 'strike', value: 7,  rarity: 'common',   text: 'Deal 7 damage.' },
  { id: 'pyre-brand',    name: 'Pyre Brand',    suit: 'ember', cost: 1, kind: 'burn',   value: 3,  rarity: 'common',   text: 'Burn 3: keeper takes 3 at each turn start.' },
  { id: 'inferno-arc',   name: 'Inferno Arc',   suit: 'ember', cost: 2, kind: 'strike', value: 12, rarity: 'rare',     text: 'Deal 12 damage.' },
  { id: 'ashen-aegis',   name: 'Ashen Aegis',   suit: 'ember', cost: 1, kind: 'guard',  value: 8,  rarity: 'common',   text: 'Gain 8 shield.' },
  { id: 'briar-spike',   name: 'Briar Spike',   suit: 'thorn', cost: 0, kind: 'strike', value: 4,  rarity: 'common',   text: 'Deal 4 damage.' },
  { id: 'vine-whip',     name: 'Vine Whip',     suit: 'thorn', cost: 1, kind: 'strike', value: 6,  rarity: 'common',   text: 'Deal 6 damage. Draw 1.', draw: 1 },
  { id: 'bramble-wall',  name: 'Bramble Wall',  suit: 'thorn', cost: 1, kind: 'guard',  value: 9,  rarity: 'common',   text: 'Gain 9 shield.' },
  { id: 'sap-drain',     name: 'Sap Drain',     suit: 'thorn', cost: 2, kind: 'drain',  value: 8,  rarity: 'rare',     text: 'Deal 8 damage. Heal 4.' },
  { id: 'wildbloom',     name: 'Wildbloom',     suit: 'thorn', cost: 1, kind: 'mend',   value: 7,  rarity: 'common',   text: 'Heal 7 life.' },
  { id: 'tide-dart',     name: 'Tide Dart',     suit: 'tide',  cost: 0, kind: 'strike', value: 4,  rarity: 'common',   text: 'Deal 4 damage.' },
  { id: 'riptide',       name: 'Riptide',       suit: 'tide',  cost: 1, kind: 'shatter', value: 6, rarity: 'rare',     text: 'Deal 6 damage through shield.' },
  { id: 'mist-veil',     name: 'Mist Veil',     suit: 'tide',  cost: 1, kind: 'guard',  value: 7,  rarity: 'common',   text: 'Gain 7 shield. Draw 1.', draw: 1 },
  { id: 'deep-current',  name: 'Deep Current',  suit: 'tide',  cost: 1, kind: 'draw',   value: 3,  rarity: 'common',   text: 'Draw 3 cards.' },
  { id: 'frost-surge',   name: 'Frost Surge',   suit: 'tide',  cost: 0, kind: 'surge',  value: 1,  rarity: 'rare',     text: 'Gain 1 energy.' },
  { id: 'starfall',      name: 'Starfall',      suit: 'star',  cost: 2, kind: 'strike', value: 11, rarity: 'rare',     text: 'Deal 11 damage. Star keeps any chain.' },
  { id: 'nova-heart',    name: 'Nova Heart',    suit: 'star',  cost: 2, kind: 'mend',   value: 12, rarity: 'rare',     text: 'Heal 12 life.' },
  { id: 'comet-focus',   name: 'Comet Focus',   suit: 'star',  cost: 1, kind: 'focus',  value: 2,  rarity: 'rare',     text: 'Draw 2. Gain 1 energy.' },
  { id: 'eclipse-edge',  name: 'Eclipse Edge',  suit: 'star',  cost: 3, kind: 'shatter', value: 16, rarity: 'epic',    text: 'Deal 16 through shield. Star keeps any chain.' },
  { id: 'phoenix-rite',  name: 'Phoenix Rite',  suit: 'ember', cost: 3, kind: 'drain',  value: 14, rarity: 'epic',     text: 'Deal 14 damage. Heal 7.' },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

const STARTER = [
  'cinder-jab', 'cinder-jab', 'flame-lash', 'flame-lash', 'pyre-brand', 'ashen-aegis',
  'briar-spike', 'briar-spike', 'vine-whip', 'bramble-wall', 'wildbloom',
  'tide-dart', 'tide-dart', 'mist-veil', 'deep-current', 'riptide',
  'flame-lash', 'bramble-wall', 'mist-veil', 'wildbloom',
  'starfall', 'comet-focus', 'inferno-arc', 'sap-drain',
];

export function starterDeck() {
  return STARTER.map((id, i) => ({ ...CARD_BY_ID[id], uid: `s${i}-${id}` }));
}

export function rewardPool() {
  return CARDS.filter((c) => c.rarity !== 'common');
}

// Three keepers of the Ashen Court. affinity is the suit they embody; the suit
// that beats it in the wheel deals +3 weakness damage against them.
export const KEEPERS = [
  {
    name: 'Mira, Thorn Acolyte', short: 'Mira', affinity: 'thorn', hp: 34,
    hue: '#7ed957', robe: '#1d4a24', skin: '#f2c9a0', hair: '#3a2410',
    taunt: 'The garden decides who leaves.',
    moves: [
      { kind: 'attack', value: 6, label: 'Thorn Lash' },
      { kind: 'attack', value: 8, label: 'Briar Volley' },
      { kind: 'guard', value: 8, label: 'Bramble Ward' },
      { kind: 'attack', value: 5, label: 'Seed Barrage', hits: 2 },
    ],
  },
  {
    name: 'Corvin, Tide Warden', short: 'Corvin', affinity: 'tide', hp: 46,
    hue: '#4cc9f0', robe: '#123a5c', skin: '#c98d64', hair: '#101820',
    taunt: 'Every chain drowns eventually.',
    moves: [
      { kind: 'attack', value: 9, label: 'Riptide Slam' },
      { kind: 'attack', value: 7, label: 'Frost Spears', hits: 2 },
      { kind: 'guard', value: 12, label: 'Glacier Shell' },
      { kind: 'charge', value: 4, label: 'Gathering Deep' },
      { kind: 'burn', value: 2, label: 'Salt Curse' },
    ],
  },
  {
    name: 'Seraphelle, Ashen Queen', short: 'Seraphelle', affinity: 'ember', hp: 58,
    hue: '#ff7a3c', robe: '#5c1a10', skin: '#f7d7b5', hair: '#7a1f0d',
    taunt: 'Kneel, or burn beautifully.',
    moves: [
      { kind: 'attack', value: 12, label: 'Crown of Cinders' },
      { kind: 'attack', value: 8, label: 'Ember Rain', hits: 2 },
      { kind: 'guard', value: 14, label: 'Obsidian Mantle' },
      { kind: 'charge', value: 5, label: 'Kindling Wrath' },
      { kind: 'burn', value: 3, label: 'Ashen Brand' },
      { kind: 'mend', value: 8, label: 'Phoenix Tithe' },
    ],
  },
];

export function weaknessSuit(affinity) {
  for (const [suit, s] of Object.entries(SUITS)) if (s.beats === affinity) return suit;
  return null;
}
