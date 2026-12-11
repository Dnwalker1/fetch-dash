/**
 * 8-bit music, made in code like the sound effects (sfx.ts): no audio files to
 * license, load or add to the download. Every tune here is original, written
 * for Fetch Dash.
 *
 * How it sounds like an old game console: four voices, the way those chips had
 * them. A pulse-wave lead (the thin, buzzy melody), a quieter pulse for chords
 * and arpeggios, a triangle-wave bass (with a little pulse on top so phone
 * speakers can hear it), and noise drums.
 *
 * A song is written as chords (one per bar, or two split by a comma) and a
 * melody in scale steps, 8 per bar (eighth notes). The bass, chords and drums
 * are filled in from the song's style names, so one melody can be dressed up
 * differently for different levels (see LEVEL_MUSIC).
 *
 * Melody steps: 1-7 are the notes of the song's scale (1 = its key note).
 *   '  one octave up per mark (1' 2'' ...)   ,  one octave down (5, 6,)
 *   # b  sharpen or flatten that note (#4, b7)
 *   .  hold the note before      -  rest
 *   a+b  two sixteenth notes in one eighth (5+6, 3+-)
 * Chords: a scale step (1-7, # and b allowed), optionally ending in M (major),
 *   m (minor) or 7 (adds the seventh): 1, 6, 4,5 (half a bar each), b7M, 5M7.
 */

import { audioOut, holdSoundForAd, isMuted, setMuted, unlock } from './sfx';

// ---------- Songs ----------

type Wave = 'p12' | 'p25' | 'p50' | 'tri' | 'saw';
type Scale = 'major' | 'minor' | 'dorian' | 'mixo' | 'lydian' | 'harmonic' | 'phrygian' | 'phrygdom';
type BassStyle = 'pump' | 'root8' | 'quarter' | 'walk' | 'gallop' | 'half' | 'boogie' | 'syncop' | 'alt';
type HarmStyle = 'none' | 'arp' | 'arp8' | 'stab' | 'skank' | 'pad';
type DrumStyle = 'rock' | 'four' | 'shuffle' | 'half' | 'soft' | 'gallop' | 'calypso' | 'tribal' | 'march' | 'country' | 'sleigh' | 'tick' | 'boss' | 'none';

interface Part {
  chords: string;
  melody: string;
}

export interface Song {
  /** Shown nowhere; handy when testing (music.now()). */
  title: string;
  bpm: number;
  /** Midi number of the melody's key note (60 = middle C, 72 = the C above). */
  key: number;
  scale: Scale;
  /** Delays the off-beat eighths for a swung, bouncy feel (0 = straight, 0.33 = full shuffle). */
  swing?: number;
  lead: Wave;
  /** The lead's sound on the second time through a part, for a little change. */
  alt?: Wave;
  /** A soft copy of the melody a dotted eighth later, like the old chips' echo trick. */
  echo?: boolean;
  /** Short, plucked melody notes instead of held ones. */
  staccato?: boolean;
  bass: BassStyle;
  harm: HarmStyle;
  harmWave?: Wave;
  drums: DrumStyle;
  parts: Record<string, Part>;
  /** The parts in play order; the song loops back to the start. */
  order: string[];
}

const SONGS: Record<string, Song> = {
  park: {
    title: 'Sunny Trail',
    bpm: 144,
    key: 72,
    scale: 'major',
    lead: 'p50',
    alt: 'p25',
    bass: 'pump',
    harm: 'stab',
    drums: 'rock',
    parts: {
      A: {
        chords: '1 4 5 1',
        melody: "1 3 5 3 6 5 3 1 | 4 6 1' 6 2' 1' 6 4 | 5 . 7 . 2' . 7 5 | 1' . . 5 3 . 1 .",
      },
      A2: {
        chords: '1 6 4,5 1',
        melody: "3' . 2' 1' 5 . 3 . | 6 . 1' . 3' . 1' 6 | 4 6 1' . 5 7 2' . | 1' . . . - 5 6 7",
      },
      B: {
        chords: '6 3 4 5',
        melody: "1' . 7 6 3' . . . | 7 . 6 5 3' . 2' . | 1' . 6 4 6 . 1' . | 2' . . 1' 7 . 5 .",
      },
      B2: {
        chords: '6 3 2 5',
        melody: "6 . 1' . 3' . 1' . | 5 . 7 . 3' . 2' . | 4 . 6 . 2' . 1' 6 | 5 . . . 7 . 2' .",
      },
    },
    order: ['A', 'A2', 'B', 'B2'],
  },

  beach: {
    title: 'Sandy Paws',
    bpm: 118,
    key: 65,
    scale: 'major',
    lead: 'p25',
    alt: 'p12',
    echo: true,
    bass: 'syncop',
    harm: 'skank',
    harmWave: 'p50',
    drums: 'calypso',
    parts: {
      A: {
        chords: '1 1 4 5',
        melody: "1 . 3 5 . 3 5 . | 6 5 . 3 . 1 . . | 4 . 6 1' . 6 1' . | 2' 1' . 7 . 5 . .",
      },
      A2: {
        chords: '1 6 2 5',
        melody: "3 . 5 1' . 7 6 . | 1' . 6 3 . . - - | 4 . 6 2' . 1' 6 . | 7 . 6 5 . 6 7 .",
      },
      B: {
        chords: '4 1 4 5',
        melody: "6 . 4 . 6 1' . 6 | 5 . 3 . 1 . . . | 6 . 1' . 2' 1' 6 4 | 5 . . . 2' . 7 .",
      },
      B2: {
        chords: '4 1 57 1',
        melody: "1' . 6 . 4 . 6 . | 5 3 1 3 5 . . . | 7 . 2' . 5' . 4' 2' | 1' . . . - - - -",
      },
    },
    order: ['A', 'A2', 'B', 'B2'],
  },

  town: {
    title: 'Main Street Strut',
    bpm: 126,
    key: 67,
    scale: 'mixo',
    swing: 0.3,
    lead: 'p50',
    alt: 'p25',
    bass: 'walk',
    harm: 'stab',
    harmWave: 'p25',
    drums: 'shuffle',
    parts: {
      A: {
        chords: '1 4 1 1',
        melody: '5, . 1 . b3 3 1 . | 4 . 6 . 4 3 b3 . | 1 . 3 5 7 . 5 . | 3 . 1 . 5, . - -',
      },
      B: {
        chords: '4 4 1 1',
        melody: "4 . 6 . 1' . 6 . | 1' 7 6 . 4 . - - | 5 . 3 . 1 . 3 5 | 6 5 3 . 1 . - -",
      },
      C: {
        chords: '5 4 1 5',
        melody: "2' . 7 . 5 . 2' . | 1' . 6 . 4 . 6 . | 5 . 3 . 1 3 5 . | 2 . 4 . 5 6 7 .",
      },
    },
    order: ['A', 'B', 'C'],
  },

  rain: {
    title: 'Puddle Hop',
    bpm: 112,
    key: 74,
    scale: 'dorian',
    lead: 'p25',
    alt: 'tri',
    echo: true,
    bass: 'half',
    harm: 'arp',
    harmWave: 'p12',
    drums: 'soft',
    parts: {
      A: {
        chords: '1 4 1 4',
        melody: "5 . . 4 3 . 1 . | 4 . 6 . 1' . 6 4 | 1 . . 3 5 . 1' . | 7 . 6 . 4 . . .",
      },
      B: {
        chords: '3 7 4 5',
        melody: "3 . 5 . 7 . 5 . | 4 . 2 . 7, . . . | 4 . 6 . 1' 2' 1' 6 | 5 . . . 2 . . .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  snow: {
    title: 'Snowflake Lane',
    bpm: 104,
    key: 76,
    scale: 'major',
    lead: 'p12',
    alt: 'p25',
    echo: true,
    bass: 'half',
    harm: 'arp',
    harmWave: 'p12',
    drums: 'sleigh',
    parts: {
      A: {
        chords: '1 6 4 5',
        melody: "5 . 3 . 1' . 7 6 | 6 . . . 3 . . . | 4 . 6 . 1' . 6 . | 5 . . . 7, . 2 .",
      },
      B: {
        chords: '4 1 4 5',
        melody: "6 . 1' . 3' . 2' 1' | 1' . 7 . 5 . . . | 6 . 4 . 1' . 6 . | 5 . 7 . 2' . . .",
      },
    },
    order: ['A', 'B', 'A', 'B'],
  },

  harvest: {
    title: 'Hay Day Hoedown',
    bpm: 152,
    key: 67,
    scale: 'major',
    lead: 'p25',
    alt: 'p50',
    bass: 'alt',
    harm: 'stab',
    harmWave: 'p25',
    drums: 'country',
    parts: {
      A: {
        chords: '1 1 5 1',
        melody: '5, 6, 1 . 1 2 3 . | 3 2 1 . 5, . 1 . | 2 . 2 3 4 . 3 2 | 1 . . . 1 3 5 .',
      },
      A2: {
        chords: '1 4 5 1',
        melody: '6 . 5 3 5 . 3 1 | 4 . 6 . 6 5 4 . | 2 . 5, . 7, . 2 . | 1 . . . - - 5, 6,',
      },
      B: {
        chords: '4 1 2 5',
        melody: "1' . 6 . 4 . 6 . | 5 . 3 . 1 . 3 . | 2 . 4 . 6 . 4 . | 5 . 4 . 2 . 7, .",
      },
      B2: {
        chords: '4 1 5 1',
        melody: "1' . 6 . 1' 2' 1' 6 | 5 . 3 . 5 . 3 1 | 2 . 2 3 4 . 2 . | 1 . . . 1 . - -",
      },
    },
    order: ['A', 'A2', 'B', 'B2'],
  },

  desert: {
    title: 'Sandstone Shuffle',
    bpm: 128,
    key: 74,
    scale: 'phrygdom',
    lead: 'p25',
    alt: 'p50',
    bass: 'syncop',
    harm: 'none',
    drums: 'tribal',
    parts: {
      A: {
        chords: '1 1 2 1',
        melody: '1 2 3 . 2 1 . . | 5 4 3 2 3 . . . | 2 . 4 . 6 5 4 2 | 1 . . . - - - -',
      },
      B: {
        chords: '7m 6M 2 1',
        melody: '7, . 2 . 4 . 2 7, | 6, . 1 . 4 . 1 6, | 2 . 4 . 6 . 5 4 | 3 . 2 . 1 . . .',
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  garden: {
    title: 'Petal Breeze',
    bpm: 120,
    key: 77,
    scale: 'major',
    lead: 'p12',
    alt: 'tri',
    echo: true,
    bass: 'quarter',
    harm: 'arp',
    harmWave: 'p25',
    drums: 'half',
    parts: {
      A: {
        chords: '1 6 4 1',
        melody: "3 . 5 . 6 5 3 . | 3 . 2 . 6, . . . | 4 . 6 . 1' . 6 5 | 1 . . . - - - -",
      },
      B: {
        chords: '4 5 3 6',
        melody: "6 . 1' . 2' . 1' 6 | 5 . 3 . 2 3 5 . | 3 . 5 . 7 . 5 3 | 6 . . . 5 . 3 .",
      },
    },
    order: ['A', 'B', 'A', 'B'],
  },

  jungle: {
    title: 'Vine Swing',
    bpm: 136,
    key: 69,
    scale: 'dorian',
    lead: 'p50',
    alt: 'p25',
    bass: 'syncop',
    harm: 'stab',
    harmWave: 'p25',
    drums: 'tribal',
    parts: {
      A: {
        chords: '1 4 1 4',
        melody: "1 . 3 . 5 . 3 1 | 4 . 6 . 1' . 6 4 | 5 . 4 3 1 . 3 . | 4 . . . 6 . 5 .",
      },
      B: {
        chords: '3 7 4 1',
        melody: '3 . 5 . 7 . 5 3 | 2 . 4 . 7, . 2 . | 1 . 4 . 6 . 1\' . | 1\' . . . - - 5 7',
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  pier: {
    title: 'Boardwalk Parade',
    bpm: 132,
    key: 70,
    scale: 'major',
    lead: 'p50',
    alt: 'p25',
    bass: 'alt',
    harm: 'stab',
    harmWave: 'p25',
    drums: 'march',
    parts: {
      A: {
        chords: '1 5 5 1',
        melody: '1 . 1 2 3 . 1 . | 5 . 4 3 2 . . . | 7, . 2 . 5 . 4 2 | 3 . 1 . 1 . . .',
      },
      B: {
        chords: '4 1 2,5 1',
        melody: "6 . 6 5 4 . 6 . | 5 . 5 4 3 . 5 . | 4 . 2 . 5 . 2' . | 1' . . . 5 . 3 .",
      },
    },
    order: ['A', 'A', 'B', 'A'],
  },

  meadow: {
    title: 'Wide Open',
    bpm: 140,
    key: 74,
    scale: 'major',
    lead: 'p25',
    alt: 'p50',
    bass: 'root8',
    harm: 'arp',
    harmWave: 'p12',
    drums: 'four',
    parts: {
      A: {
        chords: '1 5 6 4',
        melody: '3 . . 2 1 . 5, . | 2 . . 1 7, . 5, . | 1 . 3 . 6 . 5 3 | 4 . . 3 2 . . .',
      },
      B: {
        chords: '4 1 5 6',
        melody: "6 . 4 . 1' . 6 . | 5 . 3 . 1 . 3 5 | 2' . 7 . 5 . 7 . | 1' . . 7 6 . . .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  storm: {
    title: 'Thunder Run',
    bpm: 160,
    key: 76,
    scale: 'minor',
    lead: 'p50',
    alt: 'p25',
    bass: 'gallop',
    harm: 'arp',
    harmWave: 'p25',
    drums: 'rock',
    parts: {
      A: {
        chords: '1 6 7 1',
        melody: '1 . 5, . 1 2 3 . | 3 . 1 . 6, . 1 . | 2 . 7, . 5, . 7, . | 1 . . . 5, 7, 1 2',
      },
      B: {
        chords: '4 1 6 5M',
        melody: "4 . 6 . 1' . 6 4 | 3 . 1 . 5 . 3 1 | 3 . 6 . 1' . 6 3 | 2 . #7, . 5, . . .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  mountain: {
    title: 'Switchback Summit',
    bpm: 150,
    key: 69,
    scale: 'major',
    lead: 'p25',
    alt: 'p50',
    echo: true,
    bass: 'pump',
    harm: 'stab',
    harmWave: 'p25',
    drums: 'rock',
    parts: {
      A: {
        chords: '1 b7M 4 1',
        melody: '1 . 5, . 1 . 3 . | 2 . b7, . 2 . 4 . | 4 . 1 . 6, . 1 3 | 5, . . . . . - -',
      },
      B: {
        chords: '4 5 6 5',
        melody: "6 . 4 . 1' . 6 . | 7 . 5 . 2 . 5 7 | 1' . . 6 3' . . . | 2' . 7 . 5 . . .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  night: {
    title: 'Owl Hoot Hollow',
    bpm: 120,
    key: 69,
    scale: 'harmonic',
    lead: 'p12',
    alt: 'p25',
    echo: true,
    staccato: true,
    bass: 'quarter',
    harm: 'arp8',
    harmWave: 'tri',
    drums: 'tick',
    parts: {
      A: {
        chords: '1 1 6 5',
        melody: "1 . 3 . 5 . #4 5 | 6 . 5 . 3 . . . | 1' . 6 . 3 . 6 . | 7, . 2 . 5, . 7, .",
      },
      B: {
        chords: '4 1 2 5',
        melody: "4 . 6 . 1' . 6 4 | 3 . 1 . 5, . 1 . | 2 . 4 . 6 . 4 2 | 7, . . . 2 . . .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  space: {
    title: 'Low Gravity',
    bpm: 116,
    key: 72,
    scale: 'lydian',
    lead: 'p12',
    alt: 'p25',
    echo: true,
    bass: 'half',
    harm: 'arp',
    harmWave: 'p25',
    drums: 'soft',
    parts: {
      A: {
        chords: '1 2 1 2',
        melody: "5 . . 3 1 . 3 . | 6 . . 4 2 . . . | 5 . 7 . 1' . 2' . | 6 . . . . . - -",
      },
      B: {
        chords: '6 7 1 2',
        melody: "3' . 1' . 6 . 1' . | 2' . . 7 4 . 6 . | 5 . 3 . 1 . 3 5 | 6 . . . . . - -",
      },
      C: {
        chords: '6 2 7 5',
        melody: "1' . . 7 6 . 3 . | 4 . 6 . 2' . . . | 2' . 7 . 4 . 7 . | 5 . 7 . 2' . 5' .",
      },
    },
    order: ['A', 'B', 'A', 'C'],
  },

  hills: {
    title: 'Up and Over',
    bpm: 138,
    key: 75,
    scale: 'major',
    lead: 'p25',
    alt: 'p50',
    bass: 'boogie',
    harm: 'arp8',
    harmWave: 'p12',
    drums: 'gallop',
    parts: {
      A: {
        chords: '1 4 1 5',
        melody: "1 2 3 5 3 2 1 . | 4 5 6 1' 6 5 4 . | 3 4 5 1' 5 4 3 . | 2 . 5, . 7, . 2 .",
      },
      B: {
        chords: '4 1 2 5',
        melody: "6 . 1' . 6 5 4 . | 5 . 3 . 1 . 3 . | 4 . 6 . 2' . 1' 6 | 5 . . . 7, . 2 .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  orchard: {
    title: 'Apple Picking',
    bpm: 132,
    key: 64,
    scale: 'minor',
    swing: 0.18,
    lead: 'p50',
    alt: 'p25',
    bass: 'alt',
    harm: 'stab',
    harmWave: 'p25',
    drums: 'country',
    parts: {
      A: {
        chords: '1 7 6 7',
        melody: "1 . 3 . 5 . 3 1 | 7, . 2 . 4 . 2 7, | 6, . 1 . 3 . 5 3 | 2 . . 1 7, . . .",
      },
      A2: {
        chords: '1 3 4 5M',
        melody: "5 . 3 . 1' . 7 5 | 3 . 5 . 7 . 5 3 | 4 . 6 . 1' . 6 4 | 5 . #7 . 2' . . .",
      },
      B: {
        chords: '6 3 7 1',
        melody: "3' . 1' . 6 . 1' . | 7 . 5 . 3 . 5 . | 4 . 2 . 7, . 2 4 | 5 . . . 1' . . .",
      },
    },
    order: ['A', 'A2', 'B', 'A2'],
  },

  rings: {
    title: 'Ring Around',
    bpm: 128,
    key: 68,
    scale: 'major',
    lead: 'p12',
    alt: 'p25',
    echo: true,
    bass: 'syncop',
    harm: 'arp',
    harmWave: 'p25',
    drums: 'four',
    parts: {
      A: {
        chords: '1 3 4 5',
        melody: "5 . 1' . 3' . 2' 1' | 7 . 5 . 3 . 5 . | 6 . 4 . 1' . 6 4 | 5 . . . 7 . 2' .",
      },
      B: {
        chords: '6 4 1 5',
        melody: "1' . 6 . 3 . 6 1' | 4' . . 3' 1' . 6 . | 5 . 3 . 1 . 3 5 | 7 . 2' . 5' . . .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  burrow: {
    title: 'Dig Dig Dig',
    bpm: 130,
    key: 64,
    scale: 'dorian',
    lead: 'p25',
    alt: 'p50',
    staccato: true,
    bass: 'walk',
    harm: 'none',
    drums: 'tribal',
    parts: {
      A: {
        chords: '1 1 4 4',
        melody: "1 1 3 . 1 1 5 . | 4 3 1 . 5, . . . | 4 4 6 . 4 4 1' . | 6 5 4 . 3 . 2 .",
      },
      B: {
        chords: '3 7 1 5',
        melody: '3 . 5 . 7 . 5 3 | 2 . 4 . 7, . 4 . | 1 . 3 . 5 . 3 1 | 5 . . . 2 . . .',
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  boss: {
    title: 'Catch That Thief!',
    bpm: 168,
    key: 69,
    scale: 'minor',
    lead: 'p25',
    alt: 'p50',
    bass: 'gallop',
    harm: 'arp',
    harmWave: 'p12',
    drums: 'boss',
    parts: {
      A: {
        chords: '1 1 6 7',
        melody: '1 . 1 . 3 1 5 . | 6 . 5 . 3 . 1 . | 3 . 1 . 3 5 1\' . | 7 . 5 . 2 . 7, .',
      },
      B: {
        chords: '4 5M 1 5M',
        melody: "4 . 6 . 1' . 6 4 | 5 . #7 . 2' . #7 5 | 1' . 5 . 3 . 1 . | #7, . 2 . 5 . . .",
      },
    },
    order: ['A', 'A', 'B', 'B'],
  },

  // The Boss Tower (11 Dec): a climbing tune, brave and bouncy, a little faster on each floor (playTower)
  tower: {
    title: 'Up the Boss Tower',
    bpm: 150,
    key: 65,
    scale: 'dorian',
    lead: 'p25',
    alt: 'p50',
    bass: 'root8',
    harm: 'arp',
    harmWave: 'p12',
    drums: 'four',
    parts: {
      A: {
        chords: '1 7 6 7',
        melody: "1 . 2 . 3 . 5 . | 4 . 3 . 2 . 7, . | 6, . 1 . 3 . 6 . | 5 . 4 . 2 . . .",
      },
      B: {
        chords: '4 5 1 5',
        melody: "4 . 6 . 1' . 6 . | 5 . 7 . 2' . 7 . | 1' . 7 . 6 . 5 . | 2' . . . 7 . 5 .",
      },
      C: {
        chords: '1 3 4 5',
        melody: "5 . 5 . 1' . 5 . | 3 . 5 . 7 . 5 . | 4 . 6 . 1' . 2' . | 3' . . . - - - -",
      },
    },
    order: ['A', 'A', 'B', 'C'],
  },

  bonus: {
    title: 'Backyard Fetch',
    bpm: 150,
    key: 67,
    scale: 'major',
    swing: 0.15,
    lead: 'p25',
    alt: 'p50',
    bass: 'walk',
    harm: 'stab',
    harmWave: 'p25',
    drums: 'shuffle',
    parts: {
      A: {
        chords: '1 6 2 5',
        melody: "5 . 3 . 1 3 5 . | 6, . 1 . 3 . 1 6, | 2 . 4 . 6 . 4 2 | 5 . 7 . 2' . 7 5",
      },
      B: {
        chords: '4 1 4 5',
        melody: "6 . 1' . 6 4 . . | 5 . 3 . 1 . . . | 4 6 1' 6 4 6 1' . | 2' . 1' 7 6 . 5 .",
      },
      B2: {
        chords: '4 1 5 1',
        melody: "6 . 1' . 6 4 . . | 5 . 3 . 1 . 3 5 | 2' . 7 . 5 . 7 . | 1' . . . - - - -",
      },
    },
    order: ['A', 'A', 'B', 'B2'],
  },
};

/** A song as a level plays it: the same tune can be moved to another key, tempo, scale or sound. */
interface Play {
  song: keyof typeof SONGS;
  transpose?: number;
  bpm?: number;
  scale?: Scale;
  lead?: Wave;
  bass?: BassStyle;
  harm?: HarmStyle;
  drums?: DrumStyle;
}

/** Each level's music, by its art number (LevelDef.art), which never changes when levels are reordered. */
const LEVEL_MUSIC: Record<number, Play> = {
  1: { song: 'park' }, // Park Trail
  2: { song: 'hills' }, // Hilltop Trail
  3: { song: 'beach' }, // Sunset Beach
  4: { song: 'town' }, // Main Street
  5: { song: 'rain' }, // Rainy Riverside
  6: { song: 'snow' }, // Snowy Night
  7: { song: 'orchard' }, // Autumn Orchard
  8: { song: 'desert' }, // Desert Canyon
  9: { song: 'harvest', transpose: 5, bpm: 160, lead: 'p12', drums: 'gallop' }, // Sunny Farm
  10: { song: 'garden' }, // Blossom Garden
  11: { song: 'jungle' }, // Jungle Falls
  12: { song: 'pier' }, // Fireworks Pier
  13: { song: 'meadow' }, // Open Meadow
  14: { song: 'meadow', transpose: -2, bpm: 132, lead: 'p50', bass: 'pump', drums: 'country' }, // Sunflower Road
  15: { song: 'beach', transpose: -3, bpm: 108, lead: 'tri', drums: 'soft', harm: 'arp' }, // Lake Crossing
  16: { song: 'storm' }, // Thunderstorm Trail
  17: { song: 'mountain' }, // Mountain Switchbacks
  18: { song: 'night' }, // Night Woods
  19: { song: 'space' }, // Moon Run
  20: { song: 'burrow' }, // Burrow Run
  21: { song: 'desert', transpose: 2, bpm: 168, lead: 'p50', drums: 'rock', bass: 'gallop', harm: 'arp' }, // Canyon Highway
  22: { song: 'space', scale: 'minor', bpm: 132, lead: 'p25', bass: 'root8', drums: 'rock' }, // Mars Dash
  23: { song: 'rings' }, // Ring Planet
  // the worlds' new levels (3 December)
  24: { song: 'park', transpose: 2, bpm: 140, lead: 'p25', drums: 'march' }, // Dog Show Agility
  26: { song: 'snow', transpose: 3, bpm: 122, lead: 'tri', drums: 'sleigh', harm: 'arp' }, // Frozen Pond
  28: { song: 'town', transpose: -2, bpm: 150, lead: 'p50', drums: 'rock', bass: 'walk' }, // City Rooftops
  29: { song: 'pier', transpose: 5, bpm: 156, lead: 'p12', drums: 'calypso', harm: 'skank' }, // Carnival Midway
  31: { song: 'jungle', transpose: 2, bpm: 146, lead: 'tri', drums: 'tribal', harm: 'arp' }, // Rainforest Zip-line
  32: { song: 'night', scale: 'harmonic', bpm: 128, lead: 'p25', drums: 'shuffle' }, // Pumpkin Patch Night
  35: { song: 'town', scale: 'mixo', transpose: 4, bpm: 144, lead: 'p12', drums: 'four', bass: 'boogie' }, // Print Shop
  25: { song: 'snow', transpose: 5, bpm: 164, lead: 'p25', drums: 'rock', harm: 'arp' }, // Ski Slope
  27: { song: 'beach', scale: 'dorian', transpose: -5, bpm: 104, lead: 'tri', drums: 'soft', harm: 'arp' }, // Coral Reef
  30: { song: 'burrow', transpose: 3, bpm: 150, lead: 'p50', drums: 'gallop', bass: 'gallop' }, // Mine Cart Caverns
  33: { song: 'rings', scale: 'minor', transpose: -2, bpm: 140, lead: 'p25', drums: 'rock' }, // Asteroid Belt
  34: { song: 'space', transpose: 4, bpm: 150, lead: 'p12', harm: 'arp' }, // Comet Run
};

/** Each boss chase gets its own take on the chase tune (by BossDef.id). */
const BOSS_MUSIC: Record<string, Play> = {
  bandit: { song: 'boss' },
  honk: { song: 'boss', transpose: 3, bpm: 172, lead: 'p50', drums: 'rock' },
  billy: { song: 'boss', transpose: 5, bpm: 176, bass: 'pump', drums: 'gallop' },
  vroom: { song: 'boss', scale: 'dorian', bpm: 180, lead: 'saw', drums: 'four', bass: 'root8' },
  otter: { song: 'boss', transpose: -2, bpm: 164, lead: 'tri', drums: 'shuffle', harm: 'arp' },
  owl: { song: 'boss', scale: 'harmonic', transpose: -3, bpm: 158, lead: 'p25', drums: 'half', bass: 'walk' },
  saucer: { song: 'boss', scale: 'lydian', transpose: 2, bpm: 184, lead: 'saw', drums: 'four', bass: 'gallop', harm: 'arp' },
};

// ---------- Turning a song into notes ----------

const SCALES: Record<Scale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  phrygdom: [0, 1, 4, 5, 7, 8, 10],
};

type Voice = 'lead' | 'echo' | 'harm' | 'bass' | 'drum';
type Drum = 'k' | 's' | 'h' | 'o' | 't';

interface Note {
  voice: Voice;
  /** Midi note (not for drums). */
  midi: number;
  /** Length in sixteenth notes. */
  len: number;
  drum?: Drum;
  wave?: Wave;
}

/** A song ready to play: what starts on each sixteenth note. */
export interface Track {
  title: string;
  bpm: number;
  swing: number;
  steps: Note[][];
}

const BASS: Record<BassStyle, string> = {
  // per sixteenth: r root, R root an octave up, f fifth, t third, 6 sixth, 7 flat seventh, '.' nothing
  pump: 'r.R.r.R.r.R.r.R.',
  root8: 'r.r.r.r.r.r.r.r.',
  quarter: 'r...f...r...f...',
  walk: 'r...t...f...6...',
  gallop: 'r.rrr.rrr.rrr.rr',
  half: 'r.......f.......',
  boogie: 'r.t.f.6.7.6.f.t.',
  syncop: 'r..r..f.r..R..f.',
  alt: 'r...f...r...f...',
};
const BASS_LEN: Record<BassStyle, number> = { pump: 1.6, root8: 1.6, quarter: 2.5, walk: 3.4, gallop: 0.9, half: 7.5, boogie: 1.8, syncop: 2.4, alt: 2 };

const DRUMS: Record<DrumStyle, string> = {
  rock: 'k.h.s.h.k.khs.h.',
  four: 'k.hok.hok.hok.ho',
  shuffle: 'k.h.s.h.k.h.s.hh',
  half: 'k...h...s...h...',
  soft: 'k.......h...h...',
  gallop: 'k.hhs.hhk.hhs.hh',
  calypso: 'k..hs..hk..hs.hh',
  tribal: 'k..tk.s.k..tk.st',
  march: 'k.h.s.h.k.h.s.ss',
  country: 'k.h.s.h.k.h.s.h.',
  sleigh: 'k.hhh.hhh.hhh.hh',
  tick: 'k...h.h.h...h.h.',
  boss: 'k.hsk.hsk.hsk.hs',
  none: '................',
};
const FILL = 'k.s.s.s.s.sssttt';

function degreeToMidi(key: number, scale: number[], deg: number, acc: number, oct: number): number {
  const d = deg - 1;
  return key + scale[((d % 7) + 7) % 7] + 12 * (oct + Math.floor(d / 7)) + acc;
}

function parseNote(tok: string, key: number, scale: number[]): number | undefined {
  const m = /^([#b]?)([1-7])(['",]*)$/.exec(tok);
  if (!m) throw new Error(`music: can't read note "${tok}"`);
  const acc = m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0;
  let oct = 0;
  for (const c of m[3]) oct += c === ',' ? -1 : c === '"' ? 2 : 1;
  return degreeToMidi(key, scale, Number(m[2]), acc, oct);
}

interface Chord {
  root: number;
  third: number;
  fifth: number;
  sixth: number;
  /** The flat seventh, for the boogie bass. */
  seventh: number;
  tones: number[];
}

/** A chord token (see the top of this file), with its root in the bass octave. */
function parseChord(tok: string, bassKey: number, scale: number[]): Chord {
  const m = /^([#b]?)([1-7])([Mm]?)(7?)$/.exec(tok);
  if (!m) throw new Error(`music: can't read chord "${tok}"`);
  const acc = m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0;
  const deg = Number(m[2]);
  const root = degreeToMidi(bassKey, scale, deg, acc, 0);
  const at = (step: number) => degreeToMidi(bassKey, scale, deg + step, 0, 0) - degreeToMidi(bassKey, scale, deg, 0, 0);
  let third = at(2);
  if (m[3] === 'M') third = 4;
  if (m[3] === 'm') third = 3;
  let fifth = at(4);
  if (m[3] && fifth !== 7) fifth = 7;
  const sixth = at(5) === 8 || at(5) === 9 ? at(5) : 9;
  const tones = [root, root + third, root + fifth];
  if (m[4]) tones.push(root + (m[3] === 'M' ? 10 : at(6)));
  return { root, third: root + third, fifth: root + fifth, sixth: root + sixth, seventh: root + 10, tones };
}

/** Builds a playable track from a song and a level's take on it. */
export function compile(play: Play): Track {
  const song = SONGS[play.song];
  const scale = SCALES[play.scale ?? song.scale];
  const key = song.key + (play.transpose ?? 0);
  const bassKey = key - 24;
  const bassStyle = play.bass ?? song.bass;
  const harmStyle = play.harm ?? song.harm;
  const drumStyle = play.drums ?? song.drums;
  const leadWave = play.lead ?? song.lead;
  const altWave = play.lead ? play.lead === 'p50' ? 'p25' : 'p50' : (song.alt ?? song.lead);
  const harmWave = song.harmWave ?? 'p25';
  const steps: Note[][] = [];
  const seen = new Set<string>();

  song.order.forEach((name, partNo) => {
    const part = song.parts[name];
    if (!part) throw new Error(`music: ${song.title} has no part ${name}`);
    const again = seen.has(name);
    seen.add(name);
    const bars = part.chords.trim().split(/\s+/);
    const tokens = part.melody.replace(/\|/g, ' ').trim().split(/\s+/);
    if (tokens.length !== bars.length * 8) throw new Error(`music: ${song.title} part ${name} has ${tokens.length} melody notes for ${bars.length} bars`);
    const start = steps.length;
    for (let i = 0; i < bars.length * 16; i++) steps.push([]);

    // melody: each token is an eighth note (two steps)
    let last: Note | undefined;
    tokens.forEach((tok, i) => {
      const subs = tok.includes('+') ? tok.split('+') : [tok];
      const each = 2 / subs.length;
      subs.forEach((s, j) => {
        const at = start + i * 2 + j * each;
        if (s === '.') {
          if (last) last.len += each;
          return;
        }
        if (s === '-') {
          last = undefined;
          return;
        }
        const midi = parseNote(s, key, scale)!;
        last = { voice: 'lead', midi, len: each, wave: again ? altWave : leadWave };
        steps[Math.floor(at)].push(last);
      });
    });

    // chords: bass, harmony and drums, one bar at a time
    bars.forEach((bar, b) => {
      const halves = bar.split(',').map((c) => parseChord(c, bassKey, scale));
      const chordAt = (s: number) => halves[halves.length === 2 && s >= 8 ? 1 : 0];
      const at0 = start + b * 16;
      const bp = BASS[bassStyle];
      for (let s = 0; s < 16; s++) {
        const c = chordAt(s);
        const ch = bp[s];
        if (ch === '.') continue;
        const midi = ch === 'r' ? c.root : ch === 'R' ? c.root + 12 : ch === 'f' ? c.fifth : ch === 't' ? c.third : ch === '6' ? c.sixth : c.seventh;
        steps[at0 + s].push({ voice: 'bass', midi, len: BASS_LEN[bassStyle] });
      }
      for (let s = 0; s < 16; s++) {
        const c = chordAt(s);
        const up = c.tones.map((t) => t + 12);
        const tones = [...up, up[0] + 12];
        if (harmStyle === 'arp') steps[at0 + s].push({ voice: 'harm', midi: tones[s % tones.length], len: 0.9, wave: harmWave });
        else if (harmStyle === 'arp8' && s % 2 === 0) {
          const seq = [tones[0], tones[1], tones[2], tones[3], tones[2], tones[1], tones[0], tones[1]];
          steps[at0 + s].push({ voice: 'harm', midi: seq[(s / 2) % seq.length], len: 1.8, wave: harmWave });
        } else if (harmStyle === 'stab' && s % 4 === 2) up.forEach((t) => steps[at0 + s].push({ voice: 'harm', midi: t, len: 1, wave: harmWave }));
        else if (harmStyle === 'skank' && s % 8 === 4) up.forEach((t) => steps[at0 + s].push({ voice: 'harm', midi: t, len: 1.5, wave: harmWave }));
        else if (harmStyle === 'pad' && s % 8 === 0) up.forEach((t) => steps[at0 + s].push({ voice: 'harm', midi: t, len: 7.5, wave: harmWave }));
      }
      // drums, with a fill at the end of every other part
      const lastBar = b === bars.length - 1 && partNo % 2 === 1;
      const dp = lastBar && drumStyle !== 'none' && drumStyle !== 'soft' ? DRUMS[drumStyle].slice(0, 8) + FILL.slice(8) : DRUMS[drumStyle];
      for (let s = 0; s < 16; s++) {
        const d = dp[s];
        if (d !== '.') steps[at0 + s].push({ voice: 'drum', midi: 0, len: 1, drum: d as Drum });
      }
    });
  });

  // the chip echo: a soft copy of each melody note a dotted eighth later
  if (song.echo) {
    const n = steps.length;
    for (let s = n - 1; s >= 0; s--) {
      steps[s].filter((x) => x.voice === 'lead').forEach((x) => steps[(s + 3) % n].push({ voice: 'echo', midi: x.midi, len: Math.min(x.len, 3), wave: x.wave }));
    }
  }
  // short plucked melody
  if (song.staccato) steps.forEach((st) => st.forEach((x) => x.voice === 'lead' && (x.len = Math.min(x.len, 1.2))));
  return { title: song.title, bpm: play.bpm ?? song.bpm, swing: song.swing ?? 0, steps };
}

// ---------- Making the sounds ----------

const VOL: Record<Voice, number> = { lead: 0.16, echo: 0.05, harm: 0.045, bass: 0.26, drum: 1 };

const waves = new WeakMap<BaseAudioContext, Map<Wave, PeriodicWave>>();
/** The thin and buzzy pulse waves of old consoles (12.5%, 25% and 50% duty). */
function waveFor(ac: BaseAudioContext, w: Wave): PeriodicWave | OscillatorType {
  if (w === 'tri') return 'triangle';
  if (w === 'saw') return 'sawtooth';
  let m = waves.get(ac);
  if (!m) waves.set(ac, (m = new Map()));
  let pw = m.get(w);
  if (!pw) {
    const duty = w === 'p12' ? 0.125 : w === 'p25' ? 0.25 : 0.5;
    const n = 40;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(Math.PI * k * duty);
    pw = ac.createPeriodicWave(real, imag);
    m.set(w, pw);
  }
  return pw;
}

function setWave(o: OscillatorNode, w: PeriodicWave | OscillatorType): void {
  if (w instanceof PeriodicWave) o.setPeriodicWave(w);
  else o.type = w;
}

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const noiseBufs = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuf(ac: BaseAudioContext): AudioBuffer {
  let b = noiseBufs.get(ac);
  if (!b) {
    b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = b.getChannelData(0);
    // stepped noise, a little like the old chips' noise channel
    let v = 0;
    for (let i = 0; i < d.length; i++) {
      if (i % 3 === 0) v = Math.random() * 2 - 1;
      d[i] = v;
    }
    noiseBufs.set(ac, b);
  }
  return b;
}

function playTone(ac: BaseAudioContext, out: AudioNode, n: Note, t: number, dur: number): void {
  const o = ac.createOscillator();
  setWave(o, waveFor(ac, n.wave ?? (n.voice === 'bass' ? 'tri' : 'p25')));
  const f = freq(n.midi);
  o.frequency.setValueAtTime(f, t);
  const g = ac.createGain();
  const v = VOL[n.voice];
  const end = t + dur;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.006);
  if (n.voice === 'lead' || n.voice === 'echo') g.gain.setTargetAtTime(v * 0.7, t + 0.04, 0.12);
  else if (n.voice === 'harm') g.gain.setTargetAtTime(v * 0.5, t + 0.02, 0.06);
  g.gain.setTargetAtTime(0, Math.max(t + 0.01, end - 0.02), 0.015);
  o.connect(g).connect(out);
  // a gentle wobble on long melody notes
  if (n.voice === 'lead' && dur > 0.35) {
    const lfo = ac.createOscillator();
    lfo.frequency.value = 5.5;
    const depth = ac.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.008, t + Math.min(0.4, dur * 0.6));
    lfo.connect(depth).connect(o.frequency);
    lfo.start(t);
    lfo.stop(end + 0.1);
  }
  o.start(t);
  o.stop(end + 0.1);
  // bass: a quiet pulse an octave up, so small phone speakers can hear the low notes
  if (n.voice === 'bass') {
    const o2 = ac.createOscillator();
    setWave(o2, waveFor(ac, 'p25'));
    o2.frequency.setValueAtTime(f * 2, t);
    const g2 = ac.createGain();
    g2.gain.setValueAtTime(0, t);
    g2.gain.linearRampToValueAtTime(0.035, t + 0.006);
    g2.gain.setTargetAtTime(0, Math.max(t + 0.01, end - 0.02), 0.015);
    o2.connect(g2).connect(out);
    o2.start(t);
    o2.stop(end + 0.1);
  }
}

function playDrum(ac: BaseAudioContext, out: AudioNode, d: Drum, t: number): void {
  if (d === 'k' || d === 't') {
    const o = ac.createOscillator();
    o.type = 'triangle';
    const [f0, f1, dur, v] = d === 'k' ? [180, 42, 0.14, 0.6] : [260, 120, 0.16, 0.32];
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
    if (d === 't') return;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf(ac);
  const f = ac.createBiquadFilter();
  const [type, hz, dur, v]: [BiquadFilterType, number, number, number] =
    d === 'k' ? ['lowpass', 900, 0.03, 0.12] : d === 's' ? ['bandpass', 2200, 0.13, 0.2] : d === 'h' ? ['highpass', 7000, 0.035, 0.07] : ['highpass', 6000, 0.16, 0.06];
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = 0.7;
  const g = ac.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** Plays everything that starts on one sixteenth note. */
export function playStep(ac: BaseAudioContext, out: AudioNode, track: Track, step: number, t: number): void {
  const sixteenth = 60 / track.bpm / 4;
  for (const n of track.steps[step % track.steps.length]) {
    if (n.voice === 'drum') playDrum(ac, out, n.drum!, t);
    else playTone(ac, out, n, t, n.len * sixteenth * 0.95);
  }
}

/** When a step starts, from the song's start (swing pushes the off-beat eighths later). */
function stepTime(track: Track, step: number): number {
  const sixteenth = 60 / track.bpm / 4;
  const pos = step % 4;
  const push = pos === 2 ? track.swing : pos === 3 ? track.swing * 0.5 : 0;
  return (step + push) * sixteenth;
}

// ---------- The music player ----------

const MUSIC_KEY = 'fetch-dash-music';
const MUSIC_VOL = 0.55;
const LOOKAHEAD = 0.15;

let musicOn = loadOn();
let want: Play | undefined;
let track: Track | undefined;
let bus: GainNode | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
/** The song's start, on the audio clock (moves when the music pauses). */
let origin = 0;
let step = 0;
let pausedAt: number | undefined;
let gamePaused = false;
let hiddenPaused = false;
let adPaused = false;

function loadOn(): boolean {
  try {
    return localStorage.getItem(MUSIC_KEY) !== '0';
  } catch {
    return true;
  }
}

export function isMusicOn(): boolean {
  return musicOn;
}

/** The music on/off switch (sound effects keep their own speaker button). */
export function setMusicOn(on: boolean): void {
  musicOn = on;
  try {
    localStorage.setItem(MUSIC_KEY, on ? '1' : '0');
  } catch {
    // not remembered; fine
  }
  if (!on) halt(0.15);
  else if (want) start(want);
}

/**
 * The speaker button cycles: sound and music, then sound only (music off),
 * then silent. Returns the button's new icon and a line to show the player.
 */
export function nextSoundMode(): { icon: string; say: string } {
  if (isMuted()) {
    setMuted(false);
    setMusicOn(true);
  } else if (musicOn) setMusicOn(false);
  else setMuted(true);
  return { icon: soundIcon(), say: isMuted() ? 'Sound off' : musicOn ? 'Music and sound on' : 'Music off' };
}

/** The speaker button's icon: on, music off, or silent. */
export function soundIcon(): string {
  return isMuted() ? '\u{1F507}' : musicOn ? '\u{1F50A}' : '\u{1F509}';
}

/** Starts a level's music (by LevelDef.art) from the top. */
export function playLevel(art: number): void {
  play(LEVEL_MUSIC[art] ?? LEVEL_MUSIC[1]);
}

/** Starts a boss chase's music (by BossDef.id). */
export function playBoss(id: string): void {
  play(BOSS_MUSIC[id] ?? BOSS_MUSIC.bandit);
}

/** Starts the Boss Tower's music: a bit faster on each floor (floor 7 = the summit). */
export function playTower(floor: number): void {
  play({ song: 'tower', bpm: 150 + Math.min(7, Math.max(0, floor)) * 4, transpose: floor >= 7 ? 2 : 0 });
}

/** Starts the backyard bonus round's music. */
export function playBonus(): void {
  play({ song: 'bonus' });
}

function play(p: Play): void {
  want = p;
  gamePaused = false;
  if (musicOn) start(p);
  // a song asked for while an ad is still up waits for it to close
  if (adPaused) hold();
}

/** Fades the music out (the run is over, or the player left the level). */
export function stopMusic(fade = 0.4): void {
  want = undefined;
  gamePaused = false;
  halt(fade);
}

/** Holds the music while the game is paused. */
export function pauseMusic(): void {
  gamePaused = true;
  hold();
}

export function resumeMusic(): void {
  gamePaused = false;
  if (!hiddenPaused && !adPaused) carryOn();
}

/**
 * A full-screen ad is up (true) or has closed (false): music and sound
 * effects stop under the ad and come back after it, as the speaker button
 * left them (music off stays off, silent stays silent).
 */
export function adSilence(on: boolean): void {
  if (adPaused === on) return;
  adPaused = on;
  if (on) {
    hold();
    holdSoundForAd(true);
  } else {
    holdSoundForAd(false);
    if (!gamePaused && !hiddenPaused) carryOn();
  }
}

function start(p: Play): void {
  halt(0.05);
  unlock();
  const a = audioOut();
  if (!a) return;
  track = compile(p);
  bus = a.ac.createGain();
  bus.gain.value = MUSIC_VOL;
  bus.connect(a.out);
  step = 0;
  origin = a.ac.currentTime + 0.08;
  pausedAt = undefined;
  timer = setInterval(tick, 25);
  tick();
}

function tick(): void {
  const a = audioOut();
  if (!a || !track || !bus || pausedAt !== undefined) return;
  const now = a.ac.currentTime;
  // the sound was held up (still locked, or the tab slept): pick up from here rather than rush to catch up
  if (a.ac.state !== 'running' || origin + stepTime(track, step) < now - 0.1) {
    origin = now + 0.05 - stepTime(track, step);
    if (a.ac.state !== 'running') return;
  }
  while (origin + stepTime(track, step) < now + LOOKAHEAD) {
    playStep(a.ac, bus, track, step, origin + stepTime(track, step));
    step++;
  }
}

function hold(): void {
  const a = audioOut();
  if (!a || !bus || pausedAt !== undefined || !track) return;
  pausedAt = a.ac.currentTime;
  bus.gain.setTargetAtTime(0, pausedAt, 0.03);
}

function carryOn(): void {
  const a = audioOut();
  if (!a || !bus || pausedAt === undefined || !track) return;
  // the notes already queued were faded out; start again at the next step
  const now = a.ac.currentTime;
  origin = now + 0.06 - stepTime(track, step);
  pausedAt = undefined;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setValueAtTime(0, now);
  bus.gain.linearRampToValueAtTime(MUSIC_VOL, now + 0.08);
}

function halt(fade: number): void {
  if (timer) clearInterval(timer);
  timer = undefined;
  track = undefined;
  pausedAt = undefined;
  const a = audioOut();
  const old = bus;
  bus = undefined;
  if (!old || !a) return;
  const now = a.ac.currentTime;
  old.gain.cancelScheduledValues(now);
  old.gain.setValueAtTime(old.gain.value, now);
  old.gain.linearRampToValueAtTime(0, now + fade);
  setTimeout(() => old.disconnect(), (fade + LOOKAHEAD + 0.3) * 1000);
}

// The phone locks or the tab is hidden: hold the music. It comes back with the
// page unless the game paused itself too (then it comes back when play does).
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenPaused = true;
      hold();
    } else {
      hiddenPaused = false;
      if (!gamePaused && !adPaused) carryOn();
    }
  });
}

/** For testing: what's playing. */
export function now(): string | undefined {
  return track?.title;
}

/** For tests and previews: every level's and boss's take, by name. */
export function allPlays(): Record<string, Play> {
  const out: Record<string, Play> = {};
  Object.entries(LEVEL_MUSIC).forEach(([k, v]) => (out[`level ${k}`] = v));
  Object.entries(BOSS_MUSIC).forEach(([k, v]) => (out[`boss ${k}`] = v));
  out.bonus = { song: 'bonus' };
  out.tower = { song: 'tower' };
  return out;
}
