import multer from "multer";
import sharp from "sharp";
import { v2 as cloudinary } from "cloudinary";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { badRequest } from "../utils/search.js";

const credentials = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
};
const useCloud = Object.values(credentials).some(Boolean);
if (useCloud) {
  if (!Object.values(credentials).every(Boolean)) throw new Error("Incomplete Cloudinary configuration");
  cloudinary.config({ ...credentials, secure: true });
}

async function savePhoto(data, id) {
  if (useCloud) {
    const result = await cloudinary.uploader.upload(
      "data:image/webp;base64," + data.toString("base64"),
      { folder: "propview", public_id: id, overwrite: false },
    );
    return result.secure_url;
  }
  const name = id + ".webp";
  await mkdir(uploadDir, { recursive: true });
  await writeFile(uploadDir + name, data, { flag: "wx" });
  return "/api/images/" + name;
}

// Store only resized WebP files, never the original upload.
export const upload = multer({ limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } });
export const uploadDir = process.env.UPLOAD_DIR
  ? resolve(process.env.UPLOAD_DIR) + sep
  : fileURLToPath(new URL("../uploads/", import.meta.url));
export async function removeFile(url) {
  if (/^\/api\/images\/[a-f0-9]{32}\.webp$/.test(url)) {
    await rm(uploadDir + url.split("/").pop(), { force: true });
    return;
  }
  const id = url.match(/\/(propview\/[a-f0-9]{32})\.webp$/)?.[1];
  if (!useCloud || !id || !url.startsWith("https://res.cloudinary.com/" + credentials.cloud_name + "/image/upload/")) {
    throw new Error("Unknown photo storage");
  }
  const { result } = await cloudinary.uploader.destroy(id, { invalidate: true });
  if (!["ok", "not found"].includes(result)) throw new Error("Could not remove photo");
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
  const url = await savePhoto(data, randomBytes(16).toString("hex"));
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
  const url = req.property.images.find(value => value.split("/").pop() === req.params.name);
  if (!url) return res.sendStatus(404);
  await removeFile(url);
  req.property.images.pull(url);
  await req.property.save();
  res.sendStatus(204);
}

