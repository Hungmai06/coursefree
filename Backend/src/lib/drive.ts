import { detectFileType, FileCategory } from './tree';
import { getDriveServiceAccountToken } from './driveShare';

export interface ScannedDriveNode {
  tempId: string;
  driveFileId: string;
  type: 'chapter' | 'folder' | 'lesson';
  title: string;
  originalName: string;
  url: string | null;
  fileType: FileCategory | null;
  mimeType: string | null;
  fileSize: string | null;
  duration: string | null;
  durationSeconds: number;
  children?: ScannedDriveNode[];
}

export function extractDriveFolderId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch) return folderMatch[1];
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return idMatch[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

export function cleanDisplayTitle(rawName: string): string {
  // Loại bỏ phần mở rộng file khỏi tên hiển thị nhưng giữ lại tên bài sạch sẽ
  return rawName
    .replace(/\.(mp4|webm|mkv|avi|mov|m4v|mp3|wav|ogg|m4a|pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|webp|zip|rar|7z|txt)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatBytes(bytesInput?: string | number | null): string | null {
  const bytes = Number(bytesInput || 0);
  if (!bytes || Number.isNaN(bytes)) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDurationMs(msInput?: string | number | null): { text: string | null; seconds: number } {
  const ms = Number(msInput || 0);
  if (!ms || Number.isNaN(ms) || ms <= 0) return { text: null, seconds: 0 };
  const totalSec = Math.round(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    text: h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`,
    seconds: totalSec,
  };
}

export function formatTotalSeconds(totalSec: number): string | null {
  if (!totalSec || totalSec <= 0) return null;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

const naturalSort = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' });

async function listDriveFolderChildren(folderId: string, apiKey?: string): Promise<any[]> {
  const files: any[] = [];
  let pageToken = '';
  const saToken = await getDriveServiceAccountToken();

  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const fields = encodeURIComponent(
      'nextPageToken,files(id,name,mimeType,size,videoMediaMetadata(durationMillis),webViewLink)'
    );
    const keyParam = !saToken && apiKey ? `&key=${encodeURIComponent(apiKey)}` : '';
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${keyParam}${
      pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
    }`;

    const res = await fetch(url, {
      headers: saToken ? { Authorization: `Bearer ${saToken}` } : undefined,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Google Drive API (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = (await res.json()) as any;
    if (Array.isArray(data.files)) {
      files.push(...data.files);
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return files.sort(naturalSort);
}

export async function getDriveFolderName(
  folderId: string,
  apiKey?: string
): Promise<string | null> {
  try {
    const saToken = await getDriveServiceAccountToken();
    const keyParam = !saToken && apiKey ? `&key=${encodeURIComponent(apiKey)}` : '';
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      folderId
    )}?fields=id,name&supportsAllDrives=true${keyParam}`;
    const res = await fetch(url, {
      headers: saToken ? { Authorization: `Bearer ${saToken}` } : undefined,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    return data?.name ? String(data.name).trim() : null;
  } catch {
    return null;
  }
}

export async function scanDriveFolderRecursive(
  folderId: string,
  apiKey: string,
  depth = 0,
  seenDriveIds = new Set<string>()
): Promise<{
  tree: ScannedDriveNode[];
  totalLessons: number;
  totalDurationSeconds: number;
  duplicatesSkipped: number;
}> {
  if (depth > 6) {
    return { tree: [], totalLessons: 0, totalDurationSeconds: 0, duplicatesSkipped: 0 };
  }

  const children = await listDriveFolderChildren(folderId, apiKey);
  const tree: ScannedDriveNode[] = [];
  let totalLessons = 0;
  let totalDurationSeconds = 0;
  let duplicatesSkipped = 0;

  for (const item of children) {
    if (seenDriveIds.has(item.id)) {
      duplicatesSkipped++;
      continue;
    }
    seenDriveIds.add(item.id);

    const isFolder = item.mimeType === 'application/vnd.google-apps.folder';
    if (isFolder) {
      const sub = await scanDriveFolderRecursive(item.id, apiKey, depth + 1, seenDriveIds);
      if (sub.tree.length > 0) {
        tree.push({
          tempId: `drive_${item.id}`,
          driveFileId: item.id,
          type: depth === 0 ? 'chapter' : 'folder',
          title: item.name.trim(),
          originalName: item.name,
          url: null,
          fileType: null,
          mimeType: item.mimeType,
          fileSize: null,
          duration: null,
          durationSeconds: 0,
          children: sub.tree,
        });
        totalLessons += sub.totalLessons;
        totalDurationSeconds += sub.totalDurationSeconds;
        duplicatesSkipped += sub.duplicatesSkipped;
      }
    } else {
      const fileType = detectFileType(item.name, item.mimeType, item.webViewLink);
      const { text: durationText, seconds } = formatDurationMs(
        item.videoMediaMetadata?.durationMillis
      );
      tree.push({
        tempId: `drive_${item.id}`,
        driveFileId: item.id,
        type: 'lesson',
        title: cleanDisplayTitle(item.name),
        originalName: item.name,
        url: `https://drive.google.com/file/d/${item.id}/view`,
        fileType,
        mimeType: item.mimeType || null,
        fileSize: formatBytes(item.size),
        duration: durationText,
        durationSeconds: seconds,
      });
      totalLessons++;
      totalDurationSeconds += seconds;
    }
  }

  return { tree, totalLessons, totalDurationSeconds, duplicatesSkipped };
}
