export const TECHCOMBANK_CONFIG = {
  bankName: 'Techcombank',
  bankBin: '970407',
  accountNumber: '19077742964012',
  accountName: 'TRUONG VAN TINH',
  currencyCodeVnd: '704',
  countryCode: 'VN',
} as const;

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Standard CRC-16/CCITT-FALSE (polynomial 0x1021, init 0xFFFF) required by EMVCo & NAPAS VietQR.
 */
export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= (payload.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function sanitizeVietQrMemo(rawMemo: string): string {
  return rawMemo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
    .toUpperCase();
}

/**
 * Builds a spec-compliant NAPAS 247 / EMVCo VietQR payload string for
 * Techcombank (970407 / 19077742964012 / TRUONG VAN TINH).
 */
export function buildVietQrPayload(amountVnd: number, transferMemo: string): string {
  const cleanAmount = Math.max(0, Math.round(amountVnd));
  const cleanMemo = sanitizeVietQrMemo(transferMemo || 'ZENITH WEALTH MANDATE');

  const beneficiaryInfo =
    tlv('00', TECHCOMBANK_CONFIG.bankBin) + tlv('01', TECHCOMBANK_CONFIG.accountNumber);

  const merchantAccountInfo =
    tlv('00', 'A000000727') + tlv('01', beneficiaryInfo) + tlv('02', 'QRIBFTTA');

  const additionalData = cleanMemo ? tlv('08', cleanMemo) : '';

  const withoutCrc =
    tlv('00', '01') +
    tlv('01', cleanAmount > 0 ? '12' : '11') +
    tlv('38', merchantAccountInfo) +
    tlv('53', TECHCOMBANK_CONFIG.currencyCodeVnd) +
    (cleanAmount > 0 ? tlv('54', String(cleanAmount)) : '') +
    tlv('58', TECHCOMBANK_CONFIG.countryCode) +
    (additionalData ? tlv('62', additionalData) : '') +
    '6304';

  const crc = computeCrc16Ccitt(withoutCrc);
  return `${withoutCrc}${crc}`;
}
