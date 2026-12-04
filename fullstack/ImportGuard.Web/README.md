# ImportGuard.Web

Angular 21 front end for the ImportGuard full-stack build.

The app calls the Hono API at `http://localhost:5080` (see `src/app/core/config.ts`). Start the API first:

```powershell
cd ..\backend
npm install
npm start
```

Then run the dev server:

```powershell
npm install --legacy-peer-deps
npm start
```

Open `http://localhost:4200`. Production build (writes `config.js` with an empty,
same-origin API base, builds Angular, and creates the SPA `index.html`):

```powershell
npm run build:deploy
```

The repository root builds and deploys the app together with the Hono API as one
Cloudflare Worker:

```powershell
npm run build
npm run deploy
```

See the [full-stack README](../README.md) for Cloudflare deployment, configuration
and the full API surface.
