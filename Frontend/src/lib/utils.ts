import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSeconds(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hours = Math.floor(mins / 60);
  const remainingMins = mins % 60;

  if (hours > 0) {
    return `${hours}:${remainingMins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function parseDurationToSeconds(durationStr?: string | null): number {
  if (!durationStr) return 0;
  const parts = durationStr.split(':').map((p) => parseInt(p, 10));
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}


export function formatVnd(amount?: number | null): string {
  const num = Number(amount || 0);
  if (num <= 0) return 'Miễn phí';
  return `${num.toLocaleString('vi-VN')}đ`;
}

export function calcDiscountPercent(price?: number | null, originalPrice?: number | null): number {
  const p = Number(price || 0);
  const o = Number(originalPrice || 0);
  if (o > p && p > 0) {
    return Math.round(((o - p) / o) * 100);
  }
  return 0;
}

export function buildAdminContactUrl(
  rawBaseUrl: string,
  itemTitle: string,
  priceText?: string,
  userEmail?: string
): { url: string; message: string } {
  const message = `Chào Admin, mình muốn mở khóa: "${itemTitle}"${
    priceText ? ` (${priceText})` : ''
  }.${userEmail ? ` Email của mình là: ${userEmail}` : ''}`;

  const clean = (rawBaseUrl || '').trim();
  if (!clean) return { url: '', message };

  const encoded = encodeURIComponent(message);
  let targetUrl = clean;

  // Tự động chuyển link Facebook Page -> Messenger m.me kèm sẵn nội dung tin nhắn
  const fbProfileMatch = clean.match(/facebook\.com\/profile\.php\?id=(\d+)/i);
  const fbPageMatch = clean.match(/facebook\.com\/([a-zA-Z0-9._-]+)\/?(\?.*)?$/i);

  if (fbProfileMatch) {
    targetUrl = `https://m.me/${fbProfileMatch[1]}?text=${encoded}`;
  } else if (fbPageMatch && !['groups', 'share', 'watch', 'events'].includes(fbPageMatch[1].toLowerCase())) {
    targetUrl = `https://m.me/${fbPageMatch[1]}?text=${encoded}`;
  } else if (/m\.me\//i.test(clean) || /t\.me\//i.test(clean)) {
    targetUrl = `${clean}${clean.includes('?') ? '&' : '?'}text=${encoded}`;
  }

  return { url: targetUrl, message };
}

export function openAdminContactMessage(
  rawBaseUrl: string,
  itemTitle: string,
  priceText?: string,
  userEmail?: string,
  onMissingUrl?: (message: string) => void
): boolean {
  const { url, message } = buildAdminContactUrl(rawBaseUrl, itemTitle, priceText, userEmail);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(message).catch(() => {});
    }
  } catch {}

  if (!url) {
    onMissingUrl?.(
      `Admin chưa cấu hình Link Page liên hệ. Nội dung nhắn tin đã được copy sẵn:\n\n${message}`
    );
    return false;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
