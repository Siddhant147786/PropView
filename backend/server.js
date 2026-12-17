import express from "express";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import User from "./models/User.js";
import cors from "cors";
import api from "./routes/api.js";
import { handleError } from "./middleware/errors.js";

const app = express();
const port = process.env.PORT || 3000;
const frontend = process.env.FRONTEND_URL || "http://localhost:5173";
app.use(cors({ origin: frontend, credentials: true }));
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (req.method !== "GET" && origin && origin !== frontend &&
      origin !== req.protocol + "://" + req.get("host")) {
    return res.status(403).json({ message: "Origin not allowed." });
  }
  next();
});
// Read JSON sent by the frontend.
app.use(express.json());
app.use(cookieParser());
app.use("/api", api);
app.use((req, res) => res.status(404).json({ message: "Route not found." }));
app.use(handleError);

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
