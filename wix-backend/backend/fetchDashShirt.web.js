// backend/fetchDashShirt.web.js
// Fetch Dash shirt links (8 Dec 2026): the Design Your Pet page calls this when
// its address has ?design=<id>, to open the player's own hero portrait from
// the game, ready to put on a shirt. The rules (game portraits only, 7 days,
// never a "personal use only" pet name) are in backend/fetchDashPets.js; the
// lookup is openGameDesignForShirt in backend/appBackend.js.
//
// Answers { ok: true, designId, previewArtUrl, generatedArtUrl, styleChoice, customText }
// or { ok: false, code, message } with a message the page can show as it is.
// Like the page's other calls, only the preview ever reaches the browser; the
// print file stays on the server.
import { Permissions, webMethod } from 'wix-web-module';
import { openGameDesignForShirt } from 'backend/appBackend';

export const openSharedDesign = webMethod(Permissions.Anyone, async (designId) => openGameDesignForShirt(designId));
