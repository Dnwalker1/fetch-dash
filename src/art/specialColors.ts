// Special colors (13 Dec 2026, review action 5: "give treats somewhere to go").
// The six bandana colors stay free. These six are bought once with treats
// (wardrobe.ts UNLOCKS, ids "color-<name>") and then work on everything that
// takes a color: bandanas, the collar, bow tie, scarf, hero cape, ball cap
// and party hat. No new art: they tint the same painted layers.

export const SPECIAL_COLORS: Record<string, number> = {
  orange: 0xe0782a,
  teal: 0x2a9d96,
  navy: 0x26406e,
  black: 0x2c2b30,
  white: 0xf3f0e8,
  gold: 0xd8a531,
  /** Spring Fling 2027's reward (season.ts): earned in the event, never sold */
  blossom: 0xee8fb3,
};

/** The Wardrobe unlock id of a special color, or undefined for a free one. */
export function colorUnlockId(color: string | undefined): string | undefined {
  return color && color in SPECIAL_COLORS ? `color-${color}` : undefined;
}
