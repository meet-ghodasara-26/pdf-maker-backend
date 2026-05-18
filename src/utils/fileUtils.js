import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { config } from "../config/config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, "..", "..");

/**
 * Ensure required directories exist on startup
 */
export const ensureDirectories = () => {
  const dirs = [
    path.join(ROOT_DIR, config.uploadDir),
    path.join(ROOT_DIR, config.generatedDir),
  ];
  dirs.forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`📁 Created directory: ${dir}`);
    }
  });
};

/**
 * Safely delete a file (async, no throw)
 */
export const safeDeleteFile = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
    console.log(`🗑️  Deleted file: ${filePath}`);
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.warn(`⚠️  Could not delete file: ${filePath}`, err.message);
    }
  }
};

/**
 * Get absolute path for uploads directory
 */
export const getUploadPath = (filename) => {
  return path.join(ROOT_DIR, config.uploadDir, filename);
};

/**
 * Get absolute path for generated PDFs directory
 */
export const getGeneratedPath = (filename) => {
  return path.join(ROOT_DIR, config.generatedDir, filename);
};

/**
 * Get file extension from filename (lowercase)
 */
export const getExtension = (filename) => {
  return path.extname(filename).toLowerCase();
};

/**
 * Format bytes to human-readable size
 */
export const formatFileSize = (bytes) => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};
