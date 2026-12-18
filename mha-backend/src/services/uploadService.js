import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import env from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

function cleanEnvVal(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '');
}

function getCloudinaryCredentials() {
  const url = cleanEnvVal(process.env.CLOUDINARY_URL);
  if (url.startsWith('cloudinary://')) {
    try {
      const parsed = new URL(url);
      if (parsed.username && parsed.password && parsed.hostname) {
        return {
          cloudName: decodeURIComponent(parsed.hostname),
          apiKey: decodeURIComponent(parsed.username),
          apiSecret: decodeURIComponent(parsed.password),
        };
      }
    } catch {
      // Fall back to individual env vars
    }
  }
  return {
    cloudName: cleanEnvVal(process.env.CLOUDINARY_CLOUD_NAME),
    apiKey: cleanEnvVal(process.env.CLOUDINARY_API_KEY),
    apiSecret: cleanEnvVal(process.env.CLOUDINARY_API_SECRET),
  };
}

async function uploadToCloudinary(file, creds) {
  const { cloudName, apiKey, apiSecret } = creds;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = cleanEnvVal(process.env.CLOUDINARY_FOLDER) || 'mha-uploads';
  const uploadPreset = cleanEnvVal(process.env.CLOUDINARY_UPLOAD_PRESET);

  const buffer = await fs.readFile(file.path);
  const form = new FormData();
  form.append(
    'file',
    new Blob([buffer], { type: file.mimetype || 'application/octet-stream' }),
    file.originalname || file.filename
  );
  form.append('folder', folder);

  if (uploadPreset) {
    form.append('upload_preset', uploadPreset);
  } else {
    const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('signature', signature);
  }

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AppError(
      `Cloudinary upload failed (${res.status}) [cloud=${cloudName}, keyLen=${apiKey.length}, secretLen=${apiSecret.length}]: ${errText.slice(0, 120)}`,
      502
    );
  }

  const data = await res.json();
  await fs.unlink(file.path).catch(() => {});
  return data.secure_url;
}

/**
 * Uploads to Cloudinary when credentials are configured (or STORAGE_PROVIDER='cloudinary'),
 * otherwise falls back to the local /uploads/ path.
 */
export async function getUploadedFileUrl(file) {
  if (!file) return null;

  const creds = getCloudinaryCredentials();
  const uploadPreset = cleanEnvVal(process.env.CLOUDINARY_UPLOAD_PRESET);
  const hasCloudinaryCreds = Boolean(
    creds.cloudName && ((creds.apiKey && creds.apiSecret) || uploadPreset)
  );

  if (hasCloudinaryCreds) {
    try {
      return await uploadToCloudinary(file, creds);
    } catch (err) {
      if (env.storageProvider === 'cloudinary') {
        throw err;
      }
      console.warn('[uploadService] Cloudinary failed, using local /uploads fallback:', err.message);
      return `/uploads/${file.filename}`;
    }
  }

  if (env.storageProvider === 'cloudinary') {
    throw new AppError(
      'Cloudinary credentials missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
      503
    );
  }

  return `/uploads/${file.filename}`;
}

function extractCloudinaryPublicId(url) {
  try {
    const parsed = new URL(url);
    const idx = parsed.pathname.indexOf('/upload/');
    if (idx === -1) return null;
    let rest = parsed.pathname.slice(idx + '/upload/'.length);
    rest = rest.replace(/^v\d+\//, '');
    rest = rest.replace(/\.[^/.]+$/, '');
    return rest ? decodeURIComponent(rest) : null;
  } catch {
    return null;
  }
}

/**
 * Deletes an uploaded image/video from Cloudinary or local /uploads/ storage.
 * Static /image/* assets are ignored; failures never block DB updates.
 */
export async function deleteUploadedFileUrl(url) {
  if (!url || typeof url !== 'string') return;
  const clean = url.trim();
  if (!clean || clean.startsWith('/image/')) return;

  if (clean.startsWith('/uploads/')) {
    const filename = path.basename(clean);
    if (filename) {
      await fs.unlink(path.resolve('uploads', filename)).catch(() => {});
    }
    return;
  }

  if (!clean.includes('res.cloudinary.com/') || !clean.includes('/upload/')) return;

  const creds = getCloudinaryCredentials();
  if (!creds.cloudName || !creds.apiKey || !creds.apiSecret) return;

  const publicId = extractCloudinaryPublicId(clean);
  if (!publicId) return;

  const resourceType = clean.includes('/video/upload/') ? 'video' : 'image';
  const timestamp = Math.floor(Date.now() / 1000);
  const signaturePayload = `public_id=${publicId}&timestamp=${timestamp}${creds.apiSecret}`;
  const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');

  const form = new FormData();
  form.append('public_id', publicId);
  form.append('api_key', creds.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);

  await fetch(`https://api.cloudinary.com/v1_1/${creds.cloudName}/${resourceType}/destroy`, {
    method: 'POST',
    body: form,
  }).catch(() => {});
}
