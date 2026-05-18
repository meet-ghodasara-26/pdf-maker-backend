import express from 'express';
import { upload, handleMulterError } from '../middlewares/uploadMiddleware.js';
import { convertSingle, convertMultiple } from '../controllers/pdfController.js';

const router = express.Router();

/**
 * POST /api/pdf/convert
 * Single file → PDF
 */
router.post(
  '/convert',
  (req, res, next) => upload.single('file')(req, res, (err) => handleMulterError(err, req, res, next)),
  convertSingle
);

/**
 * POST /api/pdf/convert-multiple
 * Multiple files (up to 10) → ZIP of PDFs
 */
router.post(
  '/convert-multiple',
  (req, res, next) => upload.array('files', 10)(req, res, (err) => handleMulterError(err, req, res, next)),
  convertMultiple
);

/**
 * GET /api/pdf/supported-formats
 * Returns list of supported input formats
 */
router.get('/supported-formats', (req, res) => {
  res.json({
    success: true,
    formats: [
      { ext: '.jpg, .jpeg, .png, .webp, .gif, .bmp', label: 'Images', icon: '🖼️' },
      { ext: '.docx, .doc',  label: 'Word Documents',      icon: '📝' },
      { ext: '.xlsx, .xls',  label: 'Excel Spreadsheets',  icon: '📊' },
      { ext: '.pptx, .ppt',  label: 'PowerPoint Slides',   icon: '📑' },
      { ext: '.txt, .csv',   label: 'Text / CSV',          icon: '📃' },
      { ext: '.html, .htm',  label: 'HTML Files',          icon: '🌐' },
    ],
    maxFileSizeMB: 50,
    maxFilesPerBatch: 10,
  });
});

export default router;
