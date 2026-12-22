# Five by Five

A small, installable 5x5 barbell workout tracker with a rest timer. It works fully offline and keeps all data on your phone.

## Run

Needs Node.js 22.12 or newer.

```
npm install
npm run dev
```

To try the installable, offline version, build it and serve the result:

```
npm run build
npm run preview
```

Browsers only allow installing and offline use over HTTPS or on `localhost`.

## Deploy to GitHub Pages

1. In the GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds and deploys every push.

The app is live at https://shockwave3301.github.io/FiveByFive/.

### Base path

GitHub Pages serves the app from `/<repo>/`, not from `/`. `base: './'` in `vite.config.ts` makes every path relative, so this works for any repository name with nothing to change. If you would rather use a fixed path, set `base: '/<repo>/'` there, with both slashes.

## Install on Android

Open the address in Chrome, then choose **⋮ → Add to Home screen → Install**. After the first visit it opens without a connection. A new version is downloaded in the background and appears the next time you open the app.

The screen stays on from your first tap in a workout until you finish it, as long as the app is in front. Battery saver may override this.

## Your data

Everything is in this browser's `localStorage`, so clearing the browser's data erases it. Use **History → Export** now and then to keep a copy, and **Import** to restore it.

## Code

- `src/program.ts`: exercises, progression and warm-up rules
- `src/storage.ts`: saved data and its validation
- `src/App.tsx`, `src/Workout.tsx`, `src/History.tsx`, `src/ui.tsx`: the interface
