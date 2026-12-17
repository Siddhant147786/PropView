import test, { after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

const db = "propview_test_" + randomUUID();
process.env.NODE_ENV = "test";
for (const key of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) delete process.env[key];
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/" + db;
process.env.JWT_SECRET = randomUUID();
process.env.PORT = "0";
process.env.GOOGLE_CLIENT_ID = "test";
process.env.GOOGLE_CLIENT_SECRET = "test";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/api/auth/google/callback";
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_MODEL;
const { server } = await import("./server.js");
if (!server.listening) await new Promise(resolve => server.once("listening", resolve));
const base = "http://127.0.0.1:" + server.address().port + "/api/";
after(async () => {
  server.close();
  if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

async function request(path, status, method = "GET", body, cookie = "") {
  const form = body instanceof FormData;
  const response = await fetch(base + path, {
    method, redirect: "manual", headers: form ? { cookie } : { cookie, "Content-Type": "application/json" },
    body: form ? body : JSON.stringify(body),
  });
  assert.equal(response.status, status, method + " " + path);
  return response;
}

async function account(username) {
  const body = { username, password: "sample-password" };
  await request("auth/register", 201, "POST", body);
  const login = await request("auth/login", 200, "POST", body);
  return login.headers.get("set-cookie").split(";")[0];
}

test("public file boundaries and origin checks", async () => {
  await request("images/notes.txt", 404);
  await request("images/" + "a".repeat(32) + ".webp", 404);
  const denied = await fetch(base + "auth/logout", { method: "POST", headers: { Origin: "https://unrelated.example" } });
  assert.equal(denied.status, 403);
  const response = await request("auth/login", 400, "POST", {});
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("login, current user, logout and OAuth state", async () => {
  const cookie = await account("sam");
  await request("auth/me", 401);
  await request("auth/me", 401, "GET", undefined, cookie + "bad");
  const me = await (await request("auth/me", 200, "GET", undefined, cookie)).json();
  assert.deepEqual(Object.keys(me.user).sort(), ["id", "username"]);
  assert.equal(me.user.username, "sam");
  const logout = await request("auth/logout", 200, "POST", {}, cookie);
  assert.match(logout.headers.get("set-cookie"), /^token=;/);
  const start = await request("auth/google", 302);
  assert.ok(new URL(start.headers.get("location")).searchParams.get("state"));
  await request("auth/google/callback?state=wrong&code=example", 400);
});

test("owner permissions, listing filters, neighbourhood prices and deletion", async () => {
  const owner = await account("owner");
  const other = await account("other");
  const listing = { title: "Park", price: 1000, propertyType: "Flat", bedrooms: 2, listingType: "sale",
    location: { address: "1 Main", locality: "HSR", city: "Bengaluru", latitude: 12, longitude: 77 } };
  await request("properties", 401, "POST", listing);
  await request("properties", 400, "POST", {}, owner);
  const create = await request("properties", 201, "POST", listing, owner);
  const path = "properties/" + (await create.json()).property._id;
  const locations = await request("locations?q=hsr", 200);
  assert.deepEqual((await locations.json()).locations, ["HSR"]);
  assert.deepEqual((await (await request("locations?q=.*", 200)).json()).locations, []);
  await request(path, 200);
  await request(path, 403, "PUT", { price: 1 }, other);
  await request(path, 403, "DELETE", {}, other);
  await request(path, 200, "PUT", { price: 2000 }, owner);
  await request("properties", 201, "POST", { ...listing, listingType: "rent" }, other);
  const mine = await request("properties/mine", 200, "GET", undefined, owner);
  assert.equal((await mine.json()).total, 1);
  const result = await request("properties?city=bengaluru&bedrooms=2&minPrice=1500&q=hsr&sort=priceAsc", 200);
  assert.equal((await result.json()).total, 1);
  await request("properties?minPrice=abc", 400);
  await request("properties?limit=0", 400);
  const stats = await request("neighbourhoods?city=Bengaluru", 200);
  assert.equal((await stats.json()).neighbourhoods[0].averagePrice, 2000);
  await request(path, 204, "DELETE", {}, owner);
  await request(path, 404);
});

test("validate, serve and remove listing images", async () => {
  const { default: sharp } = await import("sharp");
  const owner = await account("photos");
  const listing = { title: "House", propertyType: "House", listingType: "sale", price: 1,
    location: { address: "Example", city: "Delhi" } };
  const created = await request("properties", 201, "POST", listing, owner);
  const path = "properties/" + (await created.json()).property._id;
  function form(bytes) {
    const data = new FormData();
    data.append("image", new Blob([bytes], { type: "image/png" }), "home.png");
    return data;
  }
  await request(path + "/images", 400, "POST", form("bad"), owner);
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).png().toBuffer();
  for (const removeListing of [false, true]) {
    const upload = await request(path + "/images", 201, "POST", form(png), owner);
    const url = (await upload.json()).url.slice(5);
    assert.equal((await request(url, 200)).headers.get("content-type"), "image/webp");
    await request(removeListing ? path : path + "/" + url, 204, "DELETE", {}, owner);
    await request(url, 404);
  }
});

test("PropGuide handles missing configuration and a simulated provider response", async t => {
  const cookie = await account("guide");
  const body = { question: "What is available?", filters: { city: "Pune" } };
  await request("propguide", 401, "POST", body);
  await request("properties", 201, "POST", { title: "Sample", listingType: "rent", propertyType: "Flat",
    price: 18000, location: { address: "Private street", city: "Pune" } }, cookie);
  await request("propguide", 503, "POST", body, cookie);
  const original = global.fetch;
  let sent;
  t.mock.method(global, "fetch", (url, opts) => {
    if (url !== "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent") return original(url, opts);
    sent = opts.body;
    return Response.json({ candidates: [{ content: { parts: [{ text: "Sample" }] } }] });
  });
  process.env.GEMINI_API_KEY = "fake";
  const reply = await request("propguide", 200, "POST", body, cookie);
  assert.equal((await reply.json()).answer, "Sample");
  assert.doesNotMatch(sent, /Private street|passwordHash|owner/);
  delete process.env.GEMINI_API_KEY;
});

test("simulated Google callback creates one account across two logins", async t => {
  const { OAuth2Client } = await import("google-auth-library");
  t.mock.method(OAuth2Client.prototype, "getToken", async () => ({ tokens: { id_token: "fake" } }));
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({ getPayload: () => ({ sub: "test-google" }) }));
  const ids = new Set();
  for (let i = 0; i < 2; i++) {
    const start = await request("auth/google", 302);
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    const callback = await request("auth/google/callback?state=" + state + "&code=test", 302, "GET", undefined, "oauthState=" + state);
    const token = callback.headers.getSetCookie().find(item => item.startsWith("token=")).split(";")[0];
    const me = await request("auth/me", 200, "GET", undefined, token);
    ids.add((await me.json()).user.id);
  }
  assert.equal(ids.size, 1);
});
