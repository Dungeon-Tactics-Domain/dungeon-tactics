// The bestiary's placeholder monsters (Fernando, Nov 29): each generation method under test, one GLB per version in
// public/models/bestiary/<monster>/<version>.glb. Internal placeholders: they ship on the site with a seal (the client's
// Debug › Bestiary), never as a game unit. Adding one = copy the file there and add a line here. The game's own enemies
// join the list in the client (src/client/bestiary.ts), so they need no line.

export interface BestiaryVersion {
  id: string;
  name: [pt: string, en: string];
  file: string; // under public/
  placeholder?: true; // shows the "internal placeholder" seal
}

export interface BestiaryMonster {
  id: string; // a game enemy's model id (bat) merges these versions into its own entry
  name: [pt: string, en: string];
  versions: BestiaryVersion[];
}

const TRIPO: [string, string] = ['Tripo original', 'Tripo original'];
const REPAINTED: [string, string] = ['Repintada', 'Repainted'];
const v = (monster: string, id: string, name: [string, string]): BestiaryVersion => ({
  id,
  name,
  file: `models/bestiary/${monster}/${id}.glb`,
  placeholder: true,
});

export const BESTIARY: BestiaryMonster[] = [
  {
    id: 'mimic',
    name: ['Mímico', 'Mimic'],
    versions: [
      v('mimic', 'tripo', TRIPO),
      v('mimic', 'repainted', REPAINTED),
      v('mimic', 'hi3d_copied', ['Hi3D pesos copiados', 'Hi3D copied weights']),
      v('mimic', 'hi3d_rig', ['Hi3D rig novo', 'Hi3D new rig']),
    ],
  },
  {
    id: 'slime',
    name: ['Slime', 'Slime'],
    versions: [
      v('slime', 'tripo', TRIPO),
      v('slime', 'repainted', REPAINTED),
      v('slime', 'hi3d_rig', ['Hi3D rig novo', 'Hi3D new rig']),
    ],
  },
  {
    id: 'wolf',
    name: ['Lobo', 'Wolf'],
    versions: [
      v('wolf', 'tripo', TRIPO),
      v('wolf', 'repainted', REPAINTED),
      v('wolf', 'hi3d', ['Hi3D rig novo', 'Hi3D new rig']),
    ],
  },
  {
    id: 'bat',
    name: ['Morcego', 'Bat'],
    versions: [
      v('bat', 'tripo', TRIPO),
      v('bat', 'repainted', REPAINTED),
      v('bat', 'veteran', ['Veterano', 'Veteran']),
      v('bat', 'hi3d_rig', ['Hi3D rig novo', 'Hi3D new rig']),
    ],
  },
  {
    // 3.0 x 2.6 x 3.0 m at rest, a 2x2 tile body; grab, slam and roar reach past it
    id: 'bone_boss',
    name: ['Boss de ossos', 'Bone boss'],
    versions: [v('bone_boss', 'tripo', TRIPO), v('bone_boss', 'repainted', REPAINTED)],
  },
];
