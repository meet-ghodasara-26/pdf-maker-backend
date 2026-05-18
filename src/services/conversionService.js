import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import sharp from 'sharp';
import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import AdmZip from 'adm-zip';
import { getGeneratedPath, getExtension } from '../utils/fileUtils.js';

/**
 * Master conversion router
 */
export const convertToPdf = async (filePath, originalName) => {
  const ext = getExtension(originalName);
  const outputName = `${uuidv4()}.pdf`;
  const outputPath = getGeneratedPath(outputName);

  switch (ext) {
    case '.jpg': case '.jpeg': case '.png': case '.webp': case '.gif': case '.bmp':
      await convertImageToPdf(filePath, outputPath); break;
    case '.txt': case '.csv':
      await convertTextToPdf(filePath, outputPath, originalName); break;
    case '.html': case '.htm':
      await convertHtmlToPdf(filePath, outputPath, originalName); break;
    case '.xlsx': case '.xls':
      await convertExcelToPdf(filePath, outputPath, originalName); break;
    case '.docx': case '.doc':
      await convertDocxToPdf(filePath, outputPath, originalName); break;
    case '.pptx': case '.ppt':
      await convertPptxToPdf(filePath, outputPath, originalName); break;
    default:
      throw new Error(`Unsupported file extension: ${ext}`);
  }
  return outputPath;
};

/* IMAGE → PDF */
const convertImageToPdf = async (inputPath, outputPath) => {
  const imgBuffer = await sharp(inputPath).png().toBuffer();
  const metadata = await sharp(inputPath).metadata();
  const imgW = metadata.width || 800, imgH = metadata.height || 600;
  const pageW = 595, pageH = 842, margin = 40;
  const scale = Math.min((pageW - margin * 2) / imgW, (pageH - margin * 2) / imgH, 1);
  const drawW = imgW * scale, drawH = imgH * scale;
  const x = (pageW - drawW) / 2, y = (pageH - drawH) / 2;
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0 });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);
    doc.rect(0, 0, pageW, pageH).fill('#1a1f5e');
    doc.image(imgBuffer, x, y, { width: drawW, height: drawH });
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
};

/* TXT / CSV → PDF */
const convertTextToPdf = async (inputPath, outputPath, originalName) => {
  const content = await fs.promises.readFile(inputPath, 'utf-8');
  const isCsv = getExtension(originalName) === '.csv';

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    doc.rect(0, 0, 595, 56).fill('#1a1f5e');
    doc.fontSize(15).font('Helvetica-Bold').fillColor('white').text(originalName, 50, 18, { align: 'center' });
    doc.y = 72;

    if (isCsv) {
      const rows = content.split('\n').filter(Boolean).map(r => r.split(',').map(c => c.trim().replace(/^"|"$/g, '')));
      const colCount = Math.max(...rows.map(r => r.length));
      const colW = Math.min(Math.floor(495 / colCount), 110);
      const rowH = 20;
      let curY = doc.y;
      rows.slice(0, 150).forEach((row, ri) => {
        if (curY + rowH > doc.page.height - 50) { doc.addPage(); curY = 50; }
        row.slice(0, colCount).forEach((cell, ci) => {
          const cx = 50 + ci * colW;
          if (ri === 0) { doc.rect(cx, curY, colW, rowH).fill('#1a1f5e'); }
          else { doc.rect(cx, curY, colW, rowH).fill(ri % 2 === 0 ? '#eef0fa' : 'white'); }
          doc.rect(cx, curY, colW, rowH).stroke('#c0c8e0');
          doc.fontSize(ri === 0 ? 8 : 7.5).font(ri === 0 ? 'Helvetica-Bold' : 'Helvetica')
            .fillColor(ri === 0 ? 'white' : '#222')
            .text(String(cell), cx + 3, curY + 5, { width: colW - 6, lineBreak: false, ellipsis: true });
        });
        curY += rowH;
      });
      doc.y = curY + 5;
    } else {
      doc.fontSize(10).font('Helvetica').fillColor('#222').text(content, { lineGap: 3 });
    }

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
};

/* HTML → PDF (tag-aware PDFKit renderer) */
const convertHtmlToPdf = async (inputPath, outputPath, originalName) => {
  const rawHtml = await fs.promises.readFile(inputPath, 'utf-8');
  const titleMatch = rawHtml.match(/<title[^>]*>(.*?)<\/title>/i);
  const docTitle = titleMatch ? titleMatch[1].trim() : originalName;

  let body = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '');

  const segments = [];
  const blockRe = /<(h[1-6]|p|li|td|th|div|pre|blockquote)([^>]*)>([\s\S]*?)<\/\1>|<(br|hr)\s*\/?>/gi;
  let match;
  while ((match = blockRe.exec(body)) !== null) {
    const tag = (match[1] || match[4] || 'p').toLowerCase();
    const inner = (match[3] || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();
    if (inner || tag === 'br' || tag === 'hr') segments.push({ tag, text: inner });
  }
  if (!segments.length) {
    const plain = rawHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    segments.push({ tag: 'p', text: plain });
  }

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 55 });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);
    doc.rect(0, 0, 595, 56).fill('#1a1f5e');
    doc.fontSize(14).font('Helvetica-Bold').fillColor('white').text(docTitle, 55, 18);
    doc.y = 72;

    segments.forEach(({ tag, text }) => {
      if (!text && tag !== 'br' && tag !== 'hr') return;
      switch (tag) {
        case 'h1': doc.moveDown(0.4).fontSize(18).font('Helvetica-Bold').fillColor('#1a1f5e').text(text); doc.moveDown(0.2); break;
        case 'h2': doc.moveDown(0.3).fontSize(15).font('Helvetica-Bold').fillColor('#1a1f5e').text(text); break;
        case 'h3': case 'h4': case 'h5': case 'h6': doc.moveDown(0.2).fontSize(12).font('Helvetica-Bold').fillColor('#333').text(text); break;
        case 'li': doc.fontSize(10).font('Helvetica').fillColor('#222').text(`• ${text}`, { indent: 15, lineGap: 2 }); break;
        case 'th': doc.fontSize(9).font('Helvetica-Bold').fillColor('#1a1f5e').text(text, { lineGap: 2 }); break;
        case 'pre': doc.fontSize(8).font('Courier').fillColor('#444').text(text, { lineGap: 2 }); break;
        case 'br': doc.moveDown(0.3); break;
        case 'hr': doc.moveDown(0.3).moveTo(55, doc.y).lineTo(540, doc.y).stroke('#cccccc').moveDown(0.3); break;
        default: doc.fontSize(10).font('Helvetica').fillColor('#222').text(text, { lineGap: 3 });
      }
    });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
};

/* EXCEL → PDF */
const convertExcelToPdf = async (inputPath, outputPath, originalName) => {
  const workbook = XLSX.readFile(inputPath);
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 30, layout: 'landscape' });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    workbook.SheetNames.forEach((sheetName, si) => {
      if (si > 0) doc.addPage();
      doc.rect(0, 0, 842, 50).fill('#1a1f5e');
      doc.fontSize(13).font('Helvetica-Bold').fillColor('white').text(`${originalName} — ${sheetName}`, 30, 15, { align: 'center' });
      doc.y = 60;

      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (!rows.length) { doc.fontSize(10).font('Helvetica').fillColor('#888').text('(Empty sheet)', 30, 70); return; }

      const colCount = Math.max(...rows.map(r => r.length));
      const colWidth = Math.min(Math.floor(782 / colCount), 130);
      const rowHeight = 20;
      let curY = doc.y;

      rows.slice(0, 200).forEach((row, ri) => {
        if (curY + rowHeight > doc.page.height - 40) { doc.addPage(); curY = 30; }
        row.slice(0, colCount).forEach((cell, ci) => {
          const cx = 30 + ci * colWidth;
          if (ri === 0) { doc.rect(cx, curY, colWidth, rowHeight).fill('#2d4a9e'); }
          else { doc.rect(cx, curY, colWidth, rowHeight).fill(ri % 2 === 0 ? '#eef0fa' : 'white'); }
          doc.rect(cx, curY, colWidth, rowHeight).stroke('#c0c8e0');
          doc.fontSize(ri === 0 ? 8 : 7.5).font(ri === 0 ? 'Helvetica-Bold' : 'Helvetica')
            .fillColor(ri === 0 ? 'white' : '#222')
            .text(String(cell ?? ''), cx + 3, curY + 5, { width: colWidth - 6, lineBreak: false, ellipsis: true });
        });
        curY += rowHeight;
      });
      doc.y = curY + 5;
    });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
};

/* DOCX → PDF */
const convertDocxToPdf = async (inputPath, outputPath, originalName) => {
  const result = await mammoth.extractRawText({ path: inputPath });
  const text = result.value || '(No text content found)';
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 60 });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);
    doc.rect(0, 0, 595, 60).fill('#1a1f5e');
    doc.fontSize(16).font('Helvetica-Bold').fillColor('white')
      .text(originalName.replace(/\.(docx|doc)$/i, ''), 60, 20, { align: 'center' });
    doc.y = 80;
    text.split('\n').forEach(line => {
      const t = line.trim();
      if (!t) { doc.moveDown(0.3); return; }
      const isH = t.length < 80 && t === t.toUpperCase() && t.length > 3;
      if (isH) {
        doc.moveDown(0.4).fontSize(12).font('Helvetica-Bold').fillColor('#1a1f5e').text(t);
        doc.moveDown(0.2);
      } else {
        doc.fontSize(10).font('Helvetica').fillColor('#222').text(t, { lineGap: 2 });
      }
    });
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
};

/* PPTX → PDF */
const convertPptxToPdf = async (inputPath, outputPath, originalName) => {
  let slideTexts = [];
  try {
    const zip = new AdmZip(inputPath);
    slideTexts = zip.getEntries()
      .filter(e => e.entryName.match(/ppt\/slides\/slide\d+\.xml$/))
      .sort((a, b) => parseInt(a.entryName.match(/slide(\d+)/)?.[1]) - parseInt(b.entryName.match(/slide(\d+)/)?.[1]))
      .map((entry, i) => {
        const xml = entry.getData().toString('utf-8');
        const text = [...xml.matchAll(/<a:t[^>]*>(.*?)<\/a:t>/g)]
          .map(m => m[1]).join(' ')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
        return { slide: i + 1, text };
      });
  } catch (e) {
    slideTexts = [{ slide: 1, text: `Could not extract PPTX content: ${e.message}` }];
  }

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    // Cover
    doc.rect(0, 0, 595, 842).fill('#f5f6fa');
    doc.rect(0, 280, 595, 200).fill('#1a1f5e');
    doc.fontSize(24).font('Helvetica-Bold').fillColor('white')
      .text(originalName.replace(/\.(pptx|ppt)$/i, ''), 50, 320, { align: 'center' });
    doc.fontSize(13).font('Helvetica').fillColor('rgba(255,255,255,0.7)')
      .text(`${slideTexts.length} slide${slideTexts.length !== 1 ? 's' : ''}`, { align: 'center' });

    slideTexts.forEach(({ slide, text }) => {
      doc.addPage();
      doc.rect(0, 0, 595, 55).fill('#1a1f5e');
      doc.rect(0, 55, 595, 4).fill('#4a6cf7');
      doc.fontSize(14).font('Helvetica-Bold').fillColor('white').text(`Slide ${slide}`, 50, 16);
      if (text) {
        doc.fontSize(11).font('Helvetica').fillColor('#222').text(text, 50, 75, { width: 495, lineGap: 5 });
      } else {
        doc.fontSize(10).font('Helvetica-Oblique').fillColor('#aaa').text('(No text content on this slide)', 50, 80);
      }
    });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
};
