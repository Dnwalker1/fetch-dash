// The My Pet live test (paid: about 12-15 cents a pet). Runs the game's own
// code against goodwookie.com, so `npm run dev` needs .env.local with
// VITE_DYP_API_BASE and VITE_DYP_APP_KEY. Driven by live.mjs, one fresh
// browser profile (one new "phone") per pet, so the per-phone limits hold.
import { fetchMyPetAllowance, matchPhoto, upload } from '../../../src/mypet/api';
import { livePainter, lookForMatch, makeMyPet } from '../../../src/mypet/make';
import { BACK_POSES, SIDE_POSES, lookListing } from '../../../src/mypet/rig';
import { loadMyPets, myPetCardUrl, myPetLayer, myPetUrl } from '../../../src/mypet/frames';
import { LIVE, preparePhoto } from '../../../src/hero/api';

const out = document.getElementById('out')!;
const log = (s: string) => { out.textContent += `\n${s}`; console.log(s); };
const dataUrl = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(b); });
const urlData = async (u: string) => dataUrl(await (await fetch(u)).blob());

(window as any).runPet = async (photoDataUrl: string, name: string, paint: boolean) => {
  const t0 = performance.now();
  const ms: Record<string, number> = {};
  if (!LIVE) return { error: 'not live: .env.local needs VITE_DYP_API_BASE and VITE_DYP_APP_KEY' };
  try {
    const before = await fetchMyPetAllowance();
    if (!before) return { error: 'allowance route did not answer (Wix paste not live?)' };
    const photo = await (await fetch(photoDataUrl)).blob();
    const fileId = await upload('photo', await preparePhoto(photo, 1024));
    const m = await matchPhoto(fileId, lookListing());
    ms.match = performance.now() - t0;
    const result: any = { before, match: m.match, look: lookForMatch(m.match).id, ms };
    if (!paint || !m.match.is_pet_photo || m.match.has_person) return result;
    const live = livePainter(fileId, m.jobId, m.match);
    const sheets: Record<string, string> = {};
    const painter = {
      ...live,
      async paint(kind: 'side' | 'back', sheet: Blob, retry: boolean) {
        const t = performance.now();
        const b = await live.paint(kind, sheet, retry);
        ms[`paint-${kind}${retry ? '-retry' : ''}`] = performance.now() - t;
        sheets[`${kind}${retry ? '-retry' : ''}`] = await dataUrl(b);
        return b;
      },
    };
    const meta = await makeMyPet({ name, match: m.match, painter, onStep: (s) => log(`${name}: ${s}`) });
    ms.total = performance.now() - t0;
    await loadMyPets();
    const strips: Record<string, string> = {};
    for (const p of [...SIDE_POSES, ...BACK_POSES]) {
      const u = myPetUrl(myPetLayer(meta.id), p);
      if (u) strips[p] = await urlData(u);
    }
    const card = await urlData(myPetCardUrl(meta.id)!);
    return { ...result, meta, sheets, strips, card, after: await fetchMyPetAllowance() };
  } catch (e: any) {
    return { error: `${e?.code ?? ''} ${e?.message ?? e}`, ms: { ...ms, total: performance.now() - t0 } };
  }
};
log('loaded');
