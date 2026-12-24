# 印 Hand Seals

Call spheres of light with your bare hands, or open an endless sky between your fingers. Runs in the browser with a webcam. No install, no build step, and the camera picture never leaves your device.

**Live:** https://jihed-bnm.github.io/hand-seals/

## The signs

| Technique | How | What happens |
|---|---|---|
| 蒼 Blue, 赫 Red | Pinch, then open your thumb and index finger | A sphere between your fingers. Left hand is blue, right hand is red |
| 紫 Purple | Bring blue and red together | They fuse into one, with lightning |
| Throw | Swing your hand and open the palm | The sphere flies off and explodes |
| Crush | Pinch, or make a fist | The sphere is gone |
| 天鏡 Endless Sky | Make a frame with both hands, hold it, pull your hands apart | The room is replaced by a sky mirrored on still water, with you standing in it |
| Close the sky | Hold two fists for a second | Back to your room |

Spheres also work inside the sky, where the water reflects them.

To film it, open Options and press **Hide everything to film**. Tap the screen or press H to bring the buttons back.

## How it works

- **Tracking:** MediaPipe Hands and Selfie Segmentation, each in its own Web Worker so they never hold up the drawing. Browsers that can't do that fall back to running them in the page.
- **Graphics:** one WebGL 2 canvas, no libraries. The sky, the water, the portal, the spheres and the explosions are all shaders.
- **Speed:** the page times itself while loading and picks the sharpest size the device can hold, and draws at an even 55 to 72 pictures a second on fast screens.
- **Cover and signs:** the ink hands are drawn from joint angles in `js/ink.js`, so they can move between signs.

| File | What it does |
|---|---|
| `js/main.js` | The loop that ties everything together |
| `js/stage.js`, `js/shaders.js` | All drawing on the graphics canvas |
| `js/camera.js`, `js/track-worker.js` | Webcam and tracking models |
| `js/hands.js` | Turns hand points into signs |
| `js/spheres.js` | Blue, red, purple |
| `js/domain.js` | Endless Sky |
| `js/welcome.js`, `js/ink.js`, `js/ui.js` | Cover, ink hands, interface |

## Run it locally

Browsers only load modules and cameras from a server, so opening the file directly won't work:

```
python -m http.server
```

Then open http://localhost:8000.

Fonts: Reggae One and Zen Kaku Gothic New, both under the SIL Open Font License (see `fonts/`).
