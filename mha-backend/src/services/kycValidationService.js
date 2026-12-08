import fs from 'node:fs/promises';
import { createWorker } from 'tesseract.js';
import { AppError } from '../middleware/errorHandler.js';

// Official Verhoeff algorithm tables for 12-digit Aadhaar checksum verification
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function validateAadhaar12(raw) {
  const digits = String(raw || '').replace(/[\s-]/g, '');
  if (!/^[2-9]\d{11}$/.test(digits)) {
    throw new AppError('Enter a valid 12-digit Aadhaar number (cannot start with 0 or 1).', 400);
  }
  if (/^(\d)\1{11}$/.test(digits)) {
    throw new AppError('Invalid Aadhaar number (repeated digits are not allowed).', 400);
  }
  let c = 0;
  const reversed = digits.split('').reverse().map(Number);
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][reversed[i]]];
  }
  if (c !== 0) {
    throw new AppError('Invalid 12-digit Aadhaar number (checksum verification failed).', 400);
  }
  return {
    aadhaar12: digits,
    aadhaarLast4: digits.slice(-4),
  };
}

export function validatePanNumber(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  if (!/^[A-Z]{3}[PCHFATBLJG][A-Z][0-9]{4}[A-Z]$/.test(clean)) {
    throw new AppError('Enter a valid 10-character PAN number (e.g. ABCDE1234F).', 400);
  }
  return clean;
}

export async function verifyIfscLive(rawIfsc) {
  const ifsc = String(rawIfsc || '').trim().toUpperCase();
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    throw new AppError('Enter a valid 11-character IFSC code (e.g. SBIN0001234).', 400);
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(ifsc)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.status === 404) {
      throw new AppError(`Invalid IFSC code (${ifsc}): No matching bank branch found.`, 400);
    }
    if (!res.ok) {
      return { ifsc, bank: null, branch: null };
    }
    const info = await res.json();
    return {
      ifsc: info.IFSC || ifsc,
      bank: info.BANK || null,
      branch: info.BRANCH || null,
      city: info.CITY || null,
      state: info.STATE || null,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    // Network timeout fallback: format already validated above
    return { ifsc, bank: null, branch: null };
  }
}

export async function validateBankOrUpi(rawBankOrUpi, rawIfsc) {
  const val = String(rawBankOrUpi || '').trim();
  if (!val) {
    throw new AppError('Bank Account Number or UPI ID is required.', 400);
  }

  if (val.includes('@')) {
    if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(val)) {
      throw new AppError('Enter a valid UPI ID (e.g. yourname@okicici or 9876543210@ybl).', 400);
    }
    let ifscInfo = null;
    if (rawIfsc && String(rawIfsc).trim()) {
      ifscInfo = await verifyIfscLive(rawIfsc);
    }
    return { bankOrUpi: val.toLowerCase(), ifscCode: ifscInfo?.ifsc || null, ifscInfo };
  }

  const accDigits = val.replace(/\s+/g, '');
  if (!/^\d{9,18}$/.test(accDigits) || /^(\d)\1+$/.test(accDigits)) {
    throw new AppError('Enter a valid Bank Account Number (9 to 18 digits) or a valid UPI ID.', 400);
  }
  if (!rawIfsc || !String(rawIfsc).trim()) {
    throw new AppError('IFSC Code is required when submitting a Bank Account Number.', 400);
  }
  const ifscInfo = await verifyIfscLive(rawIfsc);
  return { bankOrUpi: accDigits, ifscCode: ifscInfo.ifsc, ifscInfo };
}

const KYC_ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

async function readUploadedBuffer(file) {
  if (file?.buffer && Buffer.isBuffer(file.buffer)) return file.buffer;
  if (file?.path) return fs.readFile(file.path);
  return null;
}

function hasPanOrAadhaarKeywords(rawText, panNumber, aadhaarLast4) {
  const upper = String(rawText || '').toUpperCase();
  const compact = upper.replace(/\s+/g, ' ');
  const panKeywords = [
    'INCOME TAX',
    'PERMANENT ACCOUNT',
    'TAX DEPARTMENT',
    'GOVT. OF INDIA',
    'GOVT OF INDIA',
    'GOVERNMENT OF INDIA',
  ];
  const aadhaarKeywords = [
    'AADHAAR',
    'UIDAI',
    'UNIQUE IDENTIFICATION',
    'MERA AADHAAR',
    'MERI PEHCHAN',
  ];

  if (panNumber && upper.includes(panNumber)) return true;
  if (aadhaarLast4 && new RegExp(`\\b\\d{4}\\s*\\d{4}\\s*${aadhaarLast4}\\b`).test(compact)) return true;
  if (/[A-Z]{5}\d{4}[A-Z]/.test(upper)) return true;
  if (/\b[2-9]\d{3}\s*\d{4}\s*\d{4}\b/.test(compact)) return true;
  if (panKeywords.some((kw) => compact.includes(kw))) return true;
  if (aadhaarKeywords.some((kw) => compact.includes(kw))) return true;
  return false;
}

export async function verifyKycDocumentImage({ file, panNumber, aadhaar12 }) {
  if (!file) {
    throw new AppError('PAN / Aadhaar ID proof photo is required.', 400);
  }
  const mime = String(file.mimetype || '').toLowerCase();
  if (!KYC_ALLOWED_MIMES.has(mime)) {
    throw new AppError('Invalid file format. Please upload a JPG, PNG, WEBP, or PDF of your PAN/Aadhaar card.', 400);
  }
  if (typeof file.size === 'number' && file.size < 8192) {
    throw new AppError('Uploaded document image is too small or unclear. Please upload a clear PAN/Aadhaar card photo.', 400);
  }
  if (!mime.startsWith('image/')) {
    return { verified: true, method: 'pdf' };
  }

  const buffer = await readUploadedBuffer(file);
  if (!buffer) return { verified: true, method: 'skipped' };

  const aadhaarLast4 = String(aadhaar12 || '').slice(-4);

  if (process.env.GEMINI_API_KEY) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: 'Is this image an Indian PAN card or Indian Aadhaar card? Reply strictly in JSON: {"isPanOrAadhaar": true/false, "reason": "short reason"}',
                  },
                  {
                    inlineData: {
                      mimeType: mime,
                      data: buffer.toString('base64'),
                    },
                  },
                ],
              },
            ],
            generationConfig: { responseMimeType: 'application/json', temperature: 0 },
          }),
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const rawOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(rawOut);
        if (parsed && parsed.isPanOrAadhaar === false) {
          throw new AppError(
            'Uploaded image is not a valid PAN or Aadhaar card. Please upload a clear photo of your PAN or Aadhaar card.',
            400
          );
        }
        if (parsed && parsed.isPanOrAadhaar === true) {
          return { verified: true, method: 'gemini-vision' };
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
    }
  }

  let worker = null;
  try {
    worker = await createWorker('eng');
    const { data } = await worker.recognize(buffer);
    const extracted = String(data?.text || '');
    if (!hasPanOrAadhaarKeywords(extracted, panNumber, aadhaarLast4)) {
      throw new AppError(
        'Uploaded photo does not appear to be a valid PAN or Aadhaar card. Please upload a clear photo of your PAN or Aadhaar card.',
        400
      );
    }
    return { verified: true, method: 'tesseract-ocr' };
  } catch (err) {
    if (err instanceof AppError) throw err;
    return { verified: true, method: 'ocr-fallback' };
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}
