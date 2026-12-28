# The LockLab demo video

Made with [Remotion](https://www.remotion.dev). Every state, sentence and number on screen comes from the real engine in `../src`.

```bash
npm install        # in the main folder too, once
npm run dev        # open the preview
npm run readme     # renders/locklab-wide.mp4, 1920x1080
npm run social     # renders/locklab-vertical.mp4, 1080x1920
npm run gif        # renders/locklab.gif, 15 seconds
```

- `src/Film.tsx`: the 22 scenes in order, with their lengths
- `src/scenes`: one function per scene. The headline and subtext are at the top of each one, and can be changed in the preview too
- `src/parts`: the picture, buttons, dots and mouse
- `src/lib/films.ts`: what comes from the engine

The typefaces, Figtree and Geist Mono, are under the SIL Open Font License. Their licenses are in `public/fonts`.
