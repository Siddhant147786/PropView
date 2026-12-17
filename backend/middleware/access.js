import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Property from "../models/Property.js";
export async function authenticate(req, res, next) {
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

export function validateId(req, res, next, id) {
  if (!mongoose.isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid property ID." });
  next();
}

export async function ownedProperty(req, res, next) {
  const property = await Property.findById(req.params.id);
  if (!property) return res.status(404).json({ message: "Property not found." });
  if (!property.owner.equals(req.user._id)) return res.status(403).json({ message: "Only the owner can change this listing." });
  req.property = property;
  next();
}
