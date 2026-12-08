# Wheels Up · Holiday in the Sky

Live site: https://mrimagemakers.github.io/WheelsUpHolidayFlyer/

- **Holiday in the Sky** (`index.html`): the original Three.js holiday scene, with the Meshy jet, four crew figures, runway, trees, banner, snow, lights and music.
  - **iPhone/iPad:** "Start AR" opens `assets/holiday-sky-v2.usdz` in Apple AR Quick Look. iOS has no WebXR, so this is how AR works there. The USDZ is the same celebration, exported ahead of time (about 1.2 m across, placed on a floor or table).
  - **Android:** the original WebXR AR, plus VR in headset browsers.
- **Holiday Face Studio** (`masks/`): Santa, Rudolph and Frosty masks, 5 frames, 5 backgrounds, and photo download/share. Works in iPhone Safari.

If the 3D scene changes, re-export `assets/holiday-sky-v2.usdz` so iPhone AR matches.

Credits: "Wheels Up at Sunset" Meshy model (CC BY 4.0); crew generated with Meshy. Music: Kevin MacLeod, CC BY 3.0; U.S. Army Chorus, public domain in the U.S. Libraries: Three.js (MIT), MediaPipe Tasks Vision (Apache 2.0).
