# ChordKiln

Shape your sound. A browser sketchpad for chords, melodies, basslines and drums that exports MIDI to your DAW.
No account, server, or paid service. Everything runs and is saved in the browser.

Created by Cody Cantrell.

## What it does

- Pick a key and build chord progressions, with suggestions for what to play next.
- Draw melodies, bass and drums in a piano roll that highlights notes that fit each chord.
- Start from 19 genres, or roll random ideas by genre, mood, tempo and length.
- Mix with per-track volume, pan and effects, then export MIDI.

The app opens in a **simple view** with the idea generator, a chord picker and a volume for each part. **Detailed view** adds the piano roll and every track, tool and sound setting.

## Put it online with Cloudflare Pages

The `dist` folder is the finished site. No coding tools are needed.

1. In the Cloudflare dashboard, go to **Workers & Pages** and create a **Pages** project.
2. Choose to upload files directly, and drag in the `dist` folder.
3. Name the project and deploy. Cloudflare gives you a web address.

To update it, upload the new `dist` folder to the same project. Menu names may differ slightly as Cloudflare changes its dashboard.

If you connect a GitHub repository instead, set the build command to `npm run build` and the output folder to `dist`.

After the first visit, the site also opens offline.

## Work on the code

Needs Node.js 22 or newer.

```
npm install
npm run dev           # live preview while editing
npm test              # theory, MIDI, timing, undo and project tests
npm run build         # type check, then write dist/
npm run preview       # serve dist/ locally
npm run test:browser  # full run-through in Chrome; needs preview running
```

## Get a song into your music software

Use **Export > All tracks, MIDI**, then import the file into your DAW. Tempo, time signature, track names, channels and velocities are in the file. Drums use General MIDI note numbers on channel 10.

## Back up projects

Projects live in one browser on one computer. Clearing site data deletes them. Use **Export > Project file** to back one up, and **Projects > Open a project file** to load it.

See `docs/ARCHITECTURE.md` and `docs/THEORY.md` for how it works.
