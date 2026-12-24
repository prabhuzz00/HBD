import { PHOTO_ASPECT, PHOTO_HEIGHT, PHOTO_WIDTH } from "./config.js";
import {
  MOSAIC_FONT,
  MOSAIC_FONT_PROBE,
  MOSAIC_FONT_SMALL,
  TRANSLATIONS,
} from "./translations.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
const smootherstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (6 * t - 15) + 10);
};
const mix = (a, b, t) => a + (b - a) * t;

const TYPE_TIMES = [0.9, 1.2, 1.5, 1.74, 1.96, 2.2, 2.42, 3.05, 3.3, 3.54];

const VERTEX_SHADER = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 place;
layout(location=2) in vec4 uvs;
layout(location=3) in vec4 rnd;
uniform vec2 uCam; uniform float uZoom; uniform vec2 uView;
uniform float uReveal, uPhoto, uTime, uSpot, uSpotR, uSway; uniform vec2 uSpotAt;
out vec2 vUv; out vec2 vHome; out vec2 vIn; out float vNear; out float vShow; out float vTurn; flat out vec3 vRnd; flat out float vFirst;
void main(){
  vec2 d = (place.xy - uSpotAt) / vec2(uSpotR * 1.25, uSpotR);
  float near = uSpot * exp(-dot(d, d) * 1.4);
  vec2 at = place.xy + corner * place.zw * (1.0 + near * 0.75);
  if (rnd.w <= 0.0) at += uSway * (vec2(sin(uTime * 0.75 + place.y * 11.0 + place.x * 3.0) * 0.0036, sin(uTime * 0.95 + place.x * 8.0 - place.y * 5.0) * 0.0028)
    + place.w * 0.08 * vec2(1.2 * sin(uTime * (0.7 + rnd.x * 0.6) + rnd.x * 6.28), cos(uTime * (0.8 + rnd.y * 0.6) + rnd.y * 6.28)));
  at += near * place.w * 0.5 * vec2(sin(uTime * 0.9 + rnd.x * 6.28), cos(uTime * 1.1 + rnd.y * 6.28));
  gl_Position = vec4((at - uCam) * uZoom / uView, 0.0, 1.0);
  vUv = mix(uvs.xy, uvs.zw, vec2(corner.x + 0.5, 0.5 - corner.y));
  vHome = place.xy + corner * place.zw;
  vIn = vec2(corner.x + 0.5, corner.y);
  vNear = near; vRnd = rnd.xyz; vFirst = rnd.w;
  float far = min(1.0, length(place.xy * vec2(1.0, 1.4)) * 9.0);
  vShow = rnd.w > 0.0 ? 1.0 : smoothstep(0.0, 1.0, uReveal * 2.4 - far * 0.55 - rnd.z * 0.85);
  vTurn = smoothstep(0.0, 1.0, uPhoto * 2.0 - rnd.z * 0.55 - min(0.45, length(place.xy) * 0.7));
  if (vShow <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vHome; in vec2 vIn; in float vNear; in float vShow; in float vTurn; flat in vec3 vRnd; flat in float vFirst;
uniform sampler2D uSharp, uGlow, uPhotoTex;
uniform float uTime, uColour, uGain, uSoft, uEdge, uCaret;
out vec4 o;
void main(){
  float ink = texture(uSharp, vUv, uSoft).r;
  float halo = texture(uGlow, vUv).r * smoothstep(0.5, 0.3, abs(vIn.y)) * smoothstep(0.0, 0.07, vIn.x) * smoothstep(1.0, 0.93, vIn.x);
  vec4 ph = texture(uPhotoTex, vec2(vHome.x / 0.80 + 0.5, 0.5 - vHome.y));
  float l = ph.a;
  vec3 neon = mix(vec3(1.0, 0.80, 0.54), vec3(1.0, 0.66, 0.58), smoothstep(0.35, 0.75, vRnd.y)) * (0.78 + 0.42 * vRnd.x);
  vec3 shine = vec3(1.0, 0.60, 0.34) * (0.75 + 0.5 * vRnd.x);
  float caret = 0.0;
  if (vFirst > 0.0) {
    neon = vec3(1.0, 0.90, 0.74);
    shine = vec3(1.0, 0.62, 0.34) * 1.35;
    float upto = 1.0 - step(uEdge, vIn.x);
    float lit = 1.0 - smoothstep(uEdge - 0.015, uEdge + 0.05, vIn.x);
    ink *= upto; halo *= lit;
    float cx = abs(vIn.x - uEdge - 0.012);
    caret = uCaret * step(cx, 0.0042) * step(abs(vIn.y + 0.05), 0.30);
    halo += uCaret * 0.5 * exp(-cx * cx * 2600.0) * smoothstep(0.5, 0.2, abs(vIn.y + 0.05));
  }
  float beat = 0.92 + 0.08 * sin(uTime * 1.2 + vRnd.z * 6.28);
  vec3 a = (neon * (ink * 0.95 + caret) + shine * halo * 0.5) * beat;
  float bold = ink * (0.62 + 1.15 * l) + halo * l * l * 0.22;
  vec3 grey = vec3(1.0, 0.90, 0.79) * l;
  vec3 full = ph.rgb * (0.25 + l * 1.15) / max(0.35, max(ph.r, max(ph.g, ph.b)));
  vec3 b = (mix(grey, full, uColour) * bold + vec3(0.075, 0.050, 0.037) * ink) * uGain;
  float top = max(ph.r, max(ph.g, ph.b));
  vec3 warm = mix(vec3(dot(ph.rgb, vec3(0.333))), ph.rgb, 1.55) / max(0.3, top);
  vec3 c = clamp(warm, 0.0, 1.4) * (ink * (0.30 + 0.75 * l) + halo * (0.05 + 0.26 * l));
  vec3 col = mix(mix(a, b, vTurn), c, smoothstep(0.0, 0.85, vNear) * vTurn);
  o = vec4(col * vShow, 1.0);
}`;

let atlasCache = null;

function alphaMask(canvas) {
  const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
  const mask = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < mask.length; i++) mask[i] = data[4 * i + 3];
  return mask;
}

function glyphAvailable(ctx, text) {
  const draw = (value) => {
    ctx.clearRect(0, 0, 60, 60);
    ctx.fillText(value, 8, 42);
    return ctx.getImageData(0, 0, 60, 60).data;
  };
  const sample = [...text].find((ch) => ch.trim() && ch.charCodeAt(0) > 591);
  if (!sample) return true;
  const rendered = draw(sample);
  const missing = draw("\u{10FFFE}");
  let ink = 0;
  let diff = 0;
  for (let i = 3; i < rendered.length; i += 4) {
    ink += rendered[i];
    diff += Math.abs(rendered[i] - missing[i]);
  }
  return ink > 0 && diff > 0.12 * ink;
}

export function buildAtlas() {
  if (atlasCache) return atlasCache;

  const probe = document.createElement("canvas");
  probe.width = probe.height = 60;
  const probeCtx = probe.getContext("2d", { willReadFrequently: true });
  probeCtx.font = MOSAIC_FONT_PROBE;
  const available = TRANSLATIONS.filter(([, text]) => glyphAvailable(probeCtx, text));

  const sharp = document.createElement("canvas");
  sharp.width = 2048;
  sharp.height = 4096;
  const sharpCtx = sharp.getContext("2d", { willReadFrequently: true });
  sharpCtx.font = MOSAIC_FONT;
  sharpCtx.textBaseline = "alphabetic";
  sharpCtx.fillStyle = "#fff";

  const glow = document.createElement("canvas");
  glow.width = 512;
  glow.height = 1024;
  const glowCtx = glow.getContext("2d", { willReadFrequently: true });
  glowCtx.font = MOSAIC_FONT_SMALL;
  glowCtx.shadowColor = "#fff";
  glowCtx.shadowOffsetX = 4000;

  const words = [];
  let x = 0;
  let y = 0;
  for (const [lang, text] of available) {
    const width = sharpCtx.measureText(text).width;
    const scale = Math.min(1, 944 / width);
    const box = Math.ceil(width * scale + 80);
    if (x + box > 2048) {
      x = 0;
      y += 128;
    }
    if (y + 128 > 4096) break;
    const baseline = y + 83.2;
    sharpCtx.save();
    sharpCtx.translate(x + 40, baseline);
    sharpCtx.scale(scale, scale);
    sharpCtx.fillText(text, 0, 0);
    sharpCtx.restore();
    for (const blur of [5, 14]) {
      glowCtx.save();
      glowCtx.shadowBlur = blur;
      glowCtx.translate((x + 40) / 4 - 4000, baseline / 4);
      glowCtx.scale(scale, scale);
      glowCtx.fillText(text, 0, 0);
      glowCtx.restore();
    }
    words.push({
      lang,
      text,
      u: [x / 2048, y / 4096, (x + box) / 2048, (y + 128) / 4096],
      w: box,
    });
    x += box;
  }

  atlasCache = {
    sharp: alphaMask(sharp),
    glow: alphaMask(glow),
    w: 2048,
    h: 4096,
    gw: glow.width,
    gh: glow.height,
    edges: [...Array(11).keys()].map(
      (i) =>
        (40 + sharpCtx.measureText("I love you".slice(0, i)).width) /
        (80 + sharpCtx.measureText("I love you").width),
    ),
    words,
  };
  return atlasCache;
}

function mulberry32(seed) {
  let n = seed;
  return () => {
    let e = Math.imul((n = (n + 0x6d2b79f5) | 0) ^ (n >>> 15), 1 | n);
    return (((e = (e + Math.imul(e ^ (e >>> 7), 61 | e)) ^ e) ^ (e >>> 14)) >>> 0) / 0x100000000;
  };
}

function placeWords(atlas, halfWidth, halfHeight) {
  const rand = mulberry32(7);
  const scale = 0.004 / 72.52;
  const wordH = scale * 128;
  const gap = scale * 23.68;
  const data = [];
  const rows = [];
  let inside = 0;
  const bag = [];
  const nextWord = () => {
    if (!bag.length) {
      bag.push(...atlas.words.map((_, i) => i));
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  };

  const extra = Math.ceil(Math.max(0, halfHeight - 0.5) / 0.004);
  const rowCount = 250 + 2 * extra;
  const top = 0.5 + 0.004 * extra;
  const centerRow = extra + 125;

  for (let row = 0; row < rowCount; row++) {
    const y = top - (row + 0.5) * 0.004;
    const rowWords = [];
    const pushWord = (wordIndex, left, isHero = false) => {
      const word = atlas.words[wordIndex];
      const width = (word.w - 80) * scale;
      const cx = left + width / 2;
      data.push(cx, y, word.w * scale, wordH, ...word.u, rand(), rand(), rand(), isHero ? atlas.edges[7] : 0);
      rowWords.push({ x: left, end: left + width, word: wordIndex });
      if (Math.abs(cx) < 0.4 && Math.abs(y) < 0.5) inside++;
      return width;
    };

    const heroWidth = (atlas.words[0].w - 80) * scale;
    const start = row === centerRow ? heroWidth / 2 + gap : 0.04 * rand();
    let left = row === centerRow ? -heroWidth / 2 - gap : start - gap;
    if (row === centerRow) pushWord(0, -heroWidth / 2, true);
    for (let x = start; x < halfWidth; ) x += pushWord(nextWord(), x) + gap;
    for (let x = left; x > -halfWidth; ) {
      const wordIndex = nextWord();
      x -= (atlas.words[wordIndex].w - 80) * scale;
      pushWord(wordIndex, x);
      x -= gap;
    }
    rows.push(rowWords.sort((a, b) => a.x - b.x));
  }

  const heroWidth = (atlas.words[0].w - 80) * scale;
  return {
    n: data.length / 12,
    inside,
    data: new Float32Array(data),
    rows,
    top,
    pitch: 0.004,
    start: { zoom: 0.6 / heroWidth, y: top - (centerRow + 0.5) * 0.004 },
  };
}

export function processPhoto(sourceCanvas) {
  const ctx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const count = width * height;
  const hist = new Uint32Array(256);
  const luma = new Float32Array(count);

  for (let i = 0, p = 0; i < count; i++, p += 4) {
    hist[0 | (luma[i] = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2])]++;
  }

  let lo = 0;
  let hi = 255;
  for (let seen = 0; lo < 254 && (seen += hist[lo]) < 0.015 * count; ) lo++;
  for (let seen = 0; hi > 1 && (seen += hist[hi]) < 0.01 * count; ) hi--;
  if (hi - lo < 50) {
    lo = Math.max(0, lo - 25);
    hi = Math.min(255, lo + 100);
  }

  let mean = 0;
  for (let i = 0; i < 256; i++) mean += hist[i] * clamp((i - lo) / (hi - lo), 0, 1);
  mean = clamp(mean / count, 0.04, 0.96);
  const gamma = clamp(Math.log(0.4) / Math.log(mean), 0.6, 2.1);

  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const nx = (i % width) / width - 0.5;
    const ny = ((i / width) | 0) / height - 0.47;
    let tone = Math.pow(clamp((luma[i] - lo) / (hi - lo), 0, 1), gamma);
    tone = mix(tone, tone * tone * (3 - 2 * tone), 0.25);
    const radius = Math.hypot(1.12 * nx, ny);
    const edge = Math.min(0.5 - Math.abs(nx), 0.5 - Math.abs(((i / width) | 0) / height - 0.5));
    tone *= (1 - 0.55 * smoothstep(0.4, 0.74, radius)) * smoothstep(0, 0.075, edge);
    pixels[p + 3] = 255 * tone;
  }

  const spots = [];
  const step = Math.round(width / 40);
  const candidates = [];
  for (let y = 4 * step; y < height - 4 * step; y += step) {
    for (let x = 4 * step; x < width - 4 * step; x += step) {
      let sum = 0;
      let sq = 0;
      for (let k = 0; k < 25; k++) {
        const sample =
          pixels[((y + ((k % 5) - 2) * step) * width + x + (((k / 5) | 0) - 2) * step) * 4 + 3] / 255;
        sum += sample;
        sq += sample * sample;
      }
      sum /= 25;
      const nx = x / width - 0.5;
      const ny = y / height - 0.42;
      candidates.push({
        x: 0.8 * nx,
        y: 0.5 - y / height,
        s: Math.sqrt(Math.max(0, sq / 25 - sum * sum)) * (0.35 + sum) * Math.exp(-(nx * nx * 7 + ny * ny * 9)),
      });
    }
  }
  candidates.sort((a, b) => b.s - a.s);
  for (const candidate of candidates) {
    if (spots.length < 3 && spots.every(([sx, sy]) => Math.hypot(sx - candidate.x, sy - candidate.y) > 0.2)) {
      spots.push([candidate.x, candidate.y]);
    }
  }
  while (spots.length < 3) spots.push([(spots.length - 1) * 0.16, 0.05]);
  return { pixels, spots: spots.sort((a, b) => b[1] - a[1]) };
}

export function coverCropToCanvas(image, width = PHOTO_WIDTH, height = PHOTO_HEIGHT) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";

  const target = width / height;
  const source = image.naturalWidth / image.naturalHeight;
  let sx = 0;
  let sy = 0;
  let sw = image.naturalWidth;
  let sh = image.naturalHeight;
  if (source > target) {
    sw = image.naturalHeight * target;
    sx = (image.naturalWidth - sw) / 2;
  } else {
    sh = image.naturalWidth / target;
    sy = Math.max(0, (image.naturalHeight - sh) * 0.28);
  }
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  return canvas;
}

export function introState(time, spots, start) {
  const zoomOut = smootherstep(4.1, 15, time);
  let typed = 0;
  TYPE_TIMES.forEach((at) => {
    typed += smoothstep(at, at + 0.16, time);
  });
  const demo = smootherstep(18, 21.4, time) * (1 - smootherstep(27.6, 31, time));
  const travel = clamp((time - 19.6) / 4.1, 0, 2);
  const index = Math.min(1, Math.floor(travel));
  const local = smootherstep(0, 1, travel - index);
  const [from, to] = [spots[index], spots[index + 1]];
  const spotX = mix(from[0], to[0], local) + 0.01 * Math.sin(0.9 * time);
  const spotY = mix(from[1], to[1], local) + 0.008 * Math.cos(0.75 * time);
  const demoZoom = Math.exp(Math.log(2.7) * demo);
  const pan = (1 - 1 / demoZoom) * 1.1;
  return {
    zoom: Math.exp(Math.log(start.zoom * (1 + 0.03 * Math.max(0, 1 - time / 4))) * (1 - zoomOut)) * demoZoom,
    x: spotX * pan,
    y: mix(start.y, 0, zoomOut) + spotY * pan,
    photo: smoothstep(9.6, 15.2, time),
    reveal: smoothstep(4.3, 9.5, time),
    spotX,
    spotY,
    spot: smoothstep(0.15, 0.9, demo),
    typed,
    caret:
      time < 4.6
        ? (time < 0.8 || time > 3.7 ? +(Math.sin(7.4 * time) > -0.2) : 1) * (1 - smoothstep(4.2, 4.6, time))
        : 0,
    line1: smoothstep(6.6, 7.8, time) * (1 - smoothstep(10.4, 11.6, time)),
    line2: Math.max(
      smoothstep(14.6, 15.8, time) * (1 - smoothstep(18, 19.2, time)),
      smoothstep(30, 31.4, time),
    ),
  };
}

function spring(position, velocity, target, stiffness, dt) {
  const decay = Math.exp(-stiffness * dt);
  const delta = position - target;
  const nextVel = (velocity + stiffness * delta) * dt;
  return [target + (delta + nextVel) * decay, (velocity - stiffness * nextVel) * decay];
}

export class MosaicRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.spots = [
      [-0.1, 0.12],
      [0.1, 0.05],
      [0, -0.1],
    ];
    this.at = {};
    this.sway = +!matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl;

    const atlas = buildAtlas();
    const [halfW, halfH] = this.view();
    this.placed = placeWords(
      atlas,
      clamp(1.06 * halfW, 0.4, 1.5),
      clamp(1.06 * halfH, 0.5, 1.2),
    );
    this.count = this.placed.inside;
    this.edges = atlas.edges;
    this.start = this.placed.start;

    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) || "shader");
      }
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "link");
    }
    gl.useProgram(program);
    for (const name of [
      "uCam",
      "uZoom",
      "uView",
      "uReveal",
      "uTime",
      "uSoft",
      "uEdge",
      "uCaret",
      "uSpot",
      "uSpotR",
      "uSpotAt",
      "uSharp",
      "uGlow",
      "uPhotoTex",
      "uPhoto",
      "uColour",
      "uGain",
      "uSway",
    ]) {
      this.at[name] = gl.getUniformLocation(program, name);
    }

    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.placed.data, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, 16 * i);
      gl.vertexAttribDivisor(i + 1, 1);
    }

    const uploadMask = (unit, width, height, mask) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, mask);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    uploadMask(0, atlas.w, atlas.h, atlas.sharp);
    uploadMask(1, atlas.gw, atlas.gh, atlas.glow);

    gl.activeTexture(gl.TEXTURE2);
    this.photo = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.photo);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([120, 60, 90, 60]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.uniform1i(this.at.uSharp, 0);
    gl.uniform1i(this.at.uGlow, 1);
    gl.uniform1i(this.at.uPhotoTex, 2);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(18 / 255, 11 / 255, 9 / 255, 1);
  }

  setPhoto(photo, width = PHOTO_WIDTH, height = PHOTO_HEIGHT) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.photo);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(photo.pixels.buffer, photo.pixels.byteOffset, photo.pixels.length),
    );
    this.spots = photo.spots;
  }

  view() {
    const aspect = this.canvas.width / this.canvas.height;
    const half = Math.max(1, PHOTO_ASPECT / aspect) / 2;
    return [half * aspect, half];
  }

  draw(state, time, colour = 0) {
    const { gl, at } = this;
    const [halfW, halfH] = this.view();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const sway = this.sway * state.photo;
    gl.uniform1f(at.uSway, this.sway);
    gl.uniform2f(
      at.uCam,
      state.x + (0.011 * sway * Math.sin(0.47 * time)) / state.zoom,
      state.y + (0.009 * sway * Math.sin(0.38 * time + 1.2)) / state.zoom,
    );
    gl.uniform1f(at.uZoom, state.zoom * (1 + 0.012 * sway * (1 + Math.sin(0.42 * time))));
    gl.uniform2f(at.uView, halfW, halfH);
    gl.uniform1f(at.uReveal, state.reveal);
    const typed = clamp(state.typed, 0, 10);
    const index = Math.min(9, Math.floor(typed));
    gl.uniform1f(at.uEdge, typed >= 10 ? 2 : mix(this.edges[index], this.edges[index + 1], typed - index));
    gl.uniform1f(at.uCaret, state.caret);
    gl.uniform1f(at.uSoft, mix(0.35, 0, smoothstep(1, 2.2, state.zoom)));
    gl.uniform1f(at.uTime, time);
    gl.uniform1f(at.uSpot, state.spot);
    gl.uniform1f(at.uSpotR, 0.085);
    gl.uniform2f(at.uSpotAt, state.spotX, state.spotY);
    gl.uniform1f(at.uPhoto, state.photo);
    gl.uniform1f(at.uColour, colour);
    gl.uniform1f(at.uGain, mix(1.6, 1, smoothstep(1, 2.3, state.zoom)));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.placed.n);
  }

  wordAt(x, y) {
    const row = this.placed.rows[Math.floor((this.placed.top - y) / this.placed.pitch)];
    const hit = row?.reduce((best, word) =>
      Math.abs((word.x + word.end) / 2 - x) < Math.abs((best.x + best.end) / 2 - x) ? word : best,
    );
    return hit ? buildAtlas().words[hit.word] : null;
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export function createStage({ root, photo, ending = "until it became you" }) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  root.prepend(canvas);

  const line1 = root.querySelector(".lv-line-1");
  const line2 = root.querySelector(".lv-line-2");
  const tag = root.querySelector(".lv-tag");
  const hint = root.querySelector(".lv-hint");
  const failed = root.querySelector(".lv-failed");

  let dpr = Math.min(devicePixelRatio || 1, 2);
  const resize = () => {
    canvas.width = Math.max(2, Math.round(root.clientWidth * dpr));
    canvas.height = Math.max(2, Math.round(root.clientHeight * dpr));
  };
  resize();

  let renderer;
  try {
    renderer = new MosaicRenderer(canvas);
  } catch (error) {
    canvas.remove();
    if (failed) failed.hidden = false;
    throw error;
  }
  if (photo) renderer.setPhoto(photo);

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer = {
    t: reduced ? 32 : 0,
    free: false,
    idle: 0,
    on: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
  };
  const camera = { zoom: 0, spot: 0, line2: 0, x: 0, y: 0 };
  let look = { x: 0, y: 0 };
  let lastState = null;
  let interacted = false;
  let whole = false;

  const mapPointer = (event) => {
    const rect = root.getBoundingClientRect();
    const [halfW, halfH] = renderer.view();
    pointer.px = event.clientX - rect.left;
    pointer.py = event.clientY - rect.top;
    pointer.x = clamp(clamp((pointer.px / rect.width) * 2 - 1, -1, 1) * halfW, -0.4, 0.4);
    pointer.y = clamp(clamp(1 - (pointer.py / rect.height) * 2, -1, 1) * halfH, -0.5, 0.5);
    pointer.idle = 0;
  };

  const onDown = (event) => {
    event.preventDefault();
    mapPointer(event);
    pointer.on = true;
    if (whole) {
      interacted = true;
      hint.dataset.on = "false";
      hint.setAttribute("aria-hidden", "true");
    }
    root.setPointerCapture(event.pointerId);
  };
  const onMove = (event) => {
    if (pointer.on) mapPointer(event);
  };
  const onUp = () => {
    pointer.on = false;
  };

  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onUp);
  root.addEventListener("contextmenu", (event) => event.preventDefault());

  let lastAspect = root.clientWidth / root.clientHeight;
  const observer = new ResizeObserver(() => {
    resize();
    const aspect = root.clientWidth / root.clientHeight;
    if (aspect / lastAspect > 1.25 || aspect / lastAspect < 0.8) {
      lastAspect = aspect;
    }
  });
  observer.observe(root);

  let frame = 0;
  let last = performance.now();
  let slow = 0;
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const rawDt = (now - last) / 1000;
    last = now;
    if (document.hidden) return;
    const dt = Math.min(rawDt, 0.05);
    slow = rawDt > 0.034 && rawDt < 0.5 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 20 && dpr > 1) {
      dpr = Math.max(1, dpr - 0.34);
      slow = 0;
      resize();
    }

    pointer.t += dt;
    if (!photo && pointer.t > 9) pointer.t = 9;
    let time = pointer.t;
    let state;

    if (pointer.on && time > 15 && !pointer.free) {
      pointer.free = true;
      const current = lastState ?? introState(time, renderer.spots, renderer.start);
      const pan = 1 - 1 / current.zoom;
      look = current.zoom > 1.05 ? { x: current.x / pan, y: current.y / pan } : { x: pointer.x, y: pointer.y };
      camera.x = 0;
      camera.y = 0;
      camera.spot = 0;
      camera.line2 = 0;
    }

    if (pointer.free && lastState) {
      if (!pointer.on) pointer.idle += dt;
      const holding = pointer.on || pointer.idle < 0.8;
      const [zoomPos, zoomVel] = spring(Math.log(lastState.zoom), camera.zoom, holding ? Math.log(2.8) : 0, 2.9, dt);
      const [lookX, camX] = spring(look.x, camera.x, pointer.x, 6.5, dt);
      const [lookY, camY] = spring(look.y, camera.y, pointer.y, 6.5, dt);
      const [spotPos, spotVel] = spring(lastState.spot, camera.spot, +!!holding, 3.6, dt);
      const [linePos, lineVel] = spring(lastState.line2, camera.line2, +!holding, 3, dt);
      camera.zoom = zoomVel;
      camera.x = camX;
      camera.y = camY;
      camera.spot = spotVel;
      camera.line2 = lineVel;
      look = { x: lookX, y: lookY };
      const zoom = Math.exp(zoomPos);
      state = {
        ...lastState,
        zoom,
        x: lookX * (1 - 1 / zoom),
        y: lookY * (1 - 1 / zoom),
        spotX: lookX,
        spotY: lookY,
        spot: spotPos,
        line2: clamp(linePos, 0, 1),
        photo: 1,
        reveal: 1,
        typed: 10,
        caret: 0,
        line1: 0,
      };
    } else {
      // Hold the finished mosaic after the intro. Skip the original sample-page auto demo.
      if (time > 16.2) time = 16.2;
      state = introState(Math.min(pointer.t, 16.2), renderer.spots, renderer.start);
      if (pointer.t >= 16.2) {
        state = {
          ...state,
          zoom: 1,
          x: 0,
          y: 0,
          photo: 1,
          reveal: 1,
          typed: 10,
          caret: 0,
          line1: 0,
          line2: 1,
          spot: 0,
        };
      }
      if (lastState && dt > 0) camera.zoom = (Math.log(state.zoom) - Math.log(lastState.zoom)) / dt;
    }

    lastState = state;
    renderer.draw(state, now / 1000, 0);

    const ready = pointer.free || pointer.t > 15;
    if (ready !== whole) {
      whole = ready;
      hint.dataset.on = whole && !interacted ? "true" : "false";
      hint.setAttribute("aria-hidden", String(!(whole && !interacted)));
    }

    if (line1) line1.style.opacity = String(state.line1);
    if (line2) {
      line2.textContent = ending;
      line2.style.opacity = String(pointer.free ? state.line2 : pointer.t >= 16.2 ? 1 : state.line2);
    }

    if (tag) {
      const word = pointer.free && pointer.on && state.spot > 0.6 ? renderer.wordAt(state.spotX, state.spotY) : null;
      tag.style.opacity = word ? "1" : "0";
      if (word) {
        tag.textContent = word.lang;
        const width = root.clientWidth;
        tag.style.transform = `translate(${clamp(pointer.px, 60, width - 60)}px, ${Math.max(8, pointer.py - 92)}px) translateX(-50%)`;
      }
    }

    window.__loveMosaic = {
      time: pointer.t,
      zoom: state.zoom,
      spot: state.spot,
      holding: pointer.on,
      free: pointer.free,
      whole,
      interacted,
      tooltip: tag?.style.opacity === "1" ? tag.textContent : "",
      hint: hint?.dataset.on === "true",
      line1: state.line1,
      line2: Number(line2?.style.opacity || 0),
      languages: buildAtlas().words.length,
    };
  };
  frame = requestAnimationFrame(tick);

  return {
    setPhoto(next) {
      photo = next;
      renderer.setPhoto(next);
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.dispose();
      canvas.remove();
    },
  };
}
