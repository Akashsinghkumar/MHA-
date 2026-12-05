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
