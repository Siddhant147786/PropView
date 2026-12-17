import test, { after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

const db = "propview_test_" + randomUUID();
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/" + db;
process.env.JWT_SECRET = randomUUID();
process.env.PORT = "0";
process.env.GOOGLE_CLIENT_ID = "test";
process.env.GOOGLE_CLIENT_SECRET = "test";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/api/auth/google/callback";
delete process.env.OPENAI_API_KEY;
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
