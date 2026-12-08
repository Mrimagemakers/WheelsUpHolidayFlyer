# Wheels Up · Holiday in the Sky

Live site: https://mrimagemakers.github.io/WheelsUpHolidayFlyer/

- **Holiday in the Sky** (`index.html`): the original Three.js holiday scene, with the Meshy jet, four crew figures, runway, trees, banner, snow, lights and music.
  - **iPhone/iPad:** "Start AR" opens `assets/holiday-sky-v3.usdz` in Apple AR Quick Look (iOS has no WebXR). It's the same celebration (about 1.2 m across) with falling snow, twinkling lights, swaying crew and music. The "simple version" link opens `assets/holiday-sky-v2.usdz` (no animation or music) as a fallback.
  - **Android:** after placing, drag to move, pinch to resize, twist to rotate.
  - Android AR is WebXR; VR works in headset browsers.
- **Holiday Face Studio** (`masks/`): Santa, Rudolph and Frosty masks, 5 frames, 5 backgrounds, and photo download/share. Works in iPhone Safari.

If the 3D scene changes, re-export the USDZ files so iPhone AR matches.

Credits: "Wheels Up at Sunset" Meshy model (CC BY 4.0); crew generated with Meshy. Music: Kevin MacLeod, CC BY 3.0; U.S. Army Chorus, public domain in the U.S. Libraries: Three.js (MIT), MediaPipe Tasks Vision (Apache 2.0).
