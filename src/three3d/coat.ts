import * as THREE from 'three';

/**
 * Coat colors, patterns and white markings for the 3D pets, painted onto a model's own texture in code.
 *
 * Each stock pet is one Meshy model in one coat. paintCoat draws the model's skin unrolled (its triangles at
 * their texture coordinates) into a new texture once, when the pet loads, recoloring every point by what
 * the texture shows there (fur, painted black or white areas, eyes and nose) and by where on the standing
 * body it is (paws, chest, tail tip, stripes round the ribs). After that the pet is drawn as any other
 * model, so a coat costs nothing during a run, and there's nothing more to download.
 */
export interface Coat3d {
  /** the main fur color */
  fur: number;
  /** what the model's painted black areas turn into (saddle, mask); none = they stay */
  dark?: number;
  /** what the model's white or cream areas turn into; none = they stay */
  light?: number;
  pattern?: CoatPattern;
  /** the pattern's colors */
  p1?: number;
  p2?: number;
  /** a color the tail darkens to toward its tip */
  tail?: number;
  chest?: boolean;
  socks?: boolean;
  blaze?: boolean;
  tailtip?: boolean;
  /** gray muzzle */
  muzzle?: boolean;
}
export type CoatPattern = 'blacktan' | 'brindle' | 'tabby' | 'merle' | 'calico' | 'tortie' | 'points' | 'tuxedo' | 'bicolor';
const PATTERNS: CoatPattern[] = ['blacktan', 'brindle', 'tabby', 'merle', 'calico', 'tortie', 'points', 'tuxedo', 'bicolor'];

/**
 * What paintCoat has to know about a model. Places are in body heights (y up from the ground, z toward
 * the nose, x to the side), measured on the model as it stands.
 */
interface ModelCoat {
  /** the fur color it was painted in (the middle of its texture) */
  fur: number;
  /** an eye: x, y, z (the other one mirrors it) */
  eye: [number, number, number];
  eyeR?: number;
  /** the nose: y, z */
  nose: [number, number];
  /** where its middle is, side to side, when its tail bends far enough out to push the body off center */
  middle?: number;
  /** the texture has black fur (not only a nose and eyes): recolored by Coat3d.dark */
  black?: boolean;
  /** the main fur is black (a black and white Collie): Coat3d.fur colors it, and only the white stays */
  blackFur?: boolean;
  /** the texture has white or cream fur: brightness from, to, and how colorful it may be (0 to 1) */
  white?: [number, number, number];
}
const MODELS: Record<string, ModelCoat> = {
  beagle: { fur: 0x946024, eye: [0.065, 0.822, 0.512], nose: [0.763, 0.65], black: true, white: [0.6, 0.78, 0.5] },
  bulldog: { fur: 0xc8a478, eye: [0.095, 0.852, 0.692], nose: [0.822, 0.792] },
  cat_ginger: { fur: 0xd0762a, eye: [0.056, 0.707, 0.563], eyeR: 0.027, nose: [0.649, 0.616], white: [0.62, 0.76, 0.5] },
  chihuahua: { fur: 0xd29a6a, eye: [0.074, 0.83, 0.433], nose: [0.777, 0.519], white: [0.76, 0.86, 0.3] },
  corgi: { fur: 0xce8840, eye: [0.073, 0.71, 0.561], nose: [0.63, 0.714] },
  doodle: { fur: 0xd8a460, eye: [0.06, 0.863, 0.683], nose: [0.792, 0.812] },
  doxie: { fur: 0xa05624, eye: [0.08, 0.888, 0.752], nose: [0.78, 0.964] },
  frenchie: { fur: 0xd4a876, eye: [0.09, 0.741, 0.559], nose: [0.702, 0.624], black: true },
  golden: { fur: 0xd0944a, eye: [0.065, 0.885, 0.725], nose: [0.805, 0.862] },
  gsd: { fur: 0xc4965a, eye: [0.049, 0.782, 0.648], nose: [0.698, 0.788], black: true },
  pug: { fur: 0xd5ad72, eye: [0.107, 0.819, 0.615], eyeR: 0.026, nose: [0.795, 0.68], black: true },
  bully: { fur: 0xd0a372, eye: [0.075, 0.884, 0.654], nose: [0.822, 0.786] },
  spitz: { fur: 0x8f8984, eye: [0.052, 0.796, 0.515], nose: [0.719, 0.628], white: [0.64, 0.8, 0.4] },
  collie: { fur: 0x141414, eye: [0.06, 0.84, 0.753], nose: [0.761, 0.895], blackFur: true, white: [0.4, 0.68, 0.5] },
  terrier: { fur: 0xd5b07e, eye: [0.066, 0.843, 0.504], nose: [0.764, 0.652] },
  fluffy: { fur: 0xd7a468, eye: [0.079, 0.848, 0.526], nose: [0.784, 0.689] },
  spaniel: { fur: 0xd49f5e, eye: [0.062, 0.899, 0.595], nose: [0.838, 0.731] },
  athletic: { fur: 0xc9955e, eye: [0.048, 0.924, 0.543], nose: [0.867, 0.658], middle: 0.0335 },
  dane: { fur: 0xc9a26d, eye: [0.045, 0.93, 0.497], nose: [0.869, 0.612], middle: 0.029, black: true },
  mastiff: { fur: 0xcbab82, eye: [0.063, 0.894, 0.65], nose: [0.846, 0.761], black: true },
  tibetan: { fur: 0xe0b480, eye: [0.053, 0.846, 0.584], nose: [0.773, 0.7] },
  jrt: { fur: 0xd0a46f, eye: [0.075, 0.888, 0.525], nose: [0.82, 0.663] },
  papillon: { fur: 0xc78d55, eye: [0.053, 0.752, 0.467], nose: [0.71, 0.57] },
  bullterrier: { fur: 0xb77241, eye: [0.063, 0.805, 0.567], nose: [0.679, 0.689] },
  sighthound: { fur: 0xcba478, eye: [0.044, 0.918, 0.618], nose: [0.833, 0.758] },
  walker: { fur: 0xc99660, eye: [0.06, 0.885, 0.537], nose: [0.824, 0.675] },
  setter: { fur: 0xaf603d, eye: [0.053, 0.919, 0.636], nose: [0.86, 0.788] },
  afghan: { fur: 0xd1a674, eye: [0.043, 0.92, 0.564], nose: [0.849, 0.685] },
  lhasa: { fur: 0xddb47d, eye: [0.075, 0.849, 0.535], nose: [0.807, 0.641] },
  cat_longhair: { fur: 0xc97936, eye: [0.05, 0.687, 0.583], eyeR: 0.025, nose: [0.639, 0.639], white: [0.62, 0.76, 0.5] },
  cat_persian: { fur: 0xd98745, eye: [0.069, 0.676, 0.594], eyeR: 0.028, nose: [0.651, 0.638], white: [0.62, 0.76, 0.5] },
  cat_chunky: { fur: 0xcb7c3a, eye: [0.056, 0.69, 0.582], eyeR: 0.025, nose: [0.643, 0.629], white: [0.62, 0.76, 0.5] },
  cat_exotic: { fur: 0xd08141, eye: [0.069, 0.657, 0.608], eyeR: 0.028, nose: [0.629, 0.654], white: [0.62, 0.76, 0.5] },
  cat_fold: { fur: 0xc87b43, eye: [0.065, 0.705, 0.579], eyeR: 0.029, nose: [0.659, 0.624], white: [0.62, 0.76, 0.5] },
  cat_slim: { fur: 0xdc7e2f, eye: [0.044, 0.687, 0.592], eyeR: 0.021, nose: [0.636, 0.635], white: [0.62, 0.76, 0.5] },
  lab: { fur: 0xe8c084, eye: [0.065, 0.897, 0.693], nose: [0.828, 0.833] },
};

/** Whether this model can be painted in other coats. */
export const canPaint = (model: string): boolean => !!MODELS[model];

const VERT = /* glsl */ `
  attribute vec3 aPart; // how much of this point is leg, head, and how far along the tail (0 to 1)
  uniform float uH, uMiddle;
  varying vec3 vP; varying vec3 vN; varying vec3 vPart; varying vec2 vUv2;
  void main() {
    vP = position / uH - vec3(uMiddle, 0.0, 0.0); vN = normal; vPart = aPart; vUv2 = uv;
    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uBase, uFur, uDark, uLight, uP1, uP2, uTail, uEye, uWhite;
  uniform vec2 uNose;
  uniform float uEyeR, uHasBlack, uBlackFur, uDarkOn, uLightOn, uTailOn;
  uniform int uPattern;
  uniform vec4 uMarks; // chest, socks, blaze, tail tip
  uniform float uMuzzle;
  varying vec3 vP; varying vec3 vN; varying vec3 vPart; varying vec2 vUv2;

  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 3.1) * 0.15; }
  float luma(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  float ball(vec3 p, vec3 c, float r, float soft) { return 1.0 - smoothstep(r - soft, r + soft, distance(p, c)); }
  // a color shaded as the painted fur is: s is 1 at the fur's usual brightness. A pale coat takes less of the
  // painted shading (white fur isn't brown in its folds), a black one more light on its raised hairs.
  vec3 shaded(vec3 c, float s) {
    float l = luma(c);
    float k = mix(1.25, 0.72, smoothstep(0.15, 0.9, l));
    return c * clamp(pow(max(s, 0.02), k), 0.25, mix(1.9, 1.08, smoothstep(0.15, 0.8, l)));
  }

  void main() {
    vec3 t = texture2D(uMap, vUv2).rgb; // (as saved: sRGB)
    vec3 p = vec3(abs(vP.x), vP.yz);
    float l = luma(t), mx = max(t.r, max(t.g, t.b)), sat = (mx - min(t.r, min(t.g, t.b))) / max(mx, 0.01);
    float leg = vPart.x, head = vPart.y, tailT = vPart.z;
    // ragged edges for everything that has one, as fur meets fur
    float rag = (fbm(vP * 38.0) - 0.5) + (noise(vP * vec3(150.0, 60.0, 150.0)) - 0.5) * 0.35;

    // (a black and white model has specks of the other color along its pieces' edges: go by what's around)
    if (uBlackFur > 0.5) {
      float around = l;
      for (int i = 0; i < 16; i++) {
        float a = float(i) * 0.7854;
        around += luma(texture2D(uMap, vUv2 + vec2(cos(a), sin(a)) * (i < 8 ? 0.003 : 0.006)).rgb);
      }
      around /= 17.0;
      l = clamp(l, around - 0.12, around + 0.12);
      t *= clamp(l / max(luma(t), 0.02), 0.2, 4.0);
    }
    // what the texture shows here
    float baseL = luma(uBase);
    float black = (1.0 - smoothstep(0.16, 0.42, l / baseL)) * (1.0 - uBlackFur);
    float white = uWhite.y > 0.0 ? smoothstep(uWhite.x, uWhite.y, l) * (1.0 - smoothstep(uWhite.z - 0.12, uWhite.z + 0.04, sat)) : 0.0;
    float pink = smoothstep(0.0, 0.07, t.b - t.g) * smoothstep(0.1, 0.2, t.r - t.g) * step(0.3, head);
    vec3 nose = vec3(0.0, uNose);
    float face = distance(uEye, nose);
    float eyes = ball(p, uEye, uEyeR, uEyeR * 0.22);
    float noseLeather = ball(p * vec3(0.8, 1.0, 1.0), nose, face * 0.3, face * 0.06);

    // the fur, in its new color
    float s = uBlackFur > 0.5 ? 0.9 + l * 1.6 : mix(l / baseL, 1.0, black * uHasBlack);
    // (black fur painted pale must not leave a dark line where it met the rest)
    s = mix(s, max(s, 0.86), uDarkOn * smoothstep(0.3, 0.6, luma(uDark)) * (1.0 - step(0.3, head) * ball(p, mix(nose, uEye, 0.5), face, 0.02)));
    vec3 fur = uFur;
    float muzzleZ = smoothstep(uEye.z - face * 0.1, uEye.z + face * 0.35, p.z + rag * 0.05) * step(0.3, head) * smoothstep(uEye.y + face * 0.25, uEye.y - face * 0.2, p.y);
    float low = 1.0 - smoothstep(0.17, 0.2, p.y + rag * 0.05);
    if (uTailOn > 0.5) fur = mix(fur, uTail, smoothstep(0.1, 1.0, tailT) * 0.75);
    if (uPattern == 1) { // black and tan: uP1 all over, the fur color at the points
      float legs = 1.0 - smoothstep(0.24, 0.29, p.y + rag * 0.08 - leg * 0.03);
      float side = muzzleZ * smoothstep(face * 0.1, face * 0.24, p.x + (uNose.x - p.y) * 0.5 + rag * 0.02);
      float brow = ball(p, uEye + vec3(-0.008, uEyeR * 1.75, -0.005), uEyeR * 0.72, 0.008) * step(0.3, head);
      float chest = (1.0 - head) * smoothstep(0.35, 0.65, vN.z) * smoothstep(0.03, 0.05, p.x + rag * 0.02) * smoothstep(0.32, 0.36, p.y + rag * 0.05) * (1.0 - smoothstep(0.44, 0.49, p.y + rag * 0.05));
      float under = smoothstep(0.55, 0.85, -vN.y) * (1.0 - head) * step(tailT, 0.01) * 0.8;
      float vent = smoothstep(0.5, 0.8, -vN.z) * (1.0 - smoothstep(0.02, 0.05, p.x + rag * 0.03)) * smoothstep(0.25, 0.3, p.y) * step(tailT, 0.02) * step(p.z, 0.0);
      fur = mix(uP1, fur * 0.88, clamp(max(max(max(legs, side), max(brow, chest)), max(under, vent)), 0.0, 1.0));
    } else if (uPattern == 2) { // brindle: thin broken stripes down the ribs and round the legs
      float w = mix(vP.z + p.y * 0.25, p.y, smoothstep(0.3, 0.8, leg) * step(p.y, 0.45));
      float a = sin(w * 150.0 + fbm(vP * 10.0) * 14.0);
      fur = mix(fur, uP1, smoothstep(-0.2, 0.7, a + rag * 1.6) * smoothstep(0.3, 0.55, fbm(vP * 21.0 + 5.0) + 0.05) * 0.8);
    } else if (uPattern == 3) { // mackerel tabby: wider stripes, a dark back, rings on legs and tail
      float w = mix(vP.z + p.y * 0.18, p.y, smoothstep(0.3, 0.8, leg) * step(p.y, 0.42));
      w = mix(w, tailT * 0.55, step(0.05, tailT));
      float a = sin(w * 62.0 + (fbm(vP * 7.0) - 0.5) * 5.0);
      float st = smoothstep(0.25, 0.7, a + rag * 0.5) * (1.0 - smoothstep(0.3, 0.75, -vN.y));
      st = max(st, smoothstep(0.88, 0.99, vN.y) * (1.0 - head) * step(leg, 0.5) * 0.8);
      float brow = step(0.3, head) * smoothstep(uEye.y + uEyeR * 1.1, uEye.y + uEyeR * 1.8, p.y);
      float m = smoothstep(0.1, 0.6, sin(p.x * 190.0 + 1.2 + rag)) * brow; // the lines up a tabby's forehead
      st = mix(st, m, step(0.3, head) * smoothstep(uEye.z - 0.16, uEye.z - 0.06, p.z));
      st *= 1.0 - muzzleZ;
      fur = mix(fur, uP1, st * 0.82);
    } else if (uPattern == 4) { // merle, dapple: dark torn patches (uP1) over the fur color
      float m = smoothstep(0.52, 0.57, fbm(vP * vec3(9.0, 11.0, 9.0) + 2.0) + rag * 0.1);
      fur = mix(fur, uP1, m);
    } else if (uPattern == 5) { // calico: big orange and black patches on white
      float a = fbm(vP * 4.2 + vec3(3.7, 1.1, 0.4)), b = fbm(vP * 4.6 + vec3(11.0, 5.0, 8.0));
      float up = smoothstep(0.3, 0.5, p.y + rag * 0.05) * (1.0 - smoothstep(0.2, 0.6, -vN.y)) * (1.0 - muzzleZ);
      fur = mix(fur, uP1, smoothstep(0.5, 0.52, a + rag * 0.05) * up);
      fur = mix(fur, uP2, smoothstep(0.52, 0.54, b + rag * 0.05) * up);
    } else if (uPattern == 6) { // tortoiseshell: a fine mottle
      fur = mix(fur, uP1, smoothstep(0.5, 0.56, fbm(vP * vec3(13.0, 16.0, 13.0)) + rag * 0.16) * 0.9);
    } else if (uPattern == 7) { // points: face, ears, lower legs and tail
      float mask = smoothstep(0.2, 0.7, head) * smoothstep(uEye.z - 0.17, uEye.z - 0.03, p.z + rag * 0.03);
      float ears = step(0.3, head) * smoothstep(uEye.y + 0.075, uEye.y + 0.13, p.y + rag * 0.02) * smoothstep(0.02, 0.05, p.x);
      float legs = 1.0 - smoothstep(0.1, 0.36, p.y + rag * 0.03);
      fur = mix(fur, uP1, max(max(mask, ears), max(legs * step(tailT, 0.02), smoothstep(0.0, 0.3, tailT))) * 0.92);
    }

    // white fur: the picked markings, and the two cat patterns made of white
    float wh = 0.0;
    float front = (1.0 - smoothstep(0.35, 0.65, head)) * (1.0 - smoothstep(uNose.x - 0.02, uNose.x + 0.02, p.y)) * smoothstep(0.25, 0.6, vN.z - p.x * 1.2 + rag * 0.3) * smoothstep(0.24, 0.3, p.y) * step(0.0, p.z);
    float bib = front * (1.0 - smoothstep(0.075, 0.1, p.x + rag * 0.05));
    float paws = 1.0 - smoothstep(0.115, 0.135, p.y + rag * 0.05);
    float blaze = step(0.3, head) * smoothstep(0.1, 0.35, vN.z + vN.y * 0.9) * (1.0 - smoothstep(0.0, 0.012, p.x + rag * 0.012 - mix(0.017, face * 0.36, smoothstep(uEye.y - face * 0.05, uNose.x, p.y)))) * (1.0 - smoothstep(uEye.y + face * 0.55, uEye.y + face * 0.8, p.y + rag * 0.02));
    if (uPattern == 8) { // tuxedo: bib, belly, chin and paws
      wh = max(max(bib, paws), smoothstep(0.55, 0.85, -vN.y + rag * 0.2) * (1.0 - head) * step(p.y, 0.6) * step(tailT, 0.02));
      wh = max(wh, step(0.3, head) * (1.0 - smoothstep(face * 0.55, face * 0.7, distance(p * vec3(0.8, 1.0, 1.0), nose - vec3(0.0, face * 0.35, 0.0)) + rag * 0.01)));
    } else if (uPattern == 9) { // bicolor: white lower half, legs and face blaze
      wh = 1.0 - smoothstep(0.4, 0.43, p.y + rag * 0.08 - smoothstep(0.1, 0.35, p.z) * 0.14);
      wh = max(wh, max(blaze, step(0.3, head) * (1.0 - smoothstep(face * 0.8, face * 0.95, distance(p, nose - vec3(0.0, face * 0.3, 0.0)) + rag * 0.01))));
      wh *= step(tailT, 0.05);
    }
    wh = max(wh, uMarks.x * bib);
    wh = max(wh, uMarks.y * low);
    wh = max(wh, uMarks.z * blaze);
    wh = max(wh, uMarks.w * smoothstep(0.74, 0.8, tailT + rag * 0.05));
    vec3 col = shaded(mix(fur, vec3(0.965, 0.945, 0.915), clamp(wh, 0.0, 1.0)), s);
    float gm = uMuzzle * muzzleZ;
    col = mix(col, shaded(vec3(0.85, 0.83, 0.79), s), gm * 0.8);

    // the model's own white or cream fur
    vec3 lightCol = uLightOn > 0.5 ? uLight * clamp(l / 0.88, 0.5, 1.06) : t;
    col = mix(col, mix(lightCol, col, clamp(wh, 0.0, 1.0)), white);
    // its black fur (a saddle, a mask), or just its dark lines and leather, which stay as painted
    vec3 darkCol = uDarkOn > 0.5 ? uDark * (0.82 + l * 2.2) : t;
    darkCol = mix(darkCol, vec3(0.965, 0.945, 0.915) * (0.85 + l), clamp(wh, 0.0, 1.0) * uHasBlack);
    col = mix(col, darkCol, black);
    col = mix(col, t, pink * 0.75);
    col = mix(col, t * mix(0.45, 1.0, smoothstep(0.2, 0.4, luma(fur))), noseLeather * (1.0 - smoothstep(0.3, 0.55, l / max(baseL, 0.4))));
    col = mix(col, t, eyes);
    col = clamp(col, 0.0, 1.0);
    // the target is an sRGB texture: hand it linear light
    gl_FragColor = vec4(mix(col / 12.92, pow((col + 0.055) / 1.055, vec3(2.4)), step(0.04045, col)), 1.0);
  }`;

/**
 * The second pass: fills the gaps between the skin's pieces with the nearest paint. Seen from far off, a texture is
 * read many points at once, so bare gaps would show up as thin lines along every seam.
 */
const FILL = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uPx;
  uniform vec3 uFill;
  varying vec2 vUv2;
  void main() {
    vec4 c = texture2D(uMap, vUv2);
    for (int r = 0; r < 6 && c.a < 0.5; r++) {
      float d = pow(1.8, float(r)) * 1.5 * uPx;
      for (int i = 0; i < 8 && c.a < 0.5; i++) {
        float a = float(i) * 0.7854;
        c = texture2D(uMap, vUv2 + vec2(cos(a), sin(a)) * d);
      }
    }
    gl_FragColor = vec4(c.a < 0.5 ? uFill : c.rgb, 1.0);
  }`;

/** Leg, head and along-the-tail for every point of the skin, from the bones that move it. */
function parts(mesh: THREE.SkinnedMesh): THREE.BufferAttribute {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const idx = g.attributes.skinIndex;
  const w = g.attributes.skinWeight;
  const kind = mesh.skeleton.bones.map((b) => (/^(front|rear)/i.test(b.name) ? 1 : /^(head|jaw|ear)/i.test(b.name) ? 2 : /^tail/i.test(b.name) ? 3 : 0));
  const out = new Float32Array(pos.count * 3);
  const tail = new Float32Array(pos.count);
  // how far along the tail: the distance from where it leaves the body
  const root = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    let body = 0;
    for (let k = 0; k < 4; k++) {
      const q = w.getComponent(i, k);
      const t = kind[idx.getComponent(i, k)];
      if (t === 1) out[i * 3] += q;
      else if (t === 2) out[i * 3 + 1] += q;
      else if (t === 3) tail[i] += q;
      else body += q;
    }
    if (tail[i] > 0.25 && body > 0.25) { root.add(new THREE.Vector3().fromBufferAttribute(pos, i)); n++; }
  }
  if (n) {
    root.divideScalar(n);
    const p = new THREE.Vector3();
    let far = 0;
    const d = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) if (tail[i] > 0.5) far = Math.max(far, (d[i] = p.fromBufferAttribute(pos, i).distanceTo(root)));
    for (let i = 0; i < pos.count; i++) if (tail[i] > 0.5) out[i * 3 + 2] = d[i] / far;
  }
  return new THREE.BufferAttribute(out, 3);
}

const rgb = (c: number) => new THREE.Vector3(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);

/**
 * Paints a coat onto a loaded pet (its scene, before it is scaled or posed). Returns a function that frees the
 * painted texture, or undefined when this model has no entry in MODELS (it keeps its own coat).
 */
export function paintCoat(renderer: THREE.WebGLRenderer, pet: THREE.Object3D, model: string, coat: Coat3d): (() => void) | undefined {
  const m = MODELS[model];
  let mesh: THREE.SkinnedMesh | undefined;
  pet.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh ??= o as THREE.SkinnedMesh; });
  const mat = mesh?.material as THREE.MeshStandardMaterial | undefined;
  // (its own picture, also when it's painted a second time)
  const map = (mat?.userData.ownMap as THREE.Texture | undefined) ?? mat?.map;
  if (!m || !mesh || !mat || !map) return undefined;
  const geo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, mesh.geometry.attributes[k]);
  geo.setIndex(mesh.geometry.index);
  geo.setAttribute('aPart', parts(mesh));
  mesh.geometry.computeBoundingBox();
  const size = (map.image as { width?: number }).width || 2048;
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace, anisotropy: map.anisotropy });
  const first = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, colorSpace: THREE.SRGBColorSpace });
  target.texture.wrapS = map.wrapS;
  target.texture.wrapT = map.wrapT;
  const was = map.colorSpace;
  map.colorSpace = THREE.NoColorSpace; // read as saved
  map.needsUpdate = true;
  const v = (c: number | undefined) => ({ value: rgb(c ?? 0) });
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      uMap: { value: map }, uH: { value: mesh.geometry.boundingBox!.max.y }, uMiddle: { value: m.middle ?? 0 },
      uBase: v(m.fur), uFur: v(coat.fur), uDark: v(coat.dark), uLight: v(coat.light), uP1: v(coat.p1), uP2: v(coat.p2), uTail: v(coat.tail),
      uEye: { value: new THREE.Vector3(...m.eye) }, uEyeR: { value: m.eyeR ?? 0.02 }, uNose: { value: new THREE.Vector2(...m.nose) },
      uWhite: { value: new THREE.Vector3(...(m.white ?? [0, 0, 0])) },
      uHasBlack: { value: m.black ? 1 : 0 }, uBlackFur: { value: m.blackFur ? 1 : 0 },
      uDarkOn: { value: coat.dark === undefined ? 0 : 1 }, uLightOn: { value: coat.light === undefined ? 0 : 1 }, uTailOn: { value: coat.tail === undefined ? 0 : 1 },
      uPattern: { value: coat.pattern ? PATTERNS.indexOf(coat.pattern) + 1 : 0 },
      uMarks: { value: new THREE.Vector4(+!!coat.chest, +!!coat.socks, +!!coat.blaze, +!!coat.tailtip) }, uMuzzle: { value: +!!coat.muzzle },
    },
  });
  const skin = new THREE.Mesh(geo, material);
  const under = new THREE.Color(coat.pattern === 'blacktan' ? coat.p1! : coat.fur);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv2; void main() { vUv2 = uv; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: FILL, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uMap: { value: first.texture }, uPx: { value: 1 / size }, uFill: { value: under } },
  }));
  const cam = new THREE.Camera();
  const before = renderer.getRenderTarget();
  const clear = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  const auto = renderer.autoClear;
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 0);
  for (const [mesh2, to] of [[skin, first], [fill, target]] as const) {
    mesh2.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh2);
    renderer.setRenderTarget(to);
    renderer.render(scene, cam);
  }
  renderer.setClearColor(clear, alpha);
  // Only the first two smaller sizes: further down, two pieces that lie side by side in the picture blend into each
  // other, and a white paw drew a thin line across a black back.
  const gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.state.bindTexture(gl.TEXTURE_2D, (renderer.properties.get(target.texture) as { __webglTexture: WebGLTexture }).__webglTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
  renderer.setRenderTarget(before);
  renderer.autoClear = auto;
  map.colorSpace = was;
  map.dispose(); // (its copy on the graphics card; the picture itself stays, so it can be painted again)
  geo.deleteAttribute('aPart');
  material.dispose();
  fill.geometry.dispose();
  fill.material.dispose();
  first.dispose();
  mat.userData.ownMap = map;
  mat.map = target.texture;
  mat.needsUpdate = true;
  return () => { target.dispose(); };
}
