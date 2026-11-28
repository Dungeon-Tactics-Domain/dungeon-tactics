// The saved gambits' read and write (gambits.ts holds the rules, kept free of the storage so saves.ts can import it).
import { GAMBIT_KEY, type Gambits, parseGambits } from './gambits.ts';
import { store } from './store.ts';

export const loadGambits = () => parseGambits(store.json(GAMBIT_KEY));
export const saveGambits = (s: Gambits) => store.set(GAMBIT_KEY, JSON.stringify(s));
