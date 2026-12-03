/**
 * Rides (1 December, from the runner ads): something big waits on the trail,
 * the pet hops on and rides it for a stretch, faster than running, grabbing
 * treats from up there, then hops off. Pictures in src/art/rideArt.ts.
 */
export type RideKind = 'bus' | 'wagon' | 'sled' | 'boat' | 'lift' | 'coaster' | 'zip';

export const RIDE = {
  firstM: 110, // the first ride comes after this far
  lengthM: 75, // how far a ride goes
  speed: 1.3, // a ride goes this much faster than running
  hopLeadPx: 70, // a pet that runs up to it without jumping hops on by itself from this close
  // (Don, 3 Dec: pets landed on the deck's back edge with their back legs in the air, so once
  // aboard the ride eases back under the pet, this many px a frame, until it stands well on)
  settlePx: 4,
};

export interface RideDef {
  key: string;
  /** The picture's size in game px (as painted in rideArt.ts). */
  w: number;
  h: number;
  /** Where the pet stands: from x0 to x1 across the picture, at height `top` (from the picture's top). */
  roof: [number, number];
  top: number;
  /** How far the picture's bottom sits below the ground line (wheels on the road, a boat in the water); less than 0 floats it up (the zip-line, the window-washer's lift). */
  sink: number;
  /** What it hangs from, drawn while it's on screen: the zip-line's cable across the screen, or the lift's two cables up to the roof. */
  hang?: 'zip' | 'lift';
  hello: string;
  bye: string;
}

export const RIDES: Record<RideKind, RideDef> = {
  bus: { key: 'ride-bus', w: 240, h: 120, roof: [10, 228], top: 4, sink: 0, hello: 'All aboard the bus!', bye: 'Our stop! Hop off!' },
  wagon: { key: 'ride-wagon', w: 250, h: 100, roof: [6, 156], top: 30, sink: 0, hello: 'Hay ride!', bye: 'End of the hay ride! Hop off!' },
  sled: { key: 'ride-sled', w: 170, h: 48, roof: [10, 146], top: 26, sink: 4, hello: 'Sled ride! Wheee!', bye: 'Hop off!' },
  boat: { key: 'ride-boat', w: 200, h: 96, roof: [18, 158], top: 52, sink: 18, hello: 'All aboard the swan boat!', bye: 'Back to the pier! Hop off!' },
  // (3 December, the worlds' new levels; pictures painted in code in art/worldArt.ts)
  lift: { key: 'ride-lift', w: 200, h: 70, roof: [12, 188], top: 36, sink: -70, hang: 'lift', hello: 'The window washer\u2019s lift! Going along the roofs', bye: 'Next roof! Hop off!' },
  coaster: { key: 'ride-coaster', w: 230, h: 90, roof: [16, 150], top: 34, sink: 0, hello: 'Roller coaster! Hold on!', bye: 'What a ride! Hop off!' },
  zip: { key: 'ride-zip', w: 150, h: 110, roof: [26, 124], top: 80, sink: -90, hang: 'zip', hello: 'Zip-line! Wheee over the treetops!', bye: 'Platform ahead! Hop off!' },
};
