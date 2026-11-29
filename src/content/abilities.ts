// Abilities of the game (data; the type and the registry live in src/shared/battle/abilities.ts). Initial numbers from Oct 25:
// to be decided by playing and simulating. Damage and healing x1.75 on Nov 13 (Fernando's request: "very low damage making the
// battle slow"): a common hit took ~17% of the life (6 hits to take someone down), in FFT it takes ~37% (FFT study, removed Nov 16); now ~30%.
// Damage and healing x5 on Nov 15 together with the life (Fernando's grill), so the share of life per hit stays; push, fall and
// spike damage (COMBAT in combat.ts) followed the same day. Elements and costs of the Mechanics lab's equipamento.json
// (abilities section): a spell spends mana, a martial ability stamina, and a unit's basic attack (its 1st) costs nothing.
// Paths of the trajectory grill of Nov 15: the bow's shots fly in a curve (`arc`), the thrown knife, Firebolt and Gust
// straight; Blast, Heal and Shadow wave are cast on the target, with no line of sight (no `needsSight`). The lab's weapon guide
// on top, not measured yet: a curved weapon +1 range (the bow's shots), a straight one about +30% damage (the thrown knife)
import type { AbilityDef } from '../shared/battle/abilities.ts';

// the builder lives here, not in the engine: the engine imports this list, so a builder imported back from it would not be
// initialised yet when this module runs
type Spec = Pick<AbilityDef, 'id' | 'name' | 'en' | 'range' | 'accuracy'> & Partial<AbilityDef>;
const A = (a: Spec): AbilityDef => ({
  radius: 0,
  heal: [0, 0],
  damage: [0, 0],
  push: 0,
  charge: 0,
  heightRange: false,
  needsSight: false,
  ...a,
});

export const ABILITY_LIST: AbilityDef[] = [
  // Warrior and melee
  A({ id: 'strike', name: 'Golpe', en: 'Strike', range: [1, 1], damage: [50, 80], accuracy: 90 }),
  A({
    id: 'heavy_strike',
    name: 'Golpe pesado',
    en: 'Heavy strike',
    range: [1, 1],
    damage: [95, 130],
    accuracy: 75,
    cost: ['stamina', 30],
  }),
  A({
    id: 'shield_bash',
    name: 'Escudada',
    en: 'Shield bash',
    range: [1, 1],
    damage: [20, 25], // under any weapon blow (Fernando, Nov 21)
    accuracy: 95,
    // stuns (Fernando, Nov 21): no actions on the target's next turn and half its movement; the push went to the Shove
    buff: { turns: 1, stun: true, moveShare: -50 },
    cost: ['stamina', 10],
  }),
  // the Warrior's secondary (Fernando, Nov 21): shoves a foe 2 half tiles away, no damage
  A({
    id: 'shove',
    name: 'Empurrar',
    en: 'Shove',
    range: [1, 1],
    damage: [0, 0],
    accuracy: 95,
    push: 1,
    cost: ['stamina', 5],
  }),
  A({
    id: 'spin',
    name: 'Giro',
    en: 'Spin',
    range: [0, 0],
    radius: 1,
    damage: [35, 50],
    accuracy: 85,
    cost: ['stamina', 30],
  }),
  // Archer
  A({
    id: 'shot',
    name: 'Tiro',
    en: 'Shot',
    range: [2, 7],
    heightRange: true,
    needsSight: true,
    launch: [0.4, 1], // drawn at the shoulder: the upper part of the body's range
    arc: true,
    damage: [45, 70],
    accuracy: 85,
  }),
  A({
    id: 'aimed_shot',
    name: 'Tiro mirado',
    en: 'Aimed shot',
    range: [2, 7],
    heightRange: true,
    needsSight: true,
    launch: [0.4, 1], // drawn at the shoulder: the upper part of the body's range
    arc: true,
    damage: [80, 105],
    accuracy: 90,
    charge: 4,
    panel: true,
    cost: ['stamina', 25],
  }), // Carga +1
  A({
    id: 'knock_shot',
    name: 'Tiro de recuo',
    en: 'Knockback shot',
    range: [2, 5],
    heightRange: true,
    needsSight: true,
    launch: [0.4, 1], // drawn at the shoulder: the upper part of the body's range
    arc: true,
    damage: [25, 35],
    accuracy: 85,
    push: 1,
    cost: ['stamina', 15],
  }),
  // the Archer's secondaries (Fernando, Nov 21): sand in the eyes of a foe beside it takes 25% of its aim and movement for
  // its next turn; Focus gives its next attack 25% more damage and aim, kept until it attacks
  A({
    id: 'sand',
    name: 'Jogar areia',
    en: 'Throw sand',
    range: [1, 1],
    damage: [0, 0],
    accuracy: 90,
    buff: { turns: 1, accuracy: -25, moveShare: -25 },
    cost: ['stamina', 5],
  }),
  A({
    id: 'focus',
    name: 'Focar',
    en: 'Focus',
    range: [0, 0],
    damage: [0, 0],
    accuracy: 100,
    ally: true,
    buff: { turns: 99, damage: 25, accuracy: 25, once: true }, // 99: it waits for the next attack, which spends it
    cost: ['stamina', 5],
  }),
  A({ id: 'dagger', name: 'Adaga', en: 'Dagger', range: [1, 1], damage: [25, 35], accuracy: 90, cost: ['stamina', 5] }),
  // Mage
  A({
    id: 'firebolt',
    name: 'Raio de fogo',
    en: 'Firebolt',
    range: [2, 5],
    heightRange: true,
    needsSight: true,
    damage: [50, 80],
    accuracy: 90,
    magic: true,
    element: 'fire',
  }),
  A({
    id: 'blast',
    name: 'Explosão',
    en: 'Blast',
    range: [2, 5],
    heightRange: true,
    radius: 1,
    damage: [45, 70],
    accuracy: 85,
    charge: 4,
    magic: true,
    element: 'fire',
    cost: ['mana', 25],
  }), // like Fire
  A({
    id: 'gust',
    name: 'Rajada',
    en: 'Gust',
    range: [1, 4],
    needsSight: true,
    damage: [10, 20],
    accuracy: 85,
    push: 2,
    charge: 4,
    magic: true,
    element: 'wind',
    cost: ['mana', 15],
  }), // damage spell: like Fire
  A({
    id: 'heal',
    name: 'Cura',
    en: 'Heal',
    range: [1, 4],
    heal: [60, 90],
    accuracy: 100,
    charge: 4,
    magic: true,
    element: 'light',
    cost: ['mana', 20],
  }), // like Cure
  // Rogue
  A({ id: 'stab', name: 'Facada', en: 'Stab', range: [1, 1], damage: [45, 60], accuracy: 95 }),
  // the bat's Combo (Fernando, Nov 29: "skill nova do morcego", two bites and a stomp on his own clip): a stronger bite
  // once every few turns (30 stamina, 5 back a turn); initial numbers, tuned by playing
  A({
    id: 'bat_combo',
    name: 'Combo',
    en: 'Combo',
    range: [1, 1],
    damage: [60, 85],
    accuracy: 85,
    cost: ['stamina', 20],
  }),
  A({
    id: 'throwing_knife',
    name: 'Faca arremessada',
    en: 'Throwing knife',
    range: [2, 4],
    heightRange: true,
    needsSight: true,
    launch: [0.5, 1], // an overhead throw: the upper half of the body's range
    damage: [46, 65],
    accuracy: 85,
    cost: ['stamina', 10],
    bonusShare: 50, // Fernando, Nov 20: full damage as the main action, half as the secondary
  }),
  A({
    id: 'trip',
    name: 'Rasteira',
    en: 'Trip',
    range: [1, 1],
    damage: [20, 25],
    accuracy: 90,
    push: 1,
    cost: ['stamina', 10],
  }),
  A({
    id: 'deathblow',
    name: 'Golpe mortal',
    en: 'Deathblow',
    range: [1, 1],
    damage: [105, 140],
    accuracy: 70,
    cost: ['stamina', 30],
  }),
  // the old Brute's and Colossus's (Nov 29: no game unit uses them since the old monsters left; kept for the tests and
  // any battle sheet that names them)
  // Shadow wave (Nov 12, Vesper's boss spell in the campaign's final stage): radius 2 area and long charge (6 ticks),
  // so the heroes see the marked area and have time to leave it; initial numbers, measured in stage 5
  A({
    id: 'shadow_wave',
    name: 'Onda sombria',
    en: 'Shadow wave',
    range: [2, 5],
    heightRange: true,
    radius: 2,
    damage: [50, 80],
    accuracy: 85,
    charge: 6,
    magic: true,
    element: 'shadow',
  }),
  A({ id: 'cleave', name: 'Machadada', en: 'Cleave', range: [1, 1], damage: [90, 120], accuracy: 80 }),
  A({
    id: 'slam',
    name: 'Pancada',
    en: 'Slam',
    range: [1, 1],
    damage: [35, 50],
    accuracy: 85,
    push: 2,
    cost: ['stamina', 15],
  }),
  // Lancer (Nov 13, 1st new class of the group design, docs/game-design/towns-party-equipment.md): the lance reaches 2
  // tiles; the Jump drops from above onto the aimed tile after the charge (like the FFT Dragoon's Jump, in general stats: a charge that
  // aims at the tile and misses if the target leaves). Initial numbers, unmeasured (Fernando's request: only implement the mechanics)
  A({ id: 'lance', name: 'Estocada longa', en: 'Long thrust', range: [1, 2], damage: [55, 80], accuracy: 90 }),
  A({
    id: 'sweep',
    name: 'Derrubar',
    en: 'Sweep',
    range: [1, 2],
    damage: [25, 35],
    accuracy: 85,
    push: 1,
    cost: ['stamina', 15],
  }),
  A({
    id: 'lance_jump',
    name: 'Salto',
    en: 'Jump',
    range: [2, 4],
    damage: [95, 130],
    accuracy: 85,
    charge: 4,
    panel: true,
    cost: ['stamina', 30],
  }),
  // Fernando's modelled monsters (Nov 29), one ability per clip of their models; initial numbers, tuned by playing.
  // The slime and the wolf combo with the bat's Combo (same stats, each on its own `combo` clip)
  A({ id: 'bite', name: 'Mordida', en: 'Bite', range: [1, 1], damage: [45, 65], accuracy: 90 }), // wolf and mimic
  // the slime bursts around itself (`split` clip): every foe beside it
  A({
    id: 'slime_split',
    name: 'Respingo',
    en: 'Splatter',
    range: [0, 0],
    radius: 1,
    damage: [30, 45],
    accuracy: 85,
    cost: ['stamina', 20],
  }),
  // the wolf's howl: its pack nearby hits harder for 2 turns (the howler itself is outside its own area)
  A({
    id: 'howl',
    name: 'Uivo',
    en: 'Howl',
    range: [0, 0],
    radius: 2,
    damage: [0, 0],
    accuracy: 100,
    ally: true,
    buff: { turns: 2, damage: 20 },
    cost: ['stamina', 15],
  }),
  // the mimic springs open from 2 tiles away (`reveal` clip) and bites hard
  A({
    id: 'mimic_ambush',
    name: 'Emboscada',
    en: 'Ambush',
    range: [1, 2],
    damage: [65, 90],
    accuracy: 85,
    cost: ['stamina', 25],
  }),
  // the mimic's jaws hold the prey: little damage, the Shield bash's stun
  A({
    id: 'mimic_grab',
    name: 'Agarrar',
    en: 'Grab',
    range: [1, 1],
    damage: [25, 35],
    accuracy: 90,
    buff: { turns: 1, stun: true, moveShare: -50 },
    cost: ['stamina', 15],
  }),
  // the bone boss: its basic grab (`grab` clip), a slam over an area (`slam`) and a roar around it (`roar`)
  A({ id: 'bone_claw', name: 'Garra de ossos', en: 'Bone claw', range: [1, 1], damage: [60, 85], accuracy: 90 }),
  A({
    id: 'bone_slam',
    name: 'Esmagar',
    en: 'Crush',
    range: [1, 2],
    radius: 1,
    damage: [70, 100],
    accuracy: 85,
    cost: ['stamina', 30],
  }),
  A({
    id: 'bone_roar',
    name: 'Rugido',
    en: 'Roar',
    range: [0, 0],
    radius: 2,
    damage: [20, 30],
    accuracy: 90,
    push: 1,
    buff: { turns: 2, accuracy: -20 },
    cost: ['stamina', 20],
  }),
];
