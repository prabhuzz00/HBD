# I love you, in every language

A standalone recreation of the interactive “I love you” photo mosaic: a glowing typewriter intro, translations in 60 languages, a warm sepia text mosaic of a photo, and a press-and-hold zoom that reveals colour.

The page loads one fixed image. There is no upload flow.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173).

## Swap the photo

Two equivalent options:

1. Replace `public/photo.jpg` with another JPG, PNG, or WebP. Keep the filename.
2. Change `PHOTO_URL` at the top of `src/config.js` to another path under `public/`, for example `"/our-photo.jpg"`.

Portrait photos work best. The app cover-crops whatever you provide to a 4:5 frame.

## Production build

```bash
npm run build
npm run preview
```
