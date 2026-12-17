# PropView API

Use Node.js 24 and MongoDB on localhost. Run these commands in the backend folder.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd start
```

On a fresh clone, copy `.env.example` to `.env` before starting. Set JWT_SECRET to the output of `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep that value private. Tests use a randomly named local database, remove it afterwards and simulate external services.

## Try a listing in Postman

Use `http://localhost:3000` as the base URL. Send JSON and keep cookies enabled. From React, set `credentials: "include"` on fetch calls and match FRONTEND_URL to your browser origin. Use localhost consistently.

1. POST `/api/auth/register` then POST `/api/auth/login` with the same body, e.g. `{"username":"demo","password":"example-only-822"}`. Passwords need at least 8 characters and at most 72 UTF-8 bytes.
2. GET `/api/auth/me` to check your one-hour login.
3. POST `/api/properties` with the following JSON. The server sets the owner from the cookie.

```json
{
  "title": "Garden Flat",
  "propertyType": "Apartment",
  "listingType": "sale",
  "price": 8500000,
  "bedrooms": 2,
  "areaSqFt": 1100,
  "amenities": ["Parking"],
  "location": {
    "address": "12 Example Road",
    "city": "Bengaluru",
    "locality": "HSR Layout"
  }
}
```

4. GET `/api/properties?city=Bengaluru&listingType=sale&maxPrice=9000000`. Other filters include q (literal text), locality, state, placeId, propertyType, bedrooms and minPrice. Use page=1, limit=12 (maximum 50), and sort=newest, priceAsc or priceDesc. Prices are rupees, monthly for rent. Listing details including addresses and optional owner-provided latitude and longitude are public.
5. GET `/api/neighbourhoods?city=Bengaluru&listingType=sale` for asking-price summaries and average map coordinates where available. The default is sale. Only listings with a locality contribute.
6. GET `/api/properties/mine` for your own listings. GET `/api/properties/:id` is public. Replace :id with property._id. Owners can PUT changed fields to that URL (include the complete location when changing it) or DELETE the listing.
7. POST `/api/properties/:id/images` as multipart form data with one file named image. Use JPEG, PNG or WebP up to 5 MiB and 24 megapixels. Each listing can have ten photos. The returned URL is relative to the API server. DELETE `/api/properties/:id/images/:name` with the filename from the URL. Keep backend/uploads on persistent storage.
8. POST `/api/auth/logout` clears the browser cookie. Previously copied tokens expire after one hour.

## Optional providers

For Google sign-in, register the exact GOOGLE_REDIRECT_URI from the example as a web OAuth callback. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Navigate to GET `/api/auth/google` in a browser. GET `/api/auth/google/callback` redirects to FRONTEND_URL on success. Google accounts get separate generated usernames. They are never automatically merged with password accounts.

For PropGuide, set GEMINI_API_KEY and optionally GEMINI_MODEL. Restart after editing the environment. While logged in, POST `/api/propguide` with `{"question":"Which flats fit my budget?","filters":{"city":"Bengaluru","maxPrice":9000000,"listingType":"sale"}}`. The question and selected fields from up to 20 newest matches go to the [Gemini API](https://ai.google.dev/gemini-api/docs/text-generation). Avoid personal data in questions. Free-tier requests may be used to improve Google products. Paid projects can incur charges. The client supplies structured filters separately. No chat history is stored by PropView.

GET `/api/health` checks that Express is responding. For deployment use HTTPS, NODE_ENV=production, and a same-site frontend and API for the login cookie.
