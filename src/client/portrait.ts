// The rendered KayKit portrait of a unit: the dialogue box, the HUD and the town windows show it when there is no painted
// face. Kept apart from the faces so talk.ts can use it without importing the HUD.
import { UNIT_DEFS } from '../shared/battle/units.ts';
import { el } from './icons.ts';
import { portraitUrl } from './markers.ts';

// portrait of the rendered KayKit character (public/chars, scripts/portraits.mjs); the Beacon and a model with no rendered
// portrait (Fernando's monsters, Nov 29) get a CSS crystal
export function portrait(def: string) {
  const src = portraitUrl(def);
  // tinted unit (UnitDef.tint, the Acolyte over the mage): the portrait gets the .tinted filter to match the character
  return src
    ? el('img', { class: `portrait${UNIT_DEFS[def]?.tint ? ' tinted' : ''}`, src, alt: '' })
    : el('span', { class: 'portrait gem', 'aria-hidden': 'true' });
}
