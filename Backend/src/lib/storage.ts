import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { prisma } from './prisma';

const execFileAsync = promisify(execFile);

let cachedSharp: any = undefined;
function getSharp(): any | null {
  if (cachedSharp !== undefined) return cachedSharp;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cachedSharp = require('sharp');
  } catch (err: any) {
    console.warn('Sharp không khả dụng trên CPU này, sử dụng cwebp fallback:', err?.message || err);
    cachedSharp = null;
  }
  return cachedSharp;
}

function detectImageFromMagicBytes(buf: Buffer): { format: string; ext: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { format: 'jpeg', ext: 'jpg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: 'png', ext: 'png' };
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { format: 'webp', ext: 'webp' };
  }
  const head6 = buf.toString('ascii', 0, 6);
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return { format: 'gif', ext: 'gif' };
  }
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    return { format: 'avif', ext: 'avif' };
  }
  return null;
}

// Thư mục lưu trữ ảnh (trong Docker sẽ Bind Mount vào /app/uploads)
export const UPLOADS_ROOT = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(__dirname, '../../../uploads');

export const COURSES_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'courses');

export function ensureUploadDirs() {
  if (!fs.existsSync(COURSES_UPLOAD_DIR)) {
    fs.mkdirSync(COURSES_UPLOAD_DIR, { recursive: true });
  }
}

ensureUploadDirs();

/**
 * Xử lý ảnh từ Buffer:
 * - Xác thực ảnh hợp lệ bằng Sharp
 * - Resize tối đa 1280x720 (giữ nguyên tỷ lệ, không cắt/méo)
 * - Chuyển sang WebP chất lượng 82% (giảm thêm nếu > 150KB để tối ưu 50-150KB)
 * - Lưu trực tiếp file WebP cuối cùng với tên duy nhất, không lưu ảnh gốc dư thừa
 */
export async function processAndSaveImage(
  inputBuffer: Buffer,
  subDir = 'courses'
): Promise<{
  relativeUrl: string;
  filePath: string;
  sizeBytes: number;
  width: number;
  height: number;
}> {
  ensureUploadDirs();
  const targetDir = path.join(UPLOADS_ROOT, subDir);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const sharpLib = getSharp();

  if (sharpLib) {
    // Xác thực ảnh hợp lệ bằng Sharp
    const meta = await sharpLib(inputBuffer).metadata();
    if (!meta.format || !['jpeg', 'png', 'webp', 'gif', 'avif', 'tiff'].includes(meta.format)) {
      throw new Error('Định dạng ảnh không được hỗ trợ');
    }

    const basePipeline = () =>
      sharpLib(inputBuffer)
        .rotate()
        .resize({
          width: 1280,
          height: 720,
          fit: 'inside',
          withoutEnlargement: true,
        });

    // Lần 1: chất lượng 83% (nằm trong dải 80-85%)
    let outputBuffer = await basePipeline().webp({ quality: 83, effort: 4 }).toBuffer();

    // Nếu ảnh vẫn lớn hơn 150KB -> giảm nhẹ quality về 75% để tối ưu khoảng 50-150KB
    if (outputBuffer.length > 150 * 1024) {
      const compressed = await basePipeline().webp({ quality: 75, effort: 5 }).toBuffer();
      if (compressed.length < outputBuffer.length) {
        outputBuffer = compressed;
      }
    }

    const outMeta = await sharpLib(outputBuffer).metadata();
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.webp`;
    const filePath = path.join(targetDir, fileName);

    fs.writeFileSync(filePath, outputBuffer);

    return {
      relativeUrl: `/uploads/${subDir}/${fileName}`,
      filePath,
      sizeBytes: outputBuffer.length,
      width: outMeta.width || 0,
      height: outMeta.height || 0,
    };
  }

  // Fallback khi CPU không hỗ trợ Sharp (ví dụ x86-64-v1): xác thực magic bytes + nén bằng cwebp
  const detected = detectImageFromMagicBytes(inputBuffer);
  if (!detected) {
    throw new Error('Định dạng ảnh không được hỗ trợ');
  }

  const uniqueId = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  if (['jpeg', 'png', 'webp'].includes(detected.format)) {
    const tmpIn = path.join(os.tmpdir(), `${uniqueId}-in.${detected.ext}`);
    const tmpOut = path.join(os.tmpdir(), `${uniqueId}-out.webp`);
    try {
      fs.writeFileSync(tmpIn, inputBuffer);
      await execFileAsync('cwebp', ['-q', '82', '-m', '4', tmpIn, '-o', tmpOut]);
      const webpBuffer = fs.readFileSync(tmpOut);
      const fileName = `${uniqueId}.webp`;
      const filePath = path.join(targetDir, fileName);
      fs.writeFileSync(filePath, webpBuffer);
      return {
        relativeUrl: `/uploads/${subDir}/${fileName}`,
        filePath,
        sizeBytes: webpBuffer.length,
        width: 0,
        height: 0,
      };
    } catch (cwebpErr) {
      console.warn('cwebp fallback warning, lưu ảnh gốc đã xác thực:', cwebpErr);
    } finally {
      if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    }
  }

  const fileName = `${uniqueId}.${detected.ext}`;
  const filePath = path.join(targetDir, fileName);
  fs.writeFileSync(filePath, inputBuffer);

  return {
    relativeUrl: `/uploads/${subDir}/${fileName}`,
    filePath,
    sizeBytes: inputBuffer.length,
    width: 0,
    height: 0,
  };
}

/**
 * Kiểm tra xem ảnh nội bộ (/uploads/...) có còn được Course hoặc Combo nào khác dùng không.
 * Nếu không còn nơi nào sử dụng mới xóa file vật lý.
 */
export async function safeDeleteLocalImageIfUnused(
  relativeUrl?: string | null,
  excludeCourseId?: string,
  excludeComboId?: string
): Promise<boolean> {
  if (!relativeUrl || !relativeUrl.startsWith('/uploads/')) {
    return false;
  }

  const normalizedRel = relativeUrl.replace(/^\/uploads\//, '');
  const resolvedPath = path.resolve(UPLOADS_ROOT, normalizedRel);
  // Chống Path Traversal
  if (!resolvedPath.startsWith(UPLOADS_ROOT)) {
    return false;
  }

  const [courseRefs, comboRefs] = await Promise.all([
    prisma.course.count({
      where: {
        thumbnail: relativeUrl,
        ...(excludeCourseId ? { id: { not: excludeCourseId } } : {}),
      },
    }),
    prisma.combo.count({
      where: {
        thumbnail: relativeUrl,
        ...(excludeComboId ? { id: { not: excludeComboId } } : {}),
      },
    }),
  ]);

  if (courseRefs > 0 || comboRefs > 0) {
    return false; // Vẫn còn được sử dụng ở nơi khác -> giữ lại
  }

  if (fs.existsSync(resolvedPath)) {
    fs.unlinkSync(resolvedPath);
    return true;
  }
  return false;
}

function getFolderStatsRecursive(dirPath: string): { totalBytes: number; fileCount: number } {
  let totalBytes = 0;
  let fileCount = 0;
  if (!fs.existsSync(dirPath)) return { totalBytes: 0, fileCount: 0 };

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const sub = getFolderStatsRecursive(full);
      totalBytes += sub.totalBytes;
      fileCount += sub.fileCount;
    } else if (entry.isFile()) {
      totalBytes += fs.statSync(full).size;
      fileCount += 1;
    }
  }
  return { totalBytes, fileCount };
}

export function getStorageStats() {
  ensureUploadDirs();
  const { totalBytes: imagesBytes, fileCount: imageCount } = getFolderStatsRecursive(UPLOADS_ROOT);

  let totalDiskBytes = 0;
  let freeDiskBytes = 0;
  let usedDiskBytes = 0;
  let diskUsedPercent = 0;

  try {
    const stat = fs.statfsSync(UPLOADS_ROOT);
    totalDiskBytes = Number(stat.blocks) * Number(stat.bsize);
    freeDiskBytes = Number(stat.bavail) * Number(stat.bsize);
    usedDiskBytes = Math.max(0, totalDiskBytes - freeDiskBytes);
    diskUsedPercent =
      totalDiskBytes > 0 ? Math.round((usedDiskBytes / totalDiskBytes) * 1000) / 10 : 0;
  } catch (e) {
    console.warn('statfsSync warning:', e);
  }

  let alertLevel: 'ok' | 'warning' | 'critical' = 'ok';
  if (diskUsedPercent >= 90) alertLevel = 'critical';
  else if (diskUsedPercent >= 80) alertLevel = 'warning';

  return {
    uploadsDir: UPLOADS_ROOT,
    imageCount,
    imagesBytes,
    totalDiskBytes,
    freeDiskBytes,
    usedDiskBytes,
    diskUsedPercent,
    alertLevel,
  };
}
