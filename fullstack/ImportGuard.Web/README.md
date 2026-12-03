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

Open `http://localhost:4200`. Production build:

```powershell
npm run build
```

See the [root README](../README.md) for architecture, configuration and the full API surface.
