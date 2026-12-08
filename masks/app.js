// Holiday Face Studio — works in iPhone/iPad Safari, Chrome and Android.
// Camera rules that matter on iOS: HTTPS, getUserMedia called directly from a tap,
// <video playsinline muted autoplay>, and a fallback when an in-app browser blocks the camera.
import { FilesetResolver, FaceLandmarker, ImageSegmenter } from '../vendor/mediapipe/vision_bundle.mjs';

const WASM_DIR = new URL('../vendor/mediapipe/wasm', import.meta.url).href;
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

const $ = (id) => document.getElementById(id);
const out = $('out'), ctx = out.getContext('2d');
const video = $('video');
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const state = {
  mode: 'idle',          // idle | camera | photo
  facing: 'user',
  stream: null,
  photo: null,           // ImageBitmap/HTMLImageElement when using a photo
  mask: 'santa', frame: 'gold', bg: 'none',
  manual: false, manualPos: null, size: 1, tilt: 0,
  face: null, lastFaceAt: 0,
  segMask: null,         // canvas holding the person alpha
  busy: false,
};

// ---------- assets ----------
function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
const IMG = {};
Promise.all([
  ['santa', 'assets/santa.png'], ['rudolph_antlers', 'assets/rudolph_antlers.png'], ['rudolph_nose', 'assets/rudolph_nose.png'],
  ['frosty_hat', 'assets/frosty_hat.png'], ['frosty_nose', 'assets/frosty_nose.png'], ['jet', '../assets/jet-photo.jpg'],
].map(([k, s]) => loadImg(s).then((i) => { IMG[k] = i; }))).catch(() => {});

// ---------- MediaPipe (loaded after the camera is already running) ----------
let fileset = null, landmarker = null, landmarkerMode = null, segmenter = null, segMode = null, segLoading = null;

async function getFileset() {
  if (!fileset) fileset = await FilesetResolver.forVisionTasks(WASM_DIR);
  return fileset;
}
async function createWithFallback(Task, opts) {
  const fs = await getFileset();
  for (const delegate of ['GPU', 'CPU']) {
    try {
      return await Task.createFromOptions(fs, { ...opts, baseOptions: { ...opts.baseOptions, delegate } });
    } catch (e) { console.warn(Task.name, delegate, 'failed', e); }
  }
  throw new Error('Face tracking could not start on this device.');
}
async function ensureLandmarker(mode) {
  if (!landmarker) {
    setStatus('Loading face tracking…');
    landmarker = await createWithFallback(FaceLandmarker, {
      baseOptions: { modelAssetPath: FACE_MODEL }, runningMode: mode, numFaces: 1,
    });
    landmarkerMode = mode;
    setStatus('');
  } else if (landmarkerMode !== mode) {
    await landmarker.setOptions({ runningMode: mode });
    landmarkerMode = mode;
  }
  return landmarker;
}
async function ensureSegmenter(mode) {
  if (!segmenter) {
    if (!segLoading) {
      segLoading = (async () => {
        const fs = await getFileset();
        // CPU delegate keeps mask readback simple and reliable on iOS.
        segmenter = await ImageSegmenter.createFromOptions(fs, {
          baseOptions: { modelAssetPath: SEG_MODEL, delegate: 'CPU' }, runningMode: mode,
          outputConfidenceMasks: true, outputCategoryMask: false,
        });
        segMode = mode;
      })();
    }
    await segLoading;
  }
  if (segMode !== mode) { await segmenter.setOptions({ runningMode: mode }); segMode = mode; }
  return segmenter;
}

// ---------- camera ----------
function showError(msg) { $('err').innerHTML = msg; $('overlay').classList.remove('hidden'); }
function setStatus(msg) { const s = $('status'); s.textContent = msg; s.style.display = msg ? 'block' : 'none'; }

async function startCamera() {
  $('err').textContent = '';
  if (!window.isSecureContext) { showError('This page must be opened over https:// for the camera to work.'); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showError(isIOS
      ? 'This app’s built-in browser can’t use the camera. Tap ··· (or the share icon) and choose <b>Open in Safari</b>, or use a photo instead.'
      : 'This browser can’t use the camera. Open the page in Chrome, or use a photo instead.');
    return;
  }
  stopCamera();
  let stream;
  const want = { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 720 } };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: want, audio: false });
  } catch (e) {
    if (e.name === 'OverconstrainedError' || e.name === 'ConstraintNotSatisfiedError') {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); } catch (e2) { e = e2; }
    }
    if (!stream) {
      const msgs = {
        NotAllowedError: isIOS
          ? 'Camera access was blocked. On iPhone/iPad: Settings → Safari → Camera → <b>Allow</b> (or tap “aA” in the address bar → Website Settings → Camera → Allow), then reload.'
          : 'Camera access was blocked. Allow the camera for this site in your browser settings, then reload.',
        NotFoundError: 'No camera was found on this device. You can use a photo instead.',
        NotReadableError: 'The camera is busy in another app. Close FaceTime, Zoom or other camera apps and try again.',
      };
      showError(msgs[e.name] || ('The camera could not start (' + (e.name || e.message) + '). You can use a photo instead.'));
      return;
    }
  }
  state.stream = stream;
  video.srcObject = stream;
  video.setAttribute('playsinline', ''); video.muted = true;
  try { await video.play(); } catch (e) { /* iOS sometimes needs the metadata first */ }
  await new Promise((r) => (video.readyState >= 2 ? r() : video.addEventListener('loadeddata', r, { once: true })));
  try { await video.play(); } catch (e) { }
  state.mode = 'camera'; state.photo = null; state.face = null;
  $('overlay').classList.add('hidden');
  $('snap').disabled = false; $('flip').disabled = false;
  ensureLandmarker('VIDEO').catch(() => {
    // still usable: show the mask in the middle and let people drag it into place
    state.manual = true; $('manual').checked = true;
    setStatus('Drag the mask onto your face');
    setTimeout(() => setStatus(''), 5000);
  });
  if (state.bg !== 'none') ensureSegmenter('VIDEO').catch(() => {});
}
function stopCamera() {
  if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
}

// ---------- photo instead ----------
async function usePhoto(file) {
  const url = URL.createObjectURL(file);
  const img = await loadImg(url);
  stopCamera();
  state.mode = 'photo'; state.photo = img; state.face = null; state.segMask = null;
  $('overlay').classList.add('hidden'); $('snap').disabled = false; $('flip').disabled = true;
  sizeCanvas(img.naturalWidth, img.naturalHeight);
  try {
    const lm = await ensureLandmarker('IMAGE');
    const r = lm.detect(img);
    if (r.faceLandmarks && r.faceLandmarks[0]) { state.face = faceFromLandmarks(r.faceLandmarks[0], out.width, out.height); state.lastFaceAt = performance.now(); }
    else { setStatus('No face found — move the mask by hand.'); $('manual').checked = true; state.manual = true; }
  } catch (e) { $('manual').checked = true; state.manual = true; }
  if (state.bg !== 'none') segmentPhoto();
}
async function segmentPhoto() {
  try {
    const seg = await ensureSegmenter('IMAGE');
    seg.segment(state.photo, (r) => storeMask(r));
  } catch (e) { $('bg-note').textContent = 'Background replacement isn’t available on this device.'; }
}

// ---------- geometry ----------
function sizeCanvas(w, h) {
  if (out.width !== w || out.height !== h) {
    out.width = w; out.height = h; bgCache = {};
    $('stage').style.aspectRatio = w + ' / ' + h; // preview shows the whole photo, frame included
  }
}
function P(lm, i, w, h) { return { x: lm[i].x * w, y: lm[i].y * h }; }
function lerp(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
function faceFromLandmarks(lm, w, h) {
  const eL = P(lm, 33, w, h), eR = P(lm, 263, w, h);
  const cL = P(lm, 234, w, h), cR = P(lm, 454, w, h);
  return {
    eyeMid: lerp(eL, eR, 0.5), angle: Math.atan2(eR.y - eL.y, eR.x - eL.x),
    fw: Math.hypot(cR.x - cL.x, cR.y - cL.y),
    forehead: P(lm, 10, w, h), nose: P(lm, 1, w, h),
  };
}
function smooth(prev, next, k = 0.55) {
  if (!prev) return next;
  const L = (a, b) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  let da = next.angle - prev.angle; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  return { eyeMid: L(prev.eyeMid, next.eyeMid), forehead: L(prev.forehead, next.forehead), nose: L(prev.nose, next.nose),
    fw: prev.fw + (next.fw - prev.fw) * k, angle: prev.angle + da * k };
}
function manualFace(w, h) {
  if (!state.manualPos) state.manualPos = { x: w / 2, y: h * 0.52 };
  const fw = 0.3 * Math.min(w, h);
  const a = 0;
  const rot = (dx, dy) => ({ x: state.manualPos.x + dx * Math.cos(a) - dy * Math.sin(a), y: state.manualPos.y + dx * Math.sin(a) + dy * Math.cos(a) });
  return { eyeMid: { ...state.manualPos }, angle: a, fw, forehead: rot(0, -0.55 * fw), nose: rot(0, 0.33 * fw) };
}

// ---------- drawing ----------
function drawPart(img, at, angle, width, ax, ay) {
  if (!img) return;
  const W = width, H = width * img.naturalHeight / img.naturalWidth;
  ctx.save(); ctx.translate(at.x, at.y); ctx.rotate(angle); ctx.drawImage(img, -ax * W, -ay * H, W, H); ctx.restore();
}
function drawMask(f) {
  const s = state.size, ang = f.angle + state.tilt * Math.PI / 180, fw = f.fw * s;
  // when the user resizes/tilts, pivot around the eyes
  const piv = f.eyeMid;
  const adj = (p) => {
    const dx = (p.x - piv.x) * s, dy = (p.y - piv.y) * s, t = state.tilt * Math.PI / 180;
    return { x: piv.x + dx * Math.cos(t) - dy * Math.sin(t), y: piv.y + dx * Math.sin(t) + dy * Math.cos(t) };
  };
  const forehead = adj(f.forehead), nose = adj(f.nose), eyeMid = piv;
  if (state.mask === 'santa') {
    drawPart(IMG.santa, lerp(eyeMid, nose, 0.45), ang, fw * 1.75, 0.61, 0.517);
  } else if (state.mask === 'rudolph') {
    drawPart(IMG.rudolph_antlers, lerp(forehead, eyeMid, 0.42), ang, fw * 1.45, 0.5, 0.97);
    drawPart(IMG.rudolph_nose, nose, ang, fw * 0.3, 0.5, 0.5);
  } else {
    const up = { x: forehead.x + (forehead.x - eyeMid.x) * 0.06, y: forehead.y + (forehead.y - eyeMid.y) * 0.06 };
    drawPart(IMG.frosty_hat, up, ang, fw * 1.3, 0.5, 0.93);
    drawPart(IMG.frosty_nose, nose, ang, fw * 0.55, 0.9, 0.5);
  }
}

const personCanvas = document.createElement('canvas'), pctx = personCanvas.getContext('2d');
const maskCanvas = document.createElement('canvas'), mctx = maskCanvas.getContext('2d');
function storeMask(result) {
  const masks = result.confidenceMasks;
  if (!masks || !masks.length) return;
  const m = masks[0];
  const data = m.getAsFloat32Array();
  const invert = masks.length > 1; // multi-class models put background first
  if (maskCanvas.width !== m.width || maskCanvas.height !== m.height) { maskCanvas.width = m.width; maskCanvas.height = m.height; }
  const id = mctx.createImageData(m.width, m.height);
  for (let i = 0; i < data.length; i++) {
    let v = invert ? 1 - data[i] : data[i];
    v = Math.min(1, Math.max(0, (v - 0.35) / 0.35));
    id.data[i * 4 + 3] = v * 255;
  }
  mctx.putImageData(id, 0, 0);
  state.segMask = maskCanvas;
}

let frameNo = 0, lastVideoTime = -1;
function loop() {
  requestAnimationFrame(loop);
  const src = state.mode === 'camera' ? video : state.mode === 'photo' ? state.photo : null;
  if (!src) return;
  const w = state.mode === 'camera' ? video.videoWidth : src.naturalWidth;
  const h = state.mode === 'camera' ? video.videoHeight : src.naturalHeight;
  if (!w || !h) return;
  sizeCanvas(w, h);
  const mirror = state.mode === 'camera' && state.facing === 'user';
  frameNo++;

  // tracking
  if (state.mode === 'camera' && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const ts = performance.now();
    if (landmarker && landmarkerMode === 'VIDEO' && !state.manual) {
      try {
        const r = landmarker.detectForVideo(video, ts);
        if (r.faceLandmarks && r.faceLandmarks[0]) {
          state.face = smooth(state.face, faceFromLandmarks(r.faceLandmarks[0], w, h));
          state.lastFaceAt = ts; setStatus('');
        } else if (ts - state.lastFaceAt > 600) { state.face = null; setStatus('Looking for your face…'); }
      } catch (e) { console.warn(e); }
    }
    if (state.bg !== 'none' && segmenter && segMode === 'VIDEO' && frameNo % 2 === 0) {
      try { segmenter.segmentForVideo(video, ts + 1, storeMask); } catch (e) { console.warn(e); }
    }
  }

  // compose: background + person (mirrored together)
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const useBg = state.bg !== 'none' && state.segMask;
  if (useBg) {
    ctx.drawImage(getBg(state.bg, w, h), 0, 0, w, h);
    if (personCanvas.width !== w || personCanvas.height !== h) { personCanvas.width = w; personCanvas.height = h; }
    pctx.save(); pctx.globalCompositeOperation = 'source-over'; pctx.clearRect(0, 0, w, h);
    if (mirror) { pctx.translate(w, 0); pctx.scale(-1, 1); }
    pctx.drawImage(src, 0, 0, w, h);
    pctx.globalCompositeOperation = 'destination-in';
    pctx.imageSmoothingEnabled = true;
    pctx.drawImage(state.segMask, 0, 0, w, h);
    pctx.restore();
    ctx.drawImage(personCanvas, 0, 0);
  }
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  if (!useBg) ctx.drawImage(src, 0, 0, w, h);
  const f = state.manual ? manualFace(w, h) : state.face;
  if (f) drawMask(f);
  ctx.restore();
  drawFrame(state.frame, w, h);
}
requestAnimationFrame(loop);

// ---------- frames ----------
function u(w, h) { return Math.min(w, h) / 100; }
function caption(w, h, y, color, size, text, font) {
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = font || `700 ${size}px -apple-system, Helvetica, Arial, sans-serif`;
  ctx.fillText(text, w / 2, y);
}
function snowflake(c, x, y, r, col, lw) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 3 * k, ex = x + r * Math.cos(a), ey = y + r * Math.sin(a);
    c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
    const mx = x + 0.6 * r * Math.cos(a), my = y + 0.6 * r * Math.sin(a);
    for (const d of [-0.6, 0.6]) { c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + 0.35 * r * Math.cos(a + d), my + 0.35 * r * Math.sin(a + d)); c.stroke(); }
  }
  c.restore();
}
function zigzag(c, x0, x1, y, amp, step, col, lw) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'round'; c.beginPath();
  let up = true; for (let x = x0; x <= x1 + step; x += step) { c.lineTo(x, up ? y - amp : y + amp); up = !up; }
  c.stroke(); c.restore();
}
function drawFrame(kind, w, h) {
  const U = u(w, h);
  ctx.save();
  if (kind === 'gold') {
    ctx.strokeStyle = '#E8C98A'; ctx.lineWidth = 1.6 * U; ctx.strokeRect(2.5 * U, 2.5 * U, w - 5 * U, h - 5 * U);
    ctx.lineWidth = 0.5 * U; ctx.strokeRect(4.5 * U, 4.5 * U, w - 9 * U, h - 9 * U);
    ctx.fillStyle = 'rgba(11,26,48,0.88)'; ctx.fillRect(4.5 * U, h - 17 * U, w - 9 * U, 12.5 * U);
    caption(w, h, h - 13.3 * U, '#FFFFFF', 3.2 * U, 'W H E E L S   U P');
    caption(w, h, h - 8.6 * U, '#E8C98A', 4.2 * U, 'Happy Holidays', `italic ${4.2 * U}px Georgia, 'Times New Roman', serif`);
  } else if (kind === 'candy') {
    const b = 4 * U;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(b, b, w - 2 * b, h - 2 * b); ctx.clip('evenodd');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#C8282E'; ctx.lineWidth = 2.2 * U;
    for (let x = -h; x < w + h; x += 5 * U) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(b, h - b - 9 * U, w - 2 * b, 9 * U);
    caption(w, h, h - b - 4.5 * U, '#C8282E', 4 * U, 'Happy Holidays from Wheels Up', `italic 700 ${4 * U}px Georgia, serif`);
  } else if (kind === 'snow') {
    const b = 6 * U;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(b, b, w - 2 * b, h - 2 * b); ctx.clip('evenodd');
    ctx.fillStyle = '#13284A'; ctx.fillRect(0, 0, w, h);
    const step = 7 * U;
    for (let x = step / 2; x < w; x += step) { snowflake(ctx, x, b / 2, 1.8 * U, '#FFFFFF', 0.35 * U); snowflake(ctx, x, h - b / 2, 1.8 * U, '#FFFFFF', 0.35 * U); }
    for (let y = step / 2 + b; y < h - b; y += step) { snowflake(ctx, b / 2, y, 1.8 * U, '#FFFFFF', 0.35 * U); snowflake(ctx, w - b / 2, y, 1.8 * U, '#FFFFFF', 0.35 * U); }
    ctx.restore();
    ctx.fillStyle = 'rgba(19,40,74,0.9)'; ctx.fillRect(w / 2 - 30 * U, h - b - 9 * U, 60 * U, 8 * U);
    caption(w, h, h - b - 5 * U, '#FFFFFF', 3 * U, 'WHEELS UP  ·  HAPPY HOLIDAYS');
  } else if (kind === 'sweater') {
    const band = 10 * U;
    for (const y0 of [0, h - band]) {
      ctx.fillStyle = '#C8282E'; ctx.fillRect(0, y0, w, band);
      ctx.fillStyle = '#1E6B3A'; ctx.fillRect(0, y0 + (y0 ? band - 2 * U : 0), w, 2 * U);
      zigzag(ctx, 0, w, y0 + band / 2, 1.4 * U, 3 * U, '#FFF8EC', 0.6 * U);
    }
    ctx.fillStyle = '#C8282E'; ctx.fillRect(w / 2 - 34 * U, h - band - 8 * U, 68 * U, 8 * U);
    caption(w, h, h - band - 4 * U, '#FFFFFF', 3.4 * U, 'UGLY SWEATER CONTEST · WHEELS UP');
    for (let x = 6 * U; x < w; x += 12 * U) snowflake(ctx, x, band / 2, 2.2 * U, '#FFFFFF', 0.4 * U);
  } else if (kind === 'jetset') {
    ctx.strokeStyle = '#D4AF37'; ctx.lineWidth = 0.8 * U; ctx.strokeRect(3 * U, 3 * U, w - 6 * U, h - 6 * U);
    const g = ctx.createLinearGradient(0, h - 26 * U, 0, h);
    g.addColorStop(0, 'rgba(11,26,48,0)'); g.addColorStop(0.45, 'rgba(11,26,48,0.85)'); g.addColorStop(1, 'rgba(11,26,48,0.95)');
    ctx.fillStyle = g; ctx.fillRect(0, h - 26 * U, w, 26 * U);
    caption(w, h, h - 14 * U, '#E8C98A', 5 * U, 'Your holiday. Elevated.', `italic ${5 * U}px Georgia, serif`);
    caption(w, h, h - 7.5 * U, '#FFFFFF', 2.8 * U, 'W H E E L S   U P');
  }
  ctx.restore();
}

// ---------- backgrounds ----------
let bgCache = {};
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function getBg(kind, w, h) {
  const key = kind + w + 'x' + h;
  if (bgCache[key]) return bgCache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const U = Math.min(w, h) / 100, r = rng(42);
  if (kind === 'jet' && IMG.jet) {
    const s = Math.max(w / IMG.jet.naturalWidth, h / IMG.jet.naturalHeight);
    const iw = IMG.jet.naturalWidth * s, ih = IMG.jet.naturalHeight * s;
    g.drawImage(IMG.jet, (w - iw) * 0.35, (h - ih) / 2, iw, ih);
  } else if (kind === 'night') {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#081325'); gr.addColorStop(1, '#2B4C7E');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,248,220,0.95)'; g.beginPath(); g.arc(w * 0.8, h * 0.18, 7 * U, 0, 7); g.fill();
    g.fillStyle = '#EAF2FF'; g.beginPath(); g.ellipse(w * 0.3, h * 1.05, w * 0.8, h * 0.22, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(w * 0.9, h * 1.08, w * 0.6, h * 0.2, 0, 0, 7); g.fill();
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`; g.beginPath(); g.arc(r() * w, r() * h, (0.2 + r() * 0.6) * U, 0, 7); g.fill(); }
  } else if (kind === 'forest') {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1B2A5C'); gr.addColorStop(0.6, '#7A5C8E'); gr.addColorStop(1, '#E8A27C');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 3; row++) {
      const base = h * (0.62 + row * 0.13), sz = (10 + row * 6) * U;
      g.fillStyle = ['#2C4A57', '#1E3D33', '#13291F'][row];
      for (let x = -sz; x < w + sz; x += sz * (0.7 + r() * 0.5)) {
        g.beginPath(); g.moveTo(x, base - sz * 1.9); g.lineTo(x - sz * 0.6, base); g.lineTo(x + sz * 0.6, base); g.fill();
      }
    }
    g.fillStyle = '#F4F7FB'; g.fillRect(0, h * 0.9, w, h * 0.1);
    for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(r() * w, r() * h, (0.2 + r() * 0.5) * U, 0, 7); g.fill(); }
  } else if (kind === 'knit') {
    g.fillStyle = '#B3202A'; g.fillRect(0, 0, w, h);
    const band = 16 * U;
    for (let y = band / 2; y < h; y += band) {
      zigzag(g, 0, w, y, 1.6 * U, 3.2 * U, '#FFF8EC', 0.7 * U);
      for (let x = (y / band % 2 ? 0 : 6) * U; x < w; x += 12 * U) snowflake(g, x, y + band / 2, 2.6 * U, '#FFF8EC', 0.5 * U);
    }
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < w; x += 1.2 * U) g.fillRect(x, 0, 0.3 * U, h);
  } else if (kind === 'sparkle') {
    const gr = g.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.75);
    gr.addColorStop(0, '#1F3A66'); gr.addColorStop(1, '#070F1D'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * h, rad = (1 + r() * 6) * U;
      const rg = g.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, `rgba(240,205,130,${0.35 + r() * 0.4})`); rg.addColorStop(1, 'rgba(240,205,130,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
  } else { g.fillStyle = '#0B1A30'; g.fillRect(0, 0, w, h); }
  bgCache[key] = c;
  return c;
}

// ---------- capture ----------
let lastUrl = null, lastBlob = null;
async function capture() {
  if (state.mode === 'idle') return;
  if ($('timer').checked) {
    const cd = $('countdown'); cd.style.display = 'flex';
    for (const n of [3, 2, 1]) { cd.textContent = n; await new Promise((r) => setTimeout(r, 1000)); }
    cd.style.display = 'none';
  }
  const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92));
  if (!blob) return;
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(blob); lastBlob = blob;
  $('result-img').src = lastUrl; $('download').href = lastUrl;
  const file = new File([blob], 'wheels-up-holiday-photo.jpg', { type: 'image/jpeg' });
  $('share').style.display = navigator.canShare && navigator.canShare({ files: [file] }) ? '' : 'none';
  $('result').classList.add('show');
  $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('share').addEventListener('click', async () => {
  if (!lastBlob) return;
  const file = new File([lastBlob], 'wheels-up-holiday-photo.jpg', { type: 'image/jpeg' });
  try { await navigator.share({ files: [file], title: 'Happy Holidays from Wheels Up' }); } catch (e) { /* user cancelled */ }
});
$('again').addEventListener('click', () => { $('result').classList.remove('show'); $('stage').scrollIntoView({ behavior: 'smooth' }); });

// ---------- UI wiring ----------
$('start').addEventListener('click', startCamera);
$('photo-btn').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) usePhoto(f); e.target.value = ''; });
$('snap').addEventListener('click', capture);
$('flip').addEventListener('click', () => { state.facing = state.facing === 'user' ? 'environment' : 'user'; state.face = null; startCamera(); });
function pick(groupId, attr, key, after) {
  $(groupId).addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    [...$(groupId).querySelectorAll('button')].forEach((x) => x.classList.toggle('sel', x === b));
    state[key] = b.dataset[attr]; if (after) after();
  });
}
pick('masks', 'mask', 'mask');
pick('frames', 'frame', 'frame');
pick('bgs', 'bg', 'bg', () => {
  state.segMask = null;
  $('bg-note').textContent = '';
  if (state.bg === 'none') return;
  $('bg-note').textContent = 'Loading the background filter…';
  const done = () => { $('bg-note').textContent = 'Tip: stand in front of a plain wall for the cleanest edges.'; };
  const fail = () => { $('bg-note').textContent = 'Background replacement isn’t available on this device, so your real background stays.'; };
  if (state.mode === 'photo') ensureSegmenter('IMAGE').then(() => { segmentPhoto(); done(); }).catch(fail);
  else ensureSegmenter('VIDEO').then(done).catch(fail);
});
$('manual').addEventListener('change', (e) => { state.manual = e.target.checked; });
$('size').addEventListener('input', (e) => { state.size = e.target.value / 100; });
$('tilt').addEventListener('input', (e) => { state.tilt = +e.target.value; });
$('center').addEventListener('click', () => {
  state.manualPos = null; state.size = 1; state.tilt = 0; $('size').value = 100; $('tilt').value = 0;
});

// drag the mask in manual mode
function toCanvas(ev) {
  const rect = out.getBoundingClientRect();
  const s = Math.max(rect.width / out.width, rect.height / out.height);
  const ox = (rect.width - out.width * s) / 2, oy = (rect.height - out.height * s) / 2;
  let x = (ev.clientX - rect.left - ox) / s; const y = (ev.clientY - rect.top - oy) / s;
  if (state.mode === 'camera' && state.facing === 'user') x = out.width - x;
  return { x, y };
}
let dragging = false;
out.addEventListener('pointerdown', (e) => {
  if (state.mode === 'idle') return;
  if (!state.manual && state.face) return; // tracking is working; drag only in manual mode
  if (!state.manual) { state.manual = true; $('manual').checked = true; }
  dragging = true; out.setPointerCapture(e.pointerId); state.manualPos = toCanvas(e);
});
out.addEventListener('pointermove', (e) => { if (dragging) state.manualPos = toCanvas(e); });
out.addEventListener('pointerup', () => { dragging = false; });
out.addEventListener('pointercancel', () => { dragging = false; });

// pause the camera when the page is hidden; iOS kills the stream anyway
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopCamera(); if (state.mode === 'camera') { state.mode = 'idle'; $('overlay').classList.remove('hidden'); $('snap').disabled = true; } }
});
