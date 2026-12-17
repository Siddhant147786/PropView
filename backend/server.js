import express from "express";
import dns from "node:dns";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import User from "./models/User.js";
import cors from "cors";
import api from "./routes/api.js";
import { handleError } from "./middleware/errors.js";

const app = express();
const port = process.env.PORT || 3000;
const frontend = process.env.FRONTEND_URL || "http://localhost:5173";
const production = process.env.NODE_ENV === "production";
if (production) {
  if (!frontend.startsWith("https://") || new URL(frontend).origin !== frontend) {
    throw new Error("Set FRONTEND_URL to the public HTTPS origin without a trailing slash.");
  }
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
    throw new Error("Set a random production JWT_SECRET of at least 32 bytes.");
  }
}
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("X-Frame-Options", "DENY");
  next();
});
if (process.env.TRUST_PROXY_HOPS) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
}
app.use(cors({ origin: frontend, credentials: true }));
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (req.method !== "GET" && origin && origin !== frontend &&
      (production || origin !== req.protocol + "://" + req.get("host"))) {
    return res.status(403).json({ message: "Origin not allowed." });
  }
  next();
});
// Read JSON sent by the frontend.
app.use(express.json());
app.use(cookieParser());
app.use("/api", api);
if (production) {
  const dist = fileURLToPath(new URL("../frontend/dist/", import.meta.url));
  app.use(express.static(dist, { index: "index.html" }));
}
app.use((req, res) => res.status(404).json({ message: "Route not found." }));
app.use(handleError);

// Connect to MongoDB before accepting requests.
export let server;
try {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing.");
  // Optional process-local resolver for networks that block MongoDB SRV lookups.
  if (process.env.MONGODB_URI?.startsWith("mongodb+srv://") && process.env.MONGODB_DNS_SERVER) {
    dns.setServers([process.env.MONGODB_DNS_SERVER]);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  await User.init();
  console.log("Connected to MongoDB");

  server = app.listen(port, () => {
    console.log(`PropView API listening at http://localhost:${port}`);
  });
} catch (error) {
  console.error("Server startup failed:", production ? error.name : error.message);
  process.exit(1);
}
