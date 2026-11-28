# Folio React frontend

The active frontend for the ASP.NET Core API, using React 19, Vite, React Router, TanStack Query, and MUI. The older `../folio-client` starter is not used by this application.

## Run locally

From this directory, with dependencies installed:

```powershell
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Vite proxies `/api` to `http://localhost:5169`. To run the configured API in a separate terminal from the solution directory:

```powershell
dotnet run --project Folio.Api --launch-profile http -- --Database:SeedOnStartup=false
```

Sign-in and account data require the configured database and API. Local discovery additionally needs the Python environment, local models, and a published index. The API can start its model service in development; see the implementation documentation before changing model/index state.

## Build and check

```powershell
npm run lint
npm test
npm run build
npm run test:e2e
```

The build writes to `../Folio.Api/wwwroot`. Browser tests use installed Chrome and start a Vite preview on port 4173. Build before running browser tests. Most requests are mocked so UI actions do not change real account/catalog data.

## Current features

Catalog and free-book browsing; account registration/login/recovery; onboarding and personalized recommendations; shelves and progress; a plain-text reader with themes, page turns, annotations and dictionary lookup; book detail spreads; scene and mood discovery; timed notes and Spoiler Shield; administrator catalog, user, moderation and index screens.

The browser-local library remains at `/local-library`. Account data and browser-only reading data have different storage lifetimes. PDF/EPUB packages are installed, but the current reading route supports plain text.

## Documentation

- [Project documentation](../docs/README.md)
- [Frontend changes and review instructions](../docs/frontend-review.md)
- [Application processes and persistence](../docs/application-processes.md)
- [AI/ML models and ranking pipelines](../docs/ai-ml.md)
- [Validation results and coverage](../docs/validation.md)
