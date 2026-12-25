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

`npm test` checks the training rules and that older saved data still loads. It uses Node's built-in test runner.

Browsers only allow installing and offline use over HTTPS or on `localhost`.

## Deploy to GitHub Pages

1. In the GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` tests, builds and deploys every push. If a test fails, nothing is deployed.

The app is live at https://shockwave3301.github.io/FiveByFive/.

### Base path

GitHub Pages serves the app from `/<repo>/`, not from `/`. `base: './'` in `vite.config.ts` makes every path relative, so this works for any repository name with nothing to change. If you would rather use a fixed path, set `base: '/<repo>/'` there, with both slashes.

## Install on Android

Open the address in Chrome, then choose **⋮ → Add to Home screen → Install**. After the first visit it opens without a connection. New versions download in the background, and the app shows **Update ready** when you can switch to one.

The screen stays on from your first tap in a workout until you finish it, as long as the app is in front. Battery saver may override this.

## Your data

Everything is in this browser's `localStorage`, so clearing the browser's data erases it. The app reminds you after every 5 workouts without a backup.

- **History → Back up** opens the phone's share sheet, for example to save to Google Drive. The file is a `.txt`, because Android doesn't share `.json` files.
- **Export** saves the same data as `.json` in your downloads.
- **Import** restores either file.

## Code

- `src/program.ts`: exercises, progression and warm-up rules
- `src/storage.ts`: saved data and its validation. New fields must be optional, or data already on the phone stops loading.
- `src/backup.ts`: backing up and sharing
- `test/`: tests for the rules and for saved data
- `src/App.tsx`, `src/Workout.tsx`, `src/History.tsx`, `src/ui.tsx`: the interface
