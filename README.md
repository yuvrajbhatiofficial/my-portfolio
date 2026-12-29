# Yuvraj Singh Bhati, portfolio

Black, white and nothing else. Plain HTML, CSS and JavaScript, built with Vite. The only library is Lenis, for smooth scrolling.

```bash
npm install
npm run dev      # local preview with live reload
npm run build    # writes dist/
npm run deploy   # builds, then publishes dist/ to the gh-pages branch
```

- `index.html` and `src/home.js`: the home page
- `work/*.html` and `src/case.js`: the four case studies
- `services.html`: what I build for other people, and how long it takes
- `feedback.html`: where people leave a review. Reviews are kept in Cloud Firestore, guarded by `firestore.rules`
- `case-studies.html`: the list of case studies
- `src/lib/lamp.js`: the portrait, the lamp and its shadow in the hero
- `src/lib/cursor.js`: the frosted cursor
- `src/lib/halftone.js`: the dot drawings in About
- `src/lib/duo.js`: the iPhone Duo demo
- `public/shots`: product screenshots, one light and one dark

The previous site is kept under the git tag `old-portfolio-2026`.

Type is Mona Sans, used under the SIL Open Font License (`public/fonts/OFL.txt`). iPhone Duo is a trademark of Apple Inc. The phone on the site is an independent drawing and is not made or endorsed by Apple.
