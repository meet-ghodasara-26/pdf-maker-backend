import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import sanitize from 'sanitize-filename';
import { fileURLToPath } from 'url';
import { config } from '../config/config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..', '..');

// Storage engine: save to uploads/ with unique name
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(ROOT_DIR, config.uploadDir));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = sanitize(path.basename(file.originalname, ext));
    const uniqueName = `${uuidv4()}-${safeName}${ext}`;
    cb(null, uniqueName);
  },
});

// MIME type validation
const fileFilter = (req, file, cb) => {
  if (config.allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype}. Allowed types: images, DOCX, XLSX, PPTX, TXT, HTML, CSV.`), false);
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: config.maxFileSize },
});

// Multer error handler middleware
export const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        message: `File too large. Maximum allowed size is ${config.maxFileSize / 1024 / 1024}MB.`,
      });
    }
    return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
  }
  if (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
  next();
};
