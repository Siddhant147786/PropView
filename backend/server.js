import express from "express";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "./models/User.js";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";
import { randomBytes } from "node:crypto";

const app = express();
const port = process.env.PORT || 3000;
const frontend = process.env.FRONTEND_URL || "http://localhost:5173";
const cookie = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" };
app.use(cors({ origin: frontend, credentials: true }));
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (req.method !== "GET" && origin && origin !== frontend &&
      origin !== req.protocol + "://" + req.get("host")) {
    return res.status(403).json({ message: "Origin not allowed." });
  }
  next();
});
app.use(["/api/auth/register", "/api/auth/login"], rateLimit({ windowMs: 60000, limit: 20 }));

// Read JSON sent by the frontend.
app.use(express.json());
app.use(cookieParser());

// Add this function before the handler of any protected route.
async function authenticate(req, res, next) {
  const token = req.cookies.token;
  if (!token) {
    return res.status(401).json({ message: "Please log in." });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ message: "Invalid or expired token." });
  }

  // Login stores the user's MongoDB ID in the token's sub field.
  if (!mongoose.isObjectIdOrHexString(payload.sub)) {
    return res.status(401).json({ message: "Invalid user ID." });
  }

  const user = await User.findById(payload.sub).select("username");
  if (!user) {
    return res.status(401).json({ message: "Please log in again." });
  }

  req.user = user;
  next();
}

app.get("/api/health", (req, res) => {
  res.json({ message: "PropView API is running" });
});

app.post("/api/auth/register", async (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== "string" || !username.trim()) {
    return res.status(400).json({ message: "Enter a username." });
  }

  if (typeof password !== "string" || password.length < 8 || !password.trim()) {
    return res.status(400).json({ message: "Enter a password of at least 8 characters. It cannot be all spaces." });
  }

  // bcrypt only uses the first 72 bytes of a password.
  if (Buffer.byteLength(password) > 72) {
    return res.status(400).json({ message: "Password must be at most 72 bytes." });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ username, passwordHash });

    return res.status(201).json({
      message: "Account created.",
      user: { id: user._id, username: user.username },
    });
  } catch (error) {
    // MongoDB rejects duplicate usernames through the unique index.
    if (error.code === 11000) {
      return res.status(409).json({ message: "Username already taken." });
    }
    return res.status(500).json({ message: "Could not create account." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || !username.trim() ||
      typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Enter your username and password." });
  }

  try {
    // The User model hides passwordHash unless we explicitly request it.
    const user = await User.findOne({ username }).select("+passwordHash");
    if (!user?.passwordHash || Buffer.byteLength(password) > 72) {
      return res.status(401).json({ message: "Invalid username or password." });
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ message: "Invalid username or password." });
    }

    setLoginCookie(res, user);

    return res.json({
      message: "Login successful.",
      user: { id: user._id, username: user.username },
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not log in." });
  }
});

function setLoginCookie(res, user) {
  const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: "1h" });
  res.cookie("token", token, { ...cookie, maxAge: 3600000 });
}

app.get("/api/auth/me", authenticate, (req, res) => {
  res.set("Cache-Control", "no-store").json({ user: { id: req.user.id, username: req.user.username } });
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("token", cookie);
  res.json({ message: "Logged out." });
});

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = process.env;
const google = GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GOOGLE_REDIRECT_URI
  ? new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI)
  : null;

app.get("/api/auth/google", (req, res) => {
  if (!google) return res.status(503).json({ message: "Google sign-in is not configured." });
  // State ties Google's callback to this browser's login request.
  const state = randomBytes(32).toString("hex");
  res.cookie("oauthState", state, { ...cookie, maxAge: 600000 });
  res.redirect(google.generateAuthUrl({ scope: ["openid"], state }));
});

app.get("/api/auth/google/callback", async (req, res) => {
  res.clearCookie("oauthState", cookie);
  const { state, code } = req.query;
  if (!google || !state || state !== req.cookies.oauthState || typeof code !== "string") {
    return res.status(400).json({ message: "Invalid Google sign-in request." });
  }
  let googleId;
  try {
    const { tokens } = await google.getToken(code);
    const ticket = await google.verifyIdToken({ idToken: tokens.id_token, audience: GOOGLE_CLIENT_ID });
    googleId = ticket.getPayload().sub;
    if (!googleId) throw new Error("Missing Google ID");
  } catch {
    return res.status(401).json({ message: "Google sign-in failed." });
  }
  const user = await User.findOneAndUpdate({ googleId }, {
    $setOnInsert: { username: "google_" + randomBytes(8).toString("hex") },
  }, { upsert: true, returnDocument: "after" });
  setLoginCookie(res, user);
  res.redirect(frontend);
});

// Connect to MongoDB before accepting requests.
export let server;
try {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing.");
  await mongoose.connect(process.env.MONGODB_URI);
  await User.init();
  console.log("Connected to MongoDB");

  server = app.listen(port, () => {
    console.log(`PropView API listening at http://localhost:${port}`);
  });
} catch (error) {
  console.error("Server startup failed:", error.message);
  process.exit(1);
}
