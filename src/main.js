import { PHOTO_URL } from "./config.js";
import { coverCropToCanvas, createStage, processPhoto } from "./engine.js";
import { FONT_FACES } from "./translations.js";

const app = document.querySelector("#app");
app.innerHTML = `
  <div class="lv-stage">
    <p class="sr-only">A photo made of the words I love you in many languages.</p>
    <p class="lv-failed" hidden>This browser can't draw it. Please open this page in Chrome or Safari.</p>
    <p class="lv-line lv-line-1" style="opacity:0">I love you, in every language I could find</p>
    <p class="lv-line lv-line-2" style="opacity:0">until it became you</p>
    <p class="lv-tag" style="opacity:0" aria-hidden="true"></p>
    <p class="lv-hint" data-on="false" aria-hidden="true">Touch and hold the photo</p>
  </div>
`;

async function loadFonts() {
  await Promise.all(
    FONT_FACES.map(async ([family, url, weight, style = "normal"]) => {
      const face = new FontFace(family, `url(${url})`, { weight, style });
      await face.load();
      document.fonts.add(face);
    }),
  );
  await document.fonts.ready;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load photo: ${url}`));
    image.src = url;
  });
}

const stageRoot = app.querySelector(".lv-stage");

async function start() {
  try {
    await loadFonts();
    const image = await loadImage(PHOTO_URL);
    const canvas = coverCropToCanvas(image);
    const photo = processPhoto(canvas);
    createStage({ root: stageRoot, photo });
  } catch (error) {
    console.error(error);
    const failed = stageRoot.querySelector(".lv-failed");
    if (failed) failed.hidden = false;
  }
}

start();
