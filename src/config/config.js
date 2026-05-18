import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 52428800, // 50MB
  uploadDir: process.env.UPLOAD_DIR || 'src/uploads',
  generatedDir: process.env.GENERATED_DIR || 'src/generated',

  allowedMimeTypes: [
    // Images
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/bmp',
    // Documents
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
    'application/msword', // .doc
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',       // .xlsx
    'application/vnd.ms-excel',                                                  // .xls
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',// .pptx
    'application/vnd.ms-powerpoint',                                             // .ppt
    'text/plain',   // .txt
    'text/html',    // .html
    'text/csv',     // .csv
  ],

  allowedExtensions: [
    '.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp',
    '.docx', '.doc',
    '.xlsx', '.xls',
    '.pptx', '.ppt',
    '.txt', '.html', '.htm', '.csv'
  ],
};
