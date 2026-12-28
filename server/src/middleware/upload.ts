import path from 'node:path';
import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';

const DOC_EXTS = new Set(['.pdf', '.txt', '.docx', '.csv']);
const IMG_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const IMG_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export function sanitizeFilename(name: string): string {
  return path.basename(String(name || 'file')).replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'file';
}

export function verifyMagicBytes(buf: Buffer, mime: string): boolean {
  if (!buf || buf.length < 4) return false;
  if (mime === 'image/png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/gif') return buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46;
  if (mime === 'image/webp') return buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  if (mime === 'application/pdf') return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return buf[0] === 0x50 && buf[1] === 0x4b;
  if (mime === 'text/plain' || mime === 'text/csv') return !buf.subarray(0, Math.min(buf.length, 4096)).includes(0x00);
  return true;
}

export const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxFileSizeMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!DOC_EXTS.has(ext)) return cb(new Error('Only PDF, TXT, DOCX, and CSV files are allowed.'));
    cb(null, true);
  },
});

export const imgUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxImageSizeMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!IMG_EXTS.has(ext) || !IMG_MIMES.has(file.mimetype)) return cb(new Error('Only PNG, JPEG, WEBP, and GIF images are allowed.'));
    cb(null, true);
  },
});

export function handleUploadError(err: any, _req: Request, res: Response, next: NextFunction) {
  if (!err) return next();
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File exceeds allowed size limit.' });
  }
  return res.status(400).json({ error: err.message || 'Invalid file upload.' });
}
