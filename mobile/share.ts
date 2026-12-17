// Sharing a picture from the game (Dec 13 2026).
//
// The game draws its share picture (the pet with the run's result) on a
// canvas and sends it here as a JPEG data URL, because a web page's
// "download" link does nothing inside the app's WebView. This file writes it
// to the app's cache and opens the phone's share sheet, where the player can
// send it to a friend, post it, or save it to their photos.

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

interface ShareMsg {
  fd?: string;
  type?: string;
  id?: number;
  /** data:image/jpeg;base64,... */
  data?: string;
  /** file name, e.g. "biscuit-fetch-dash.jpg" */
  name?: string;
  /** a line for the share sheet's title */
  title?: string;
  /** type 'text': the message to share (a race challenge with its link) */
  text?: string;
}

type Reply = (js: string) => void;

function done(reply: Reply, id: number | undefined, ok: boolean): void {
  if (id === undefined) return;
  reply(`window.__fetchDashShare && window.__fetchDashShare.done(${Number(id)}, ${ok ? 'true' : 'false'}); true;`);
}

async function share(msg: ShareMsg, reply: Reply): Promise<void> {
  try {
    const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(msg.data ?? '');
    if (!m || !(await Sharing.isAvailableAsync())) return done(reply, msg.id, false);
    const safe = (msg.name ?? 'fetch-dash.jpg').replace(/[^a-z0-9.-]+/gi, '-').slice(0, 60) || 'fetch-dash.jpg';
    const file = new File(Paths.cache, safe);
    file.create({ overwrite: true });
    file.write(m[2], { encoding: 'base64' });
    await Sharing.shareAsync(file.uri, {
      mimeType: m[1] === 'png' ? 'image/png' : 'image/jpeg',
      UTI: m[1] === 'png' ? 'public.png' : 'public.jpeg',
      dialogTitle: msg.title ?? 'Share your hero',
    });
    done(reply, msg.id, true);
  } catch {
    done(reply, msg.id, false);
  }
}

/** A message with a link (a friend race, src/race.ts) through the phone's own share sheet. */
async function shareText(msg: ShareMsg, reply: Reply): Promise<void> {
  try {
    const text = (msg.text ?? '').slice(0, 600);
    if (!text) return done(reply, msg.id, false);
    const r = await Share.share({ message: text });
    done(reply, msg.id, r.action === Share.sharedAction);
  } catch {
    done(reply, msg.id, false);
  }
}

export const sharer = {
  /** Handles {fd:'share', type:'image', ...} messages from the game (src/share.ts). */
  handle(raw: string, reply: Reply): void {
    if (!raw.startsWith('{"fd":"share"')) return;
    let msg: ShareMsg;
    try {
      msg = JSON.parse(raw) as ShareMsg;
    } catch {
      return;
    }
    if (msg.type === 'image') void share(msg, reply);
    else if (msg.type === 'text') void shareText(msg, reply);
  },
};
