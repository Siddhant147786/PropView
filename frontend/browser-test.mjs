import { chromium } from "playwright-core";
import { createServer } from "vite";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(new URL("../backend/server.js", import.meta.url));
const mongoose = require("mongoose");
const db = "propview_ui_" + randomUUID();
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/" + db;
process.env.JWT_SECRET = randomUUID();
process.env.PORT = "0";
process.env.FRONTEND_URL = "http://127.0.0.1:5199";
process.env.VITE_ENABLE_PLACES = "false";
for (const key of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) delete process.env[key];
const { server } = await import("../backend/server.js");
if (!server.listening)
  await new Promise((resolve) => server.once("listening", resolve));
let vite, browser;
try {
  vite = await createServer({
    server: {
      port: 5199,
      host: "127.0.0.1",
      proxy: { "/api": "http://127.0.0.1:" + server.address().port },
    },
  });
  await vite.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1366, height: 1000 },
  });
  const mapsRequests = [];
  page.on("request", request => {
    if (request.url().startsWith("https://maps.googleapis.com/")) mapsRequests.push("maps");
  });
  page.setDefaultTimeout(25000);
  page.on("pageerror", (e) => console.error(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).last().click();
  await page.goto("http://127.0.0.1:5199/");
  await page
    .getByText("Sunrise Park", { exact: true })
    .waitFor({ timeout: 30000 });
  await page.screenshot({ path: "test-results/home.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await click("Whitefield");
  await page.getByText("The Courtyard", { exact: true }).waitFor();
  await click("Back to overview");
  await click("List property");
  await click("New to PropView? Create account");
  const fill = (name, text) =>
    page.locator('dialog [name="' + name + '"]').fill(text);
  await fill("username", "buyer");
  await fill("password", "test-user-123");
  await click("Create account");
  for (const [key, value] of Object.entries({
    title: "Test Flat",
    price: "2000000",
    city: "Pune",
    address: "Sample address",
    locality: "Kothrud",
  }))
    await fill(key, value);
  await page.locator('dialog input[type="file"]').setInputFiles({
    name: "broken.png", mimeType: "image/png", buffer: Buffer.from("invalid"),
  });
  await click("Publish listing");
  await page.getByText(/Listing saved. Check uploaded photos/).waitFor();
  assert.equal(await page.locator('dialog [name="title"]').inputValue(), "Test Flat");
  await click("Save changes");
  await click("Edit listing");
  await fill("title", "Changed title");
  await click("Save changes");
  await click("Close");
  await click("Search areas");
  await page.getByPlaceholder("Type a city or locality").fill("koth");
  await click("Kothrud");
  await page.getByText("Changed title", { exact: true }).waitFor();
  assert.equal(mapsRequests.length, 0);
  await click("buyer");
  await click("My properties");
  await page.getByText("Changed title").click();
  page.once("dialog", (d) => d.accept());
  await click("Delete listing");
  await page.getByText(/haven’t listed/).waitFor();
  await click("buyer");
  await click("Sign out");
  await page.getByText("Sign in", { exact: true }).waitFor();
  console.log("Browser flows passed");
} finally {
  await browser?.close();
  await vite?.close();
  server.close();
  if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
