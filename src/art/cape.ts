import type { CoatLayer } from './breeds';
import { NECK_COLORS } from './neck';

/**
 * Back items from the Wardrobe (see docs/wardrobe-cape.md): the hero cape.
 *
 * It is painted per body in all 11 poses, in the body's own folder:
 * acc-cape-<pose>.webp (painted light and neutral, tinted in the game) and
 * acc-cape-detail-<pose>.webp (never tinted: the small gold clasp at the
 * neck, an optional extra). No logo or emblem is painted on it.
 *
 * It flutters back in the run, trails back in the jump and slide, hangs
 * down in ready and catch, and trails on top of the water in swim. The dive
 * frame is empty (the list says the dive can hide it). From behind it
 * covers the upper back.
 *
 * It is drawn right after the body, before the neck item and before the
 * ear and tail options, so tails and drop ears always show over it. It
 * stays below the head (and so below Chewy's sloth) and ends before the
 * tail root. It can be worn with a neck item and a face item.
 *
 * The default tint is the bandana's blue. The Arcade Hero rust stays in
 * CAPE_COLORS as a selectable option.
 */

export type BackId = 'cape';

/** What the player picked: the item, and a color name (CAPE_COLORS). */
export interface BackPick {
  id: BackId;
  color?: string;
}

/** The Arcade Hero portraits' cape rust (ntest src/hero/demo.ts RUST). A selectable option; not the default. */
export const HERO_RUST = 0xa85433;

/** Colors for the cape: the bandana's six (blue is the default), plus the hero rust as a selectable option. */
export const CAPE_COLORS: Record<string, number> = { rust: HERO_RUST, ...NECK_COLORS };

export interface BackItem {
  id: BackId;
  label: string;
  /** the tinted layer's file name */
  layer: string;
  /** the untinted layer's file name */
  detail: string;
  /** color when none is picked */
  defaultColor: string;
}

export const BACK_ITEMS: readonly BackItem[] = [
  { id: 'cape', label: 'Hero cape', layer: 'acc-cape', detail: 'acc-cape-detail', defaultColor: 'blue' },
];

/**
 * Per-pet hide list, like NECK_HIDDEN. Empty: Don confirmed Chewy keeps the
 * cape showing (no tie or clasp is painted on him).
 */
export const BACK_HIDDEN: Record<string, readonly BackId[]> = {};

export function backItemById(id: unknown): BackItem | undefined {
  return BACK_ITEMS.find((b) => b.id === id);
}

export function isBackHidden(petId: string, id: BackId): boolean {
  return BACK_HIDDEN[petId]?.includes(id) ?? false;
}

/** A saved pick, checked: undefined for anything unknown. */
export function validBack(raw: unknown): BackPick | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const item = backItemById(r.id);
  if (!item) return undefined;
  const pick: BackPick = { id: item.id };
  if (typeof r.color === 'string' && r.color in CAPE_COLORS) pick.color = r.color;
  return pick;
}

/** The tint the cape is drawn with. */
export function backTint(pick: BackPick): number {
  const item = backItemById(pick.id);
  return CAPE_COLORS[pick.color ?? item?.defaultColor ?? 'blue'] ?? CAPE_COLORS.blue;
}

/** The layers a back pick adds for this pet (tinted layer, then detail), or none. */
export function backLayers(pick: BackPick | undefined, petId: string): CoatLayer[] {
  if (!pick) return [];
  const item = backItemById(pick.id);
  if (!item || isBackHidden(petId, item.id)) return [];
  return [{ layer: item.layer, tint: backTint(pick) }, { layer: item.detail }];
}

/** The Wardrobe menu icon (256 x 256, painted in the default bandana blue). */
export function backIconUrl(id: BackId): string {
  return `art/wardrobe/${id}-icon.webp`;
}
