// Classes and enemies of the game (data; the type and the registry live in src/shared/battle/units.ts). Initial numbers from
// Oct 25; speed 0 = never has a turn (the target to protect). Life x5 on Nov 15 (Fernando's grill: "aumente todos os números
// de vida e dano em 5x"), with damage and heals in abilities.ts; not measured. Resistances and dodge in % from the Mechanics
// lab's equipamento.json of Nov 15, a starting point Fernando tunes by playing; the hit and damage formulas (combat.ts) read them.
// The mana or stamina pool (`vars`, start and max) and its regen per turn come from the same sheet (Nov 16)
// Every unit has both pools since Nov 20 (Fernando: "quero ver como o jogo fica com todos tendo todas as barras"): a
// mana unit got the Dagger (stamina 30), a stamina unit the Gust (mana 30); a test to tune by playing. That second pool
// comes back 3 a turn (Nov 20, Fernando's pick "Regenerar as barras novas"): a Gust every 5 turns, a Dagger every 2
import type { UnitDef } from '../shared/battle/units.ts';

export const UNIT_LIST: UnitDef[] = [
  {
    id: 'warrior',
    name: 'Guerreiro',
    en: 'Warrior',
    hp: 210,
    speed: 8,
    move: 4,
    abilities: ['strike', 'heavy_strike', 'shield_bash', 'spin', 'shove', 'gust'],
    vars: { stamina: 50, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    resist: { phys: 10 },
    dodge: 5,
  },
  {
    id: 'archer',
    name: 'Arqueiro',
    en: 'Archer',
    hp: 140,
    speed: 10,
    move: 4,
    abilities: ['shot', 'aimed_shot', 'knock_shot', 'sand', 'focus', 'dagger', 'gust'],
    vars: { stamina: 40, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    dodge: 10,
  },
  {
    id: 'mage',
    name: 'Mago',
    en: 'Mage',
    hp: 120,
    speed: 7,
    move: 3,
    abilities: ['firebolt', 'blast', 'gust', 'heal', 'dagger'],
    vars: { mana: 30, stamina: 30 }, // was 60: a spell is a choice, not free (Fernando, Nov 16),
    regen: { mana: 8, stamina: 3 },
    resist: { phys: -10, mag: 20 },
  },
  {
    id: 'rogue',
    name: 'Ladino',
    en: 'Rogue',
    hp: 130,
    speed: 12,
    move: 5,
    jump: 2,
    abilities: ['stab', 'throwing_knife', 'trip', 'deathblow', 'gust'],
    vars: { stamina: 50, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    dodge: 20,
    flankDamage: { front: -25, back: 50 }, // Fernando, Nov 20: weaker head-on, normal from the side, strong from behind
  },
  // Lancer (Nov 13, new class to recruit and swap; outside the campaign's fixed cast): jumps 3 levels and reaches 2 tiles
  {
    id: 'lancer',
    name: 'Lanceiro',
    en: 'Lancer',
    hp: 190,
    speed: 9,
    move: 4,
    jump: 3,
    abilities: ['lance', 'sweep', 'lance_jump', 'gust'],
    vars: { stamina: 50, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    resist: { phys: 10 },
    dodge: 5,
  },
  // the bat: the fastest of the three, and it flies over heights (jump 4), as frail as the rat. Speed 14 → 12 and dodge
  // 25 → 15 on Nov 28 (Fernando): bat flock rooms lost by AI heroes went from 19% to 11% at full life, 62% to 46% at 68%
  {
    id: 'bat',
    tall: 0.97, // flying, its wings reach about this high
    form: 'flying',
    name: 'Morcego',
    en: 'Bat',
    hp: 50,
    speed: 12,
    move: 6,
    jump: 4,
    halfSize: 1,
    halfWidth: 2, // Nov 29, Fernando: "2 half tiles de largura e 1 half tile de profundidade", wings across its facing
    swarm: true,
    abilities: ['stab', 'gust', 'bat_combo'],
    vars: { stamina: 30, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    dodge: 15,
  },
  // Fernando's modelled monsters (Nov 29: "os monstros do jogo passam a ser só os que eu modelei", the old ones left).
  // Initial numbers, tune by playing. A whole tile each like a hero, the bone boss 2x2 tiles (4x4 half tiles); `tall` is
  // the height each model is drawn at on its tile (unit-view.ts seat)
  // the slime: slow and tanky, blows sink into it (phys 30) and spells burn it (mag -20); a short reach
  {
    id: 'slime',
    tall: 1.5,
    form: 'quadruped',
    name: 'Slime',
    en: 'Slime',
    hp: 300,
    speed: 5,
    move: 3,
    abilities: ['strike', 'slime_split', 'bat_combo'],
    vars: { stamina: 40, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    resist: { phys: 30, mag: -20 },
  },
  // the wolf: fast and agile, bites, and its howl pushes the pack's damage up for 2 turns
  {
    id: 'wolf',
    tall: 1.2,
    form: 'quadruped',
    name: 'Lobo',
    en: 'Wolf',
    hp: 180,
    speed: 13,
    move: 6,
    jump: 2,
    abilities: ['bite', 'howl', 'bat_combo'],
    vars: { stamina: 40, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    dodge: 15,
  },
  // the mimic: a chest that waits, then lunges from 2 tiles and holds its prey (stun)
  {
    id: 'mimic',
    tall: 1.9,
    form: 'quadruped',
    name: 'Mímico',
    en: 'Mimic',
    hp: 260,
    speed: 8,
    move: 3,
    abilities: ['bite', 'mimic_ambush', 'mimic_grab'],
    vars: { stamina: 40, mana: 30 },
    regen: { stamina: 5, mana: 3 },
    resist: { phys: 20 },
  },
  // the bone boss, the expedition's last room in place of the Bone Colossus: 2x2 tiles (Fernando: "o boss deve ocupar
  // 4x4 halftiles"), slow but it walks, a grab, a slam over an area and a roar that shakes whoever stands around it
  {
    id: 'bone_boss',
    tall: 3.8,
    name: 'Boss de ossos',
    en: 'Bone boss',
    hp: 760,
    speed: 5,
    move: 2,
    size: 2,
    abilities: ['bone_claw', 'bone_slam', 'bone_roar'],
    vars: { stamina: 60, mana: 30 },
    regen: { stamina: 8, mana: 3 },
    undead: true,
    resist: { phys: 30, shadow: 60, light: -50 },
  },
  // the town's smith (crawl/town.ts), no enemy: the Brute's barbarian figure stayed with him when the Brute left (Nov 29)
  {
    id: 'smith',
    name: 'Ferreiro',
    en: 'Smith',
    hp: 410,
    speed: 5,
    move: 3,
    abilities: ['strike'],
    vars: { stamina: 50, mana: 30 },
    regen: { stamina: 5, mana: 3 },
  },
  // 50 life (was 35; 250 since the x5): with the enemy AI really advancing (Nov 11) the beacon fell early; 8x8 over 1,000
  // seeds: 33.7% → 62.8%
  { id: 'beacon', name: 'Farol', en: 'Beacon', hp: 250, speed: 0, move: 0, abilities: [] },
];
