import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { AppError } from './errorHandler.js';

const uploadDir = path.resolve('uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const fileFilter = (_req, file, cb) => {
  const mime = String(file.mimetype || '').toLowerCase();
  const allowed = [
    'application/pdf',
    'video/mp4',
    'video/webm',
    'video/quicktime',
  ];
  if (mime.startsWith('image/') || allowed.includes(mime)) {
    cb(null, true);
  } else {
    cb(new AppError('Only image files (JPG, PNG, WebP, AVIF, etc.), MP4/WebM/MOV videos, and PDF files are allowed', 400));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 25 * 1024 * 1024 },
});
