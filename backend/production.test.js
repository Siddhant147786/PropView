// Build frontend/dist before running this production-mode smoke test.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

test("production serves the built app and protects API configuration", async t => {
  const db = "propview_smoke_" + randomUUID();
  const origin = "https://propview.example";
  Object.assign(process.env, {
    NODE_ENV: "production", PORT: "0", RENDER_EXTERNAL_URL: origin,
    GOOGLE_CLIENT_ID: "test", GOOGLE_CLIENT_SECRET: "test",
    MONGODB_URI: "mongodb://127.0.0.1:27017/" + db, JWT_SECRET: randomUUID(),
  });
  delete process.env.FRONTEND_URL;
  delete process.env.GOOGLE_REDIRECT_URI;
  const { server } = await import("./server.js");
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  if (!server.listening) await new Promise(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const html = await (await fetch(base)).text();
  const auth = await fetch(base + "/api/auth/google", { redirect: "manual" });
  assert.equal(new URL(auth.headers.get("location")).searchParams.get("redirect_uri"), origin + "/api/auth/google/callback");
  assert.match(html, /PropView/);
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)];
  assert.ok(assets.length >= 2);
  for (const [, path] of assets) assert.equal((await fetch(base + path)).status, 200);
  for (const path of ["/.env", "/backend/.env", "/server.js", "/api/images/notes.txt"]) {
    assert.equal((await fetch(base + path)).status, 404);
  }
  const options = {
    method: "POST", headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ username: "demo", password: randomUUID() }),
  };
  assert.equal((await fetch(base + "/api/auth/register", options)).status, 201);
  const login = await fetch(base + "/api/auth/login", options);
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie");
  for (const flag of ["Secure", "HttpOnly", "SameSite=Lax"]) assert.ok(cookie.includes(flag));
  const me = await fetch(base + "/api/auth/me", { headers: { cookie: cookie.split(";")[0] } });
  assert.equal((await me.json()).user.username, "demo");
});
