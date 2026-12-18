// Accessibility settings (Dec 17 2026, review: screens and controls).
//
// Bigger text: the cards and the words in a run (score, hints, notes) are
// drawn about 20% larger. Less motion: no screen shake or white flashes in a
// run, fewer bits of confetti, and the cards' own animations (the breathing
// Play button, the turning rays, sliding notes) stand still. A phone set to
// reduce motion starts with Less motion on.

const KEY = 'fetch-dash-access';

interface Access {
  bigText?: boolean;
  lessMotion?: boolean;
}

function load(): Access {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Access | null;
    if (v && typeof v === 'object') return v;
  } catch {
    // none saved
  }
  return {};
}

function save(a: Access): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    // kept for this session only
  }
}

function systemLessMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function bigText(): boolean {
  return load().bigText === true;
}

export function lessMotion(): boolean {
  const a = load();
  return a.lessMotion ?? systemLessMotion();
}

/** How much larger words in a run are drawn. */
export function textScale(): number {
  return bigText() ? 1.2 : 1;
}

/** A font size in px, scaled for Bigger text. */
export function fontPx(px: number): string {
  return `${Math.round(px * textScale())}px`;
}

export function setBigText(on: boolean): void {
  save({ ...load(), bigText: on });
  applyAccess();
}

export function setLessMotion(on: boolean): void {
  save({ ...load(), lessMotion: on });
  applyAccess();
}

/** The page's classes for the cards' CSS (cards.css, end): fd-big-text and fd-less-motion. */
export function applyAccess(): void {
  const c = document.documentElement.classList;
  c.toggle('fd-big-text', bigText());
  c.toggle('fd-less-motion', lessMotion());
}
