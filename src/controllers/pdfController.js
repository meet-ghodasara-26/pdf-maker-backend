import path from "path";
import { convertToPdf } from "../services/conversionService.js";
import { safeDeleteFile } from "../utils/fileUtils.js";

/**
 * POST /api/pdf/convert
 * Single file upload → PDF download
 */
export const convertSingle = async (req, res) => {
  const uploadedFile = req.file;
  let generatedPdfPath = null;

  try {
    if (!uploadedFile) {
      return res
        .status(400)
        .json({ success: false, message: "No file uploaded." });
    }

    console.log(
      `📄 Converting: ${uploadedFile.originalname} (${uploadedFile.mimetype})`,
    );

    // Convert to PDF
    generatedPdfPath = await convertToPdf(
      uploadedFile.path,
      uploadedFile.originalname,
    );

    // Build output filename
    const baseName = path.basename(
      uploadedFile.originalname,
      path.extname(uploadedFile.originalname),
    );
    const outputFilename = `${baseName}.pdf`;

    // Stream PDF back to client
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${outputFilename}"`,
    );
    res.setHeader("X-Original-Filename", uploadedFile.originalname);

    console.log({ generatedPdfPath });

    res.sendFile(generatedPdfPath, (err) => {
      if (err && !res.headersSent) {
        console.error("❌ sendFile error:", err);
      }
    });
  } catch (error) {
    console.error("❌ Conversion error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: error.message || "PDF conversion failed. Please try again.",
      });
    }
  } finally {
    // Always clean up temporary files
    setTimeout(async () => {
      await safeDeleteFile(uploadedFile?.path);
      await safeDeleteFile(generatedPdfPath);
    }, 5000); // small delay so sendFile has time to finish
  }
};

/**
 * POST /api/pdf/convert-multiple
 * Multiple files → individual PDFs → ZIP download
 */
export const convertMultiple = async (req, res) => {
  const uploadedFiles = req.files || [];
  const generatedPaths = [];

  try {
    if (!uploadedFiles.length) {
      return res
        .status(400)
        .json({ success: false, message: "No files uploaded." });
    }

    // Convert all files concurrently
    const conversions = await Promise.allSettled(
      uploadedFiles.map((file) => convertToPdf(file.path, file.originalname)),
    );

    // Collect successful conversions
    const results = conversions.map((result, i) => {
      if (result.status === "fulfilled") {
        generatedPaths.push(result.value);
        return {
          file: uploadedFiles[i].originalname,
          success: true,
          path: result.value,
        };
      } else {
        return {
          file: uploadedFiles[i].originalname,
          success: false,
          error: result.reason.message,
        };
      }
    });

    const successful = results.filter((r) => r.success);
    if (!successful.length) {
      return res
        .status(500)
        .json({ success: false, message: "All conversions failed.", results });
    }

    // If only one succeeded, send it directly
    if (successful.length === 1) {
      const baseName = path.basename(
        successful[0].file,
        path.extname(successful[0].file),
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${baseName}.pdf"`,
      );
      return res.sendFile(successful[0].path, { root: "/" });
    }

    // Multiple → ZIP
    const archiver = await import("archiver").then((m) => m.default || m);
    const archive = archiver("zip", { zlib: { level: 6 } });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="converted_pdfs.zip"',
    );

    archive.pipe(res);

    successful.forEach(({ file, path: pdfPath }) => {
      const pdfName = path.basename(file, path.extname(file)) + ".pdf";
      archive.file(pdfPath, { name: pdfName });
    });

    await archive.finalize();
  } catch (error) {
    console.error("❌ Multi-conversion error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: error.message || "Conversion failed.",
      });
    }
  } finally {
    setTimeout(async () => {
      for (const file of uploadedFiles) await safeDeleteFile(file.path);
      for (const pdfPath of generatedPaths) await safeDeleteFile(pdfPath);
    }, 8000);
  }
};
