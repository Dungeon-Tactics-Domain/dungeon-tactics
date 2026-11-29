import { describe, expect, it } from 'vitest';
import { handControl, parseEnemyHand } from '../src/client/enemy-hand.ts';

// Debug › Enemies in my hand (Nov 29): only the enemy side changes hands, and only while it is on
describe('enemies in my hand', () => {
  it('hands the enemy side to the player when on; the rest stays the battle’s own', () => {
    expect(handControl('ai', 'enemy', true)).toBe('player');
    expect(handControl('ai', 'enemy', false)).toBe('ai');
    expect(handControl('player', 'hero', true)).toBe('player');
    expect(handControl('ai', 'hero', true)).toBe('ai'); // a builder's AI heroes stay the AI's
    expect([true, 'true', 1, null].map(parseEnemyHand)).toEqual([true, false, false, false]);
  });
});
