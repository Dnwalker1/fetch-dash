// Sharing a picture (Dec 13 2026).
//
// The end cards draw a picture of the pet with the run's result. Inside the
// phone app a web "download" link does nothing, so the picture goes to the
// app (mobile/share.ts), which opens the phone's share sheet: send it to a
// friend, post it, or save it to Photos. On the web the browser's own share
// sheet is used where there is one, and a download everywhere else.

import { track } from './analytics';

interface ShareWindow {
  ReactNativeWebView?: { postMessage(msg: string): void };
  __fdApp?: { share?: boolean; shareText?: boolean };
  __fetchDashShare?: { done(id: number, ok: boolean): void };
}

const w = window as unknown as ShareWindow;

let seq = 0;
const waiting = new Map<number, (ok: boolean) => void>();
w.__fetchDashShare = {
  done(id, ok) {
    waiting.get(id)?.(ok);
    waiting.delete(id);
  },
};

/** The phone app can open its share sheet (builds from Dec 13 2026 on). */
export function appCanShare(): boolean {
  return !!w.ReactNativeWebView && !!w.__fdApp?.share;
}

/** Words for the button: the app and phones share, a computer saves. */
export function shareLabel(): string {
  if (appCanShare()) return 'Share picture';
  const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  return typeof n.share === 'function' && typeof n.canShare === 'function' ? 'Share picture' : 'Save picture';
}

/**
 * Shares (or saves) a drawn picture. `where` names the card it came from,
 * for the statistics. Resolves true once it was handed on.
 */
export async function sharePicture(canvas: HTMLCanvasElement, fileName: string, title: string, where: string): Promise<boolean> {
  track('share_picture', { where });
  const data = canvas.toDataURL('image/jpeg', 0.88);
  if (appCanShare()) {
    const id = ++seq;
    return new Promise<boolean>((resolve) => {
      waiting.set(id, resolve);
      // the share sheet waits for the player, so only a missing answer from an older app times out
      window.setTimeout(() => {
        if (waiting.delete(id)) resolve(false);
      }, 120_000);
      w.ReactNativeWebView!.postMessage(JSON.stringify({ fd: 'share', type: 'image', id, data, name: fileName, title }));
    });
  }
  const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (typeof n.share === 'function' && typeof n.canShare === 'function') {
    try {
      const blob = await (await fetch(data)).blob();
      const file = new File([blob], fileName, { type: 'image/jpeg' });
      if (n.canShare({ files: [file] })) {
        await n.share({ files: [file], title });
        return true;
      }
    } catch (e) {
      // the player closed the share sheet: nothing more to do
      if (e instanceof DOMException && e.name === 'AbortError') return false;
    }
  }
  const a = document.createElement('a');
  a.href = data;
  a.download = fileName;
  a.click();
  return true;
}

/**
 * Shares a line of text with a link (a race challenge, race.ts): the phone's
 * share sheet in the app (builds from Dec 17 2026) or the browser's, else it
 * is copied. Resolves 'shared', 'copied' or 'failed' (then the card shows
 * the link to copy by hand).
 */
export async function shareText(text: string, where: string): Promise<'shared' | 'copied' | 'failed'> {
  track('share_text', { where });
  if (w.ReactNativeWebView && w.__fdApp?.shareText) {
    const id = ++seq;
    const ok = await new Promise<boolean>((resolve) => {
      waiting.set(id, resolve);
      window.setTimeout(() => {
        if (waiting.delete(id)) resolve(false);
      }, 120_000);
      w.ReactNativeWebView!.postMessage(JSON.stringify({ fd: 'share', type: 'text', id, text }));
    });
    return ok ? 'shared' : 'failed';
  }
  const n = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (!w.ReactNativeWebView && typeof n.share === 'function') {
    try {
      await n.share({ text });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'failed';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
