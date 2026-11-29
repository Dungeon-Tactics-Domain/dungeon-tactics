# Game feel notes from threejs-game-skills

Four short ideas taken on Nov 29 from [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) (MIT, Copyright 2026 Majid Manzarpour), rewritten for this game. Fernando picked them after a review of the repositories in a post about game-dev skills; nothing from that pack is installed. They are references to tune by playing, not rules; where a number differs from ours, ours wins until he changes it.

## 1. Camera shake that adds up, with a cap

Our shake today is a flat value per event (`WEIGHT.quake` and `quakeLand` in `src/client/hit-weight.ts`). The pack's version:

- Each event adds "trauma" (a number from 0 to 1); the shake drawn is `trauma²`, so small events barely move the camera and big ones snap.
- Trauma has a hard cap of 1, so stacked hits never fling the camera, and decays linearly (about 1.4 per second).
- The noise runs on accumulated battle time, never the wall clock, so it follows our battle clock and its speed-up.
- Their starting values: hit 0.4, kill 0.3, landing 0.2, explosion 0.7.

Anti-patterns they list that apply here: shake with no decay; hitstop on every minor event (the game feels laggy, keep it for heavy contact); feedback that delays input; `Math.random` in an effect path (we already forbid it inside a battle).

## 2. Motion defects to look for in a clip

When a rig, a clip or a monster changes, record an unpaused clip at the real battle camera (`npm run sandbox -- ... --video`, `docs/sandbox.md`) covering a full cycle, start and stop of a walk, clip changes, and attack, hit and recovery. Look for:

- a frozen rig, or limbs that collapse or stretch;
- feet sliding against how far the body moves;
- root motion applied twice (the model drifts from its tile);
- a snap where one clip changes into another;
- an attack that loops when it should play once;
- a hit or a number that lands before or after the blow is seen.

Write down the clip names and durations next to each defect found.

## 3. Two GLB import traps

| What you see | Cause | Fix |
|---|---|---|
| One part of an imported model renders pitch black while the rest is lit | A stray `COLOR_0` attribute (a weight or pin mask from the modelling tool) read as vertex colours | Check `mesh.geometry.attributes.color`; set `material.vertexColors = false` and `material.needsUpdate = true`, or strip it on export |
| The model flips 90° face down or spins when a retargeted clip plays | Blender's Z-up bind: the GLB has the rig at +90° X and the hips at -90° X, while the clip assumes an identity bind | Premultiply the clip's hips rotation keys by the target hips' rest rotation, or fix the bind in Blender before export |

## 4. The five beats of a skill effect

A design checklist for the visual of an ability (`src/client/hints3d/effects3d.ts` and the hit drawing):

| Beat | Share of the effect | What it tells the player |
|---|---|---|
| Anticipation | 15–25% | who is acting; energy gathers |
| Telegraph | 10–20% | where it lands and what shape it covers |
| Hold, then climax | 5–12% | a short still dip (50–110 ms) and then a peak of 1 to 3 frames |
| Payload | 30–45% | the effect's own shape: the zone, the beam, the swarm |
| Aftermath | 15–25% | it fades back into the world without popping out |

Impacts open fast (30–70 ms) and fade slowly and unevenly (400–1200 ms), never a symmetric fade. Drive each effect from a function of its age, so pause, hitstop and slow motion stay exact.
