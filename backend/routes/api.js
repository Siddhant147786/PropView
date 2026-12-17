import express from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate, validateId, ownedProperty } from "../middleware/access.js";
import * as auth from "../controllers/auth.js";
import * as listings from "../controllers/properties.js";
import { uploadDir, upload, addImage, deleteImage } from "../controllers/images.js";
import { ask } from "../controllers/guide.js";

const router = express.Router();
router.use("/auth", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const limitWrites = rateLimit({ windowMs: 60000, limit: 30, keyGenerator: req => req.user.id });
router.get("/health", (req, res) => res.json({ message: "PropView API is running" }));
router.use(["/auth/register", "/auth/login"], rateLimit({ windowMs: 60000, limit: 20 }));
router.post("/auth/register", auth.register);
router.post("/auth/login", auth.login);
router.get("/auth/me", authenticate, auth.me);
router.post("/auth/logout", auth.logout);
router.get("/auth/google", auth.googleLogin);
router.get("/auth/google/callback", auth.googleCallback);

router.param("id", validateId);
router.get("/properties", listings.listProperties);
router.get("/properties/mine", authenticate, listings.listProperties);
router.post("/properties", authenticate, limitWrites, listings.create);
router.get("/properties/:id", listings.detail);
router.put("/properties/:id", authenticate, ownedProperty, listings.update);
router.delete("/properties/:id", authenticate, ownedProperty, listings.remove);
router.get("/neighbourhoods", listings.neighbourhoods);
router.get("/locations", listings.locations);
// A mounted disk may contain other files. Only serve generated photo names.
router.get("/images/:name", (req, res) => {
  if (!/^[a-f0-9]{32}\.webp$/.test(req.params.name)) return res.sendStatus(404);
  res.sendFile(req.params.name, { root: uploadDir });
});
router.post("/properties/:id/images", authenticate, limitWrites, ownedProperty, upload.single("image"), addImage);
router.delete("/properties/:id/images/:name", authenticate, ownedProperty, deleteImage);
router.post("/propguide", authenticate, rateLimit({ windowMs: 60000, limit: 5 }), ask);

export default router;
