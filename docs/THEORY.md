# Music theory engine

**Scales** are interval formulas such as `1P 2M 3m`. The key's own name is the spelling with the fewest accidentals, and every note name follows from the intervals.

**Chords** are also interval formulas. "In key" lists come from testing every formula on every scale degree. In seven-note scales the spelled names must match, so A♭ C♭ E♭ isn't mistaken for A♭ B E♭.

**Roman numerals** are measured from the current scale. Lowercase means a minor third. Raised figures show inversions. Sixth chords are written `add6` so they aren't confused with first inversion.

**Chords outside the key** are labeled in this order: secondary dominant (`V7/vi`), borrowed from a scale with the same home note, or outside the key.

**Functions** (tonic, predominant, dominant) are shown for major and minor keys only, since they don't apply cleanly to modes.

**Next chords** are scored on root movement, release of tension, function, shared notes, half-step slides and color. Each point has a plain reason, and the top two are shown. See `scoreMove` in `suggest.ts`.

**Smooth voice leading** tries every inversion in three octaves and picks the one whose notes move least, with a light pull toward the chosen octave.
