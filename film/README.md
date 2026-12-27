# The AR film

A 14 second silent loop made with Remotion from the real AR windows in `src/ar`.

1. `npm install` in this folder, and copy `../public/icons`, `../public/fonts` and `../public/me.webp` into `public/`.
2. `npx remotion render index.jsx ar out.mp4 --scale=1.25 --muted --gl=angle`
3. Export 1600 and 960 pixel wide versions to `../public/ar/film.mp4` and `film-s.mp4`, and the first frame to `film.webp`.

`right.glb` is the hand from the WebXR Input Profiles (MIT). The room is our own render.
