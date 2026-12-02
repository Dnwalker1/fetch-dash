# Music

All music is original 8-bit (chiptune) music written for Fetch Dash, made in
code at play time by `src/audio/music.ts`. There are no audio files, so music
adds nothing to the download.

- Four voices like an old console: pulse-wave melody, quieter pulse chords or
  arpeggios, triangle bass (with a soft pulse an octave up so phone speakers
  can hear it) and noise drums.
- A song is chords plus a melody written in scale steps (see the comment at the
  top of music.ts). Bass, chords and drums come from style names, so the same
  tune can be dressed differently.
- `LEVEL_MUSIC` picks each level's tune by its art number. Levels that share a
  tune get their own key, tempo, scale or sound; no two levels in a row share a
  tune. `BOSS_MUSIC` gives each boss its own take on the chase tune. The
  backyard bonus round has its own tune.
- Music starts when the run starts, stops at the catch or a crash, pauses with
  the game and when the phone locks or the tab is hidden.
- The speaker button cycles: sound and music, music off (sound effects only),
  silent. Music on/off is saved under `fetch-dash-music`; the old mute switch
  (`fetch-dash-muted`) still mutes everything.

To add a level's music: write a song in `SONGS` (or reuse one with a
transpose/tempo/scale change) and add the level's art number to `LEVEL_MUSIC`.
A level without an entry plays Park Trail's tune.
