import multer from "multer";
import sharp from "sharp";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { badRequest } from "../utils/search.js";
// Store only resized WebP files, never the original upload.
export const upload = multer({ limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } });
export const uploadDir = process.env.UPLOAD_DIR
  ? resolve(process.env.UPLOAD_DIR) + sep
  : fileURLToPath(new URL("../uploads/", import.meta.url));
export async function removeFile(url) {
  if (/^\/api\/images\/[a-f0-9]{32}\.webp$/.test(url)) {
    await rm(uploadDir + url.split("/").pop(), { force: true });
  }
}

export async function addImage(req, res) {
  if (!req.file) throw badRequest("Upload one image.");
  if (req.property.images.length >= 10) throw badRequest("Maximum 10 images.");
  const image = sharp(req.file.buffer, { limitInputPixels: 24000000 });
  let data;
  try {
    const metadata = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format)) throw new Error();
    data = await image.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp().toBuffer();
  } catch {
    throw badRequest("Use a valid JPEG, PNG or WebP up to 24 megapixels.");
  }
  const name = randomBytes(16).toString("hex") + ".webp";
  const url = "/api/images/" + name;
  await mkdir(uploadDir, { recursive: true });
  await writeFile(uploadDir + name, data, { flag: "wx" });
  try {
    req.property.images.push(url);
    await req.property.save();
  } catch (error) {
    await removeFile(url);
    throw error;
  }
  res.status(201).json({ url });
}

export async function deleteImage(req, res) {
  const url = "/api/images/" + req.params.name;
  if (!req.property.images.includes(url)) return res.sendStatus(404);
  req.property.images.pull(url);
  await req.property.save();
  await removeFile(url);
  res.sendStatus(204);
}

