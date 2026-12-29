# 12 O'Clock

A 3D bikelife game that runs in the browser. Hold wheelies, squeeze through traffic, outrun the cops, and build your bike. It works on phones and computers, and it plays offline once it has loaded.

## Put it online with GitHub Pages

1. Make a new **public** repository on GitHub.
2. Tap **Add file**, then **Upload files**. Upload these files to the top level of the repo (not inside a folder): `index.html`, `manifest.json`, `sw.js`, `icon.png`, `README.md`.
3. Open **Settings**, then **Pages**. Under **Branch** pick `main` and `/ (root)`, then **Save**.
4. Wait a minute or two. Your game is at `https://YOUR-NAME.github.io/YOUR-REPO/`.

## Add it to your home screen

- **iPhone:** open the link in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open the link in Chrome, tap the menu, then **Add to Home screen** or **Install app**.

## Controls

| | Phone | Keyboard |
|---|---|---|
| Steer | Slide your left thumb | Left / Right or A / D |
| Gas | Gas | Up or W |
| Brake | Brake | Down or S |
| Pull the front up | Wheelie | Space |
| Trick (while up) | Trick | E |
| Pause | Pause button | P or Esc |

## Change the code

`index.html` is the built game. The readable code is in `src/` (in the zip).

```
npm install
node build.mjs
```

- `src/main.js`: wheelie physics, chase rules, scoring, garage, camera
- `src/cars.js`: car physics, police and traffic drivers
- `src/world.js`: the city
- `src/models.js`: bikes, rider, cars. Bike prices and stats are in `BIKES`
- `src/audio.js`: sound
- `src/page.html`: screens and buttons

Made with [three.js](https://threejs.org) (MIT) and the Barlow Condensed font (OFL).
