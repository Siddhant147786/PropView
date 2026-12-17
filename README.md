# PropView

Use Node 24 and a running local MongoDB service. Open two terminals in this folder.

**Terminal 1 — Express API**

```powershell
cd backend
npm.cmd ci
npm.cmd start
```

On a fresh clone, create `backend/.env` from `backend/.env.example` and set a random JWT_SECRET before starting. See [backend setup and API examples](backend/README.md).

**Terminal 2 — React**

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173. Vite forwards /api requests to port 3000. If the database is empty, the UI shows illustrative Bengaluru listings. Register and publish a listing to switch to real data. Use the account menu to manage your properties. The map is a schematic illustration with clickable price labels, not a geographic map.

## Project structure

For demo data run `npm.cmd run seed` inside backend. This adds 30 fictional listings and an example owner only to the local propview_v2 database. Running it again skips existing sample IDs. The owner has a random discarded password. Register separately to create and manage your own listings.

- Mongoose models in `backend/models` describe users and properties.
- React components in `frontend/src` render the views. Start with `main.jsx` and follow requests through `api.js`.
- Express routes in `backend/routes/api.js` run middleware and delegate to the functions in `backend/controllers`.
- `backend/server.js` configures Express and starts the MongoDB connection.

## Optional integrations

- Configure the backend Google OAuth settings, then set VITE_GOOGLE_LOGIN=true in frontend/.env for the Google sign-in button.
- Area suggestions come from MongoDB through GET /api/locations. Google Places is off by default. If billing and API permissions are later configured, set VITE_ENABLE_PLACES=true and VITE_GOOGLE_MAPS_KEY in frontend/.env and rebuild.
- PropGuide requires GEMINI_API_KEY on the backend. Keep secrets out of all VITE_ variables. Restart both processes after changing environment files.

## Checks

Run `npm.cmd test` in backend. In frontend, use `npm.cmd run build` and `npm.cmd run test:browser`. Install the browser once with `npx.cmd playwright-core install chromium` if needed. The browser test starts isolated servers and a temporary local MongoDB database, then removes that database. Desktop and mobile screenshots go into frontend/test-results.

## Hosting the full app

Use a Node 24 service from the repository root. Build with `npm run build`, start with `npm start`, and check `/api/health`. Express serves the compiled React page and API on one origin. Root startup reads the host environment. Local development still uses the two commands above.

- Set NODE_ENV=production, FRONTEND_URL to the exact HTTPS origin without a trailing slash, MONGODB_URI to a hosted database, and JWT_SECRET to a new random secret. Allow database connections from your service. Local sample records are not automatically copied.
- Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET on the backend. Give the app key Folder Manager access only to the propview folder for uploads and deletion. Run backend/grant-folder.ps1 locally for this one-time grant. Keep Root credentials out of the app. With all three settings absent the app uses local files, which require a persistent UPLOAD_DIR. Existing local files still need their original disk.
- Set TRUST_PROXY_HOPS only to the verified number of trusted reverse proxies in front of the service.
- Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI and GEMINI_API_KEY privately on the server. Register the public origin and the exact HTTPS /api/auth/google/callback URL with Google OAuth.
- At build time set VITE_GOOGLE_LOGIN=true for Google login. Never put server secrets in VITE_ variables.

### Render Blueprint

Select New → Blueprint in Render and connect the PropView repository. The root render.yaml sets up one free web service and generates a fresh session secret. Fill the seven prompted settings with the matching values from backend/.env. Use the Atlas MONGODB_URI, not LOCAL_MONGODB_URI. Keep local URLs and DNS overrides out of Render. Allow the service's outbound IP ranges in Atlas Network Access. Render supplies RENDER_EXTERNAL_URL automatically.

Register the resulting public HTTPS origin and its /api/auth/google/callback URL in Google Cloud. Check /api/health, sign in, and verify a test listing and photo. Google Places billing is not needed for this configuration.
