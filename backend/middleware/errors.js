import multer from "multer";
export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.http_code === 403 || error.http_code === 401) {
    return res.status(502).json({ message: "Photo storage denied access. Check Cloudinary folder permissions." });
  }
  if (error.status === 404) return res.status(404).json({ message: "File not found." });
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message: error.message });
  }
  if (error.name === "VersionError") return res.status(409).json({ message: "Listing changed. Refresh and retry." });
  if (error.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid JSON." });
  if (error.status === 400) return res.status(400).json({ message: error.message });
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({ message: "Check the required fields and their values." });
  }
  if (error.status === 413) return res.sendStatus(413);
  res.status(500).json({ message: "Server error." });
}
