# Hollow Purple

**Feel what it's like to cast it yourself.** Your webcam watches your hands. You draw Blue, point Red, bring the two together, and let go.

![Title screen](docs/title.jpg)

Everything happens to the person in front of the camera, live:

| Stage | Your hands | What happens |
|---|---|---|
| **Blue** | Raise an open hand | The picture of your room bends inward and everything is drawn to one point |
| **Red** | Point with your index finger | Space is shoved outward |
| **Purple** | Bring your hands together | The two spiral, collapse, and become imaginary mass. Your eyes are already glowing |
| **Release** | Fold index and middle fingers, then flick them open | The frame freezes and shatters into the finale. Stay folded to build up to 200% output |

The moment you release, your final pose is captured, cut out and relit inside a ruined street. A curse charges at your back and its hand stops at Infinity. Your own eyes light up as the Six Eyes. Blue and Red collapse into Purple in front of you, it tears the street open, and the curse is hollowed out where it stands.

![Purple goes straight through](docs/finale.jpg)

## Run it

Browsers only allow cameras on `https://` or `localhost`, so opening `index.html` as a file will not work. From this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. There is no build step and nothing to install.

To put it online for free: repository **Settings → Pages → Deploy from a branch → `main` / root**.

**Best results:** a computer with a graphics card, Chrome or Edge, light on your face, and enough distance that your hands and shoulders fit in view. No webcam? Press and hold to charge, let go to fire. Holding the mouse or space bar also helps a stage along if a pose will not register.

## Audio

The voice and effects clip the finale is cut to (`sounds/clip.mp3`) was supplied by the project's author. The other sounds play underneath it and keep going for as long as you hold a pose. "Use a different audio clip" on the title screen swaps it for a file from your device, which is never uploaded.

## Privacy

The camera picture never leaves your device. Tracking runs in the browser, and there is no server. Recording is off unless you tick it, and the video stays in memory until you save it. An audio clip you add yourself is kept in your browser only.

## How it works

| File | Job |
|---|---|
| `js/hands.js` | Hand, body and iris tracking (MediaPipe), and the pose rules |
| `js/engine.js` | Runs the tracking models, in a background thread so drawing stays smooth |
| `js/carve.js`, `js/cutout.js` | Trace you in the final pose, zooming in on head, arms and hands, on your device (LiteRT) |
| `js/plate.js` | Turns each webcam frame into a mirrored cut-out with glowing irises |
| `js/stage.js` | The live part: five stages, hand fire, orbs, relighting your room |
| `js/hero.js` | Takes three photos as you cast (Blue, Red, Purple), picking the steadiest and sharpest frame of each |
| `js/finale.js` | The finale as a timeline. `CUT` holds every timing |
| `film/` | The rendered shots of the curse and the street |
| `tools/film/` | The curse, the street and the shots as code: sculpted, animated and ray traced in Blender (`bpy`) |
| `js/post.js` | Space-bending lens, shockwaves, speed lines, impact frames, bloom |
| `js/audio.js` | Plays the soundtrack in sync and lets the live sounds follow your hands |
| `js/shelf.js` | Remembers the audio clip you add, in your browser only |
| `sounds/` | The finale's soundtrack and every live sound |
| `tools/sounds.py` | Builds those from the real recordings in `tools/raw/` |
| `js/palette.js` | Every colour and name of the technique |

To change a sound, edit `tools/sounds.py` and run it (needs Python with numpy and scipy, plus ffmpeg). If you retime the finale in `CUT`, change the same numbers there too.

To preview any moment of the finale, open the browser console and run `hp.app.paused = true; hp.seek(13.3)`.

## Credits

A fan-made, unofficial project. Limitless, Blue, Red, Hollow Purple, Infinity and the Six Eyes come from ***Jujutsu Kaisen* by Gege Akutami**. The visuals are original. The main audio clip was supplied by the project's author, and the sounds around it are an original mix built from freely licensed recordings.

Rendered with [Blender](https://www.blender.org). Built with [three.js](https://threejs.org) (MIT), [MediaPipe](https://ai.google.dev/edge/mediapipe) and [LiteRT](https://ai.google.dev/edge/litert) (Apache 2.0). Licence texts are in `vendor/licenses`.

The sound effects include recordings from "Oculus Audio Pack 01" by Oculus VR, LLC ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), modified, plus public-domain recordings. Full list in [`tools/raw/CREDITS.md`](tools/raw/CREDITS.md).

**Contains bright flashes and screen shake.** "Reduce flashing" on the title screen tones them down.
