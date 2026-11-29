// Our own bat (Fernando, Nov 29: modelled, rigged and painted by him; "trocar o morcego atual pelo novo, com uma chave").
// Keeps the four 30 fps clips and names them like the Quaternius creatures (`Armature|Bat_<gesture>`), so standIn in
// scene/unit-view.ts plays them with no code of its own: hover flies (idle and walk), bite, hit and death.
// Run once: node scripts/assets/bat-own.mjs [source.glb] (generates public/models/bat_own.glb)
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';

const SOURCE = process.argv[2] ?? 'C:/Tools/ia-rocha/morcego-rig/saida/morcego_repintado.glb';
// combo (Nov 29): two bites and a stomp, the gesture of the bat's Combo ability (fx.ts LOOKS); the 12 fps copies and hover2 go
const KEEP = { hover: 'Flying', bite: 'Attack', combo: 'Combo', hit: 'Hit', death: 'Death' };
const io = new NodeIO();
const doc = await io.read(SOURCE);
for (const a of doc.getRoot().listAnimations()) {
  const gesture = KEEP[a.getName()];
  if (gesture) a.setName(`BatArmature|Bat_${gesture}`);
  else a.dispose();
}
const left = doc
  .getRoot()
  .listAnimations()
  .map((a) => a.getName());
if (left.length !== 5) throw new Error(`expected 5 clips, got ${left.join(', ')}: did the source change?`);
await doc.transform(prune());
await io.write('public/models/bat_own.glb', doc);
console.log('public/models/bat_own.glb', left.join(', '));
