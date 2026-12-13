import { SPECIAL_COLORS } from './specialColors';
import type { CoatLayer } from './breeds';

/**
 * Neck items from the Wardrobe (see docs/wardrobe-neck.md): the collar with
 * a bone tag, the bow tie, the winter scarf and the GoodWookie bandana.
 *
 * Each one is painted per body in all 11 poses, in the body's own folder,
 * named like the bandana: acc-<item>-<pose>.webp (painted light and
 * neutral, tinted in the game) and acc-<item>-detail-<pose>.webp (never
 * tinted: the gold tag, the bow tie's shine, the scarf's cream stripes, the
 * GoodWookie logo). The GoodWookie bandana reuses the plain bandana's
 * acc-bandana layer, tinted navy, with the logo in acc-goodwookie-detail.
 *
 * A pet wears one neck item at a time. While one is on, the dog's colored
 * bandana (DogChoice.bandana) is not drawn; it comes back when the neck item
 * is taken off.
 */

export type NeckId = 'collar' | 'bowtie' | 'scarf' | 'goodwookie';

/** What the player picked: the item, and a color name for the tinted ones (NECK_COLORS). */
export interface NeckPick {
  id: NeckId;
  color?: string;
}

/** Colors for the tinted neck items (the bandana's six, so the chips match). */
export const NECK_COLORS: Record<string, number> = {
  red: 0xc8362e,
  blue: 0x2f6fb5,
  green: 0x3e8e4e,
  yellow: 0xe3b23c,
  purple: 0x7a4fa8,
  pink: 0xe07aa6,
  ...SPECIAL_COLORS,
};

/** The GoodWookie bandana's navy (a little lighter than the logo's own navy outline, so the logo's edge still shows). */
export const GOODWOOKIE_NAVY = 0x1f3a63;

export interface NeckItem {
  id: NeckId;
  label: string;
  /** the tinted layer's file name */
  layer: string;
  /** the untinted layer's file name */
  detail: string;
  /** a fixed tint (the GoodWookie navy); otherwise the player's color */
  fixedTint?: number;
  /** color when none is picked */
  defaultColor?: string;
  /**
   * Which layer it is drawn with. Since Dec 4 2026 both go in the same place
   * (breeds.ts layersFor): over the coat and its white markings, under the
   * ear and tail options, so a drop ear hangs over every neck item.
   * 'bandana' marks the item that reuses the plain bandana's layer.
   */
  slot: 'under-ears' | 'bandana';
}

export const NECK_ITEMS: readonly NeckItem[] = [
  { id: 'collar', label: 'Collar with bone tag', layer: 'acc-collar', detail: 'acc-collar-detail', defaultColor: 'red', slot: 'under-ears' },
  { id: 'bowtie', label: 'Bow tie', layer: 'acc-bowtie', detail: 'acc-bowtie-detail', defaultColor: 'blue', slot: 'under-ears' },
  { id: 'scarf', label: 'Winter scarf', layer: 'acc-scarf', detail: 'acc-scarf-detail', defaultColor: 'red', slot: 'under-ears' },
  { id: 'goodwookie', label: 'GoodWookie bandana', layer: 'acc-bandana', detail: 'acc-goodwookie-detail', fixedTint: GOODWOOKIE_NAVY, slot: 'bandana' },
];

/**
 * Per-pet hide list: neck items a pet never shows, by pet id (a breed id, a
 * cat body folder such as 'cat-longhair', or a painted sheet id such as
 * 'chewy'). A hidden item draws nothing on that pet; the Wardrobe can gray
 * it out with isNeckHidden.
 *
 * Chewy: never a collar or a tie (chewy-look-guide). His scarf IS painted
 * (art/pets/chewy/acc-scarf-*.webp) but stays hidden until Don says yes:
 * delete 'scarf' from this list to show it. The GoodWookie bandana is not
 * hidden on him (a bandana is allowed).
 */
export const NECK_HIDDEN: Record<string, readonly NeckId[]> = {
  chewy: ['collar', 'bowtie', 'scarf'],
};

export function neckItemById(id: unknown): NeckItem | undefined {
  return NECK_ITEMS.find((n) => n.id === id);
}

export function isNeckHidden(petId: string, id: NeckId): boolean {
  return NECK_HIDDEN[petId]?.includes(id) ?? false;
}

/** A saved pick, checked: undefined for anything unknown (the pet then wears no neck item). */
export function validNeck(raw: unknown): NeckPick | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const item = neckItemById(r.id);
  if (!item) return undefined;
  const pick: NeckPick = { id: item.id };
  if (typeof r.color === 'string' && r.color in NECK_COLORS) pick.color = r.color;
  return pick;
}

/** The tint the item is drawn with. */
export function neckTint(pick: NeckPick): number | undefined {
  const item = neckItemById(pick.id);
  if (!item) return undefined;
  if (item.fixedTint !== undefined) return item.fixedTint;
  return NECK_COLORS[pick.color ?? item.defaultColor ?? 'red'] ?? NECK_COLORS.red;
}

/**
 * The layers a neck pick adds for this pet in a slot (tinted layer, then
 * detail), or none if nothing is worn, the item is hidden on this pet, or
 * it goes in the other slot.
 */
export function neckLayers(pick: NeckPick | undefined, petId: string, slot?: NeckItem['slot']): CoatLayer[] {
  if (!pick) return [];
  const item = neckItemById(pick.id);
  if (!item || isNeckHidden(petId, item.id)) return [];
  if (slot && item.slot !== slot) return [];
  return [{ layer: item.layer, tint: neckTint(pick) }, { layer: item.detail }];
}

/** True if this pick draws anything on this pet (used to drop the colored bandana while a neck item is on). */
export function wearsNeck(pick: NeckPick | undefined, petId: string): boolean {
  return neckLayers(pick, petId).length > 0;
}

/** The Wardrobe menu icon (256 x 256, painted in the default color; the GoodWookie one in navy with the logo). */
export function neckIconUrl(id: NeckId): string {
  return `art/wardrobe/${id}-icon.webp`;
}
