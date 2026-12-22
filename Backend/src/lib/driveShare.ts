import fs from 'fs';
import path from 'path';
import { GoogleAuth } from 'google-auth-library';

let cachedAuth: GoogleAuth | null = null;
let cachedConfigKey = '';

function loadCredentials(): any | null {
  const inlineJson = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  const keyPathRaw = (process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH || '').trim();

  if (inlineJson) {
    try {
      return JSON.parse(inlineJson);
    } catch (e) {
      console.warn('[DriveShare] GOOGLE_SERVICE_ACCOUNT_JSON không hợp lệ');
      return null;
    }
  }

  const candidatePath = keyPathRaw
    ? path.isAbsolute(keyPathRaw)
      ? keyPathRaw
      : path.resolve(__dirname, '../../', keyPathRaw)
    : path.resolve(__dirname, '../../google-service-account.json');

  if (fs.existsSync(candidatePath)) {
    try {
      return JSON.parse(fs.readFileSync(candidatePath, 'utf-8'));
    } catch (e) {
      console.warn('[DriveShare] Không thể đọc file Service Account JSON:', candidatePath);
      return null;
    }
  }

  return null;
}

export function isDriveServiceAccountConfigured(): boolean {
  return Boolean(loadCredentials());
}

export async function getDriveServiceAccountToken(): Promise<string | null> {
  const creds = loadCredentials();
  if (!creds) return null;

  const configKey = `${creds.client_email || ''}:${creds.private_key_id || ''}`;
  if (!cachedAuth || cachedConfigKey !== configKey) {
    cachedAuth = new GoogleAuth({
      credentials: creds,
      scopes: ['https://www.googleapis.com/auth/drive'],
    });
    cachedConfigKey = configKey;
  }

  const client = await cachedAuth.getClient();
  const tokenResp = await client.getAccessToken();
  return tokenResp?.token || null;
}

/**
 * Tự động cấp quyền "reader" (Người xem) trên file/thư mục Google Drive cho Gmail học viên
 */
export async function grantDriveAccess(
  fileOrFolderId: string,
  email: string
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const token = await getDriveServiceAccountToken();
  if (!token) {
    return {
      ok: false,
      skipped: true,
      error: 'Chưa cấu hình Google Service Account (google-service-account.json)',
    };
  }

  try {
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileOrFolderId
    )}/permissions?sendNotificationEmail=false&supportsAllDrives=true`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'user',
        emailAddress: email.trim().toLowerCase(),
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `Drive API (${res.status}): ${text.slice(0, 180)}` };
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Lỗi kết nối Google Drive API' };
  }
}

/**
 * Tự động thu hồi quyền xem Google Drive của Gmail học viên khi Admin thu hồi khóa học
 */
export async function revokeDriveAccess(
  fileOrFolderId: string,
  email: string
): Promise<{ ok: boolean; removed: number; error?: string }> {
  const token = await getDriveServiceAccountToken();
  if (!token) {
    return { ok: false, removed: 0 };
  }

  try {
    const targetEmail = email.trim().toLowerCase();
    const listUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileOrFolderId
    )}/permissions?fields=permissions(id,emailAddress,role)&supportsAllDrives=true`;

    const listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!listRes.ok) {
      return { ok: false, removed: 0, error: `Drive API (${listRes.status})` };
    }

    const data = (await listRes.json()) as any;
    const perms = (data.permissions || []).filter(
      (p: any) => String(p.emailAddress || '').toLowerCase() === targetEmail && p.role !== 'owner'
    );

    let removed = 0;
    for (const p of perms) {
      const delUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        fileOrFolderId
      )}/permissions/${encodeURIComponent(p.id)}?supportsAllDrives=true`;
      const delRes = await fetch(delUrl, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (delRes.ok) removed++;
    }

    return { ok: true, removed };
  } catch (err: any) {
    return { ok: false, removed: 0, error: err?.message };
  }
}
