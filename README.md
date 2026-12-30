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

In the finale you are lifted out of your room and dropped onto a moonlit plain, still moving in real time and lit by your own technique. Infinity stops the first attack, your real eyes fill the screen as the Six Eyes, and Purple bores a clean hole through a colossus.

![Purple goes straight through](docs/finale.jpg)

## Run it

Browsers only allow cameras on `https://` or `localhost`, so opening `index.html` as a file will not work. From this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. There is no build step and nothing to install.

To put it online for free: repository **Settings → Pages → Deploy from a branch → `main` / root**.

**Best results:** a computer with a graphics card, Chrome or Edge, light on your face, and enough distance that your hands and shoulders fit in view. No webcam? Press and hold to charge, let go to fire. Holding the mouse or space bar also helps a stage along if a pose will not register.

## Privacy

The camera picture never leaves your device. Tracking runs in the browser, and there is no server. Recording is off unless you tick it, and the video stays in memory until you save it.

## How it works

| File | Job |
|---|---|
| `js/hands.js` | Hand, body and iris tracking (MediaPipe), and the pose rules |
| `js/plate.js` | Turns each webcam frame into a mirrored cut-out with glowing irises |
| `js/stage.js` | The live part: five stages, hand fire, orbs, relighting your room |
| `js/world.js` | The 3D world of the finale |
| `js/cutscene.js` | The finale as a timeline. `CUT` holds every timing |
| `js/post.js` | Space-bending lens, shockwaves, speed lines, impact frames, bloom |
| `js/audio.js` | All sound, synthesised live. No samples |
| `js/palette.js` | Every colour and name of the technique |

To preview any moment of the finale, open the browser console and run `hp.app.paused = true; hp.seek(13.3)`.

## Credits

A fan-made, unofficial project. Limitless, Blue, Red, Hollow Purple, Infinity and the Six Eyes come from ***Jujutsu Kaisen* by Gege Akutami**. No official artwork, footage or audio is used: every visual and sound here is original and made in code.

Built with [three.js](https://threejs.org) (MIT) and [MediaPipe](https://ai.google.dev/edge/mediapipe) (Apache 2.0). Licence texts are in `vendor/licenses`.

**Contains bright flashes and screen shake.** "Reduce flashing" on the title screen tones them down.
