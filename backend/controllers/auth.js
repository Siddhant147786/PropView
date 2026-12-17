import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { OAuth2Client } from "google-auth-library";
import { randomBytes } from "node:crypto";
const frontend = process.env.FRONTEND_URL || "http://localhost:5173";
const cookie = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" };
export async function register(req, res) {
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
}

export async function login(req, res) {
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
}

function setLoginCookie(res, user) {
  const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: "1h" });
  res.cookie("token", token, { ...cookie, maxAge: 3600000 });
}

export function me(req, res) {
  res.set("Cache-Control", "no-store").json({ user: { id: req.user.id, username: req.user.username } });
}

export function logout(req, res) {
  res.clearCookie("token", cookie);
  res.json({ message: "Logged out." });
}

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = process.env;
const google = GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GOOGLE_REDIRECT_URI
  ? new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI)
  : null;

export function googleLogin(req, res) {
  if (!google) return res.status(503).json({ message: "Google sign-in is not configured." });
  // State ties Google's callback to this browser's login request.
  const state = randomBytes(32).toString("hex");
  res.cookie("oauthState", state, { ...cookie, maxAge: 600000 });
  res.redirect(google.generateAuthUrl({ scope: ["openid"], state }));
}

export async function googleCallback(req, res) {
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
}

