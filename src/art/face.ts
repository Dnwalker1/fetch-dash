/**
 * Face items from the Wardrobe (see docs/wardrobe-face.md): the sunglasses.
 *
 * They are painted per body in the 7 side poses (run, jump, slide, ready,
 * catch, swim, dive), in the body's own folder: acc-sunglasses-<pose>.webp.
 * They are never tinted (dark lenses with a small white shine). The 4 views
 * from behind (back-run, back-jump, back-lean-left, back-lean-right) have
 * the same files, but empty, so the loader needs no special case and the
 * glasses are hidden from behind as the list asks.
 *
 * A face item is drawn last, over the eyes (the detail layer) and over the
 * ear options, so a drop ear never hides the lens. It can be worn together
 * with a neck item.
 */

export type FaceId = 'sunglasses';

/** What the player picked. */
export interface FacePick {
  id: FaceId;
}

export interface FaceItem {
  id: FaceId;
  label: string;
  /** the layer's file name (never tinted) */
  layer: string;
}

export const FACE_ITEMS: readonly FaceItem[] = [{ id: 'sunglasses', label: 'Sunglasses', layer: 'acc-sunglasses' }];

/**
 * Per-pet hide list, like NECK_HIDDEN: face items a pet never shows, by pet
 * id (a breed id, a cat body folder, or a painted sheet id). Empty for now:
 * Chewy wears the sunglasses (painted under his sloth's paws, never over the
 * sloth).
 */
export const FACE_HIDDEN: Record<string, readonly FaceId[]> = {};

export function faceItemById(id: unknown): FaceItem | undefined {
  return FACE_ITEMS.find((f) => f.id === id);
}

export function isFaceHidden(petId: string, id: FaceId): boolean {
  return FACE_HIDDEN[petId]?.includes(id) ?? false;
}

/** A saved pick, checked: undefined for anything unknown. */
export function validFace(raw: unknown): FacePick | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const item = faceItemById((raw as Record<string, unknown>).id);
  return item ? { id: item.id } : undefined;
}

/** The layers a face pick adds for this pet (untinted), or none. */
export function faceLayers(pick: FacePick | undefined, petId: string): { layer: string; tint?: number }[] {
  if (!pick) return [];
  const item = faceItemById(pick.id);
  if (!item || isFaceHidden(petId, item.id)) return [];
  return [{ layer: item.layer }];
}

/** The Wardrobe menu icon (256 x 256). */
export function faceIconUrl(id: FaceId): string {
  return `art/wardrobe/${id}-icon.webp`;
}
