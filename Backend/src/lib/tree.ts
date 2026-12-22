export type FileCategory =
  | 'video'
  | 'audio'
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'pptx'
  | 'image'
  | 'archive'
  | 'link';

export interface HierarchyNode {
  id: string;
  courseId: string;
  parentId: string | null;
  type: 'chapter' | 'folder' | 'lesson';
  title: string;
  url?: string | null;
  driveFileId?: string | null;
  fileType?: FileCategory | string | null;
  mimeType?: string | null;
  fileSize?: string | null;
  duration?: string | null;
  isFreePreview?: boolean;
  isHidden?: boolean;
  position: number;
  children?: HierarchyNode[];
  progress?: {
    completed: boolean;
    lastPosition: number;
    isBookmarked?: boolean;
    note?: string | null;
  } | null;
}

export function detectFileType(
  title?: string | null,
  mimeType?: string | null,
  url?: string | null
): FileCategory {
  const mime = (mimeType || '').toLowerCase();
  const name = (title || '').toLowerCase();
  const link = (url || '').toLowerCase();

  if (mime.startsWith('video/') || /\.(mp4|webm|mkv|mov|avi|m4v|m3u8)(\?|$)/i.test(name) || /\.(mp4|webm|m3u8)(\?|$)/i.test(link)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|aac|flac|m4a)(\?|$)/i.test(name) || /\.(mp3|wav)(\?|$)/i.test(link)) {
    return 'audio';
  }
  if (mime === 'application/pdf' || /\.pdf(\?|$)/i.test(name) || /\.pdf(\?|$)/i.test(link)) {
    return 'pdf';
  }
  if (
    mime.includes('wordprocessingml') ||
    mime === 'application/msword' ||
    mime === 'application/vnd.google-apps.document' ||
    /\.(docx?|odt)(\?|$)/i.test(name)
  ) {
    return 'docx';
  }
  if (
    mime.includes('spreadsheetml') ||
    mime === 'application/vnd.ms-excel' ||
    mime === 'application/vnd.google-apps.spreadsheet' ||
    /\.(xlsx?|csv)(\?|$)/i.test(name)
  ) {
    return 'xlsx';
  }
  if (
    mime.includes('presentationml') ||
    mime === 'application/vnd.ms-powerpoint' ||
    mime === 'application/vnd.google-apps.presentation' ||
    /\.(pptx?)(\?|$)/i.test(name)
  ) {
    return 'pptx';
  }
  if (mime.startsWith('image/') || /\.(jpe?g|png|gif|webp|svg)(\?|$)/i.test(name)) {
    return 'image';
  }
  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('tar') ||
    /\.(zip|rar|7z|tar|gz)(\?|$)/i.test(name)
  ) {
    return 'archive';
  }
  if (link.includes('docs.google.com/document')) {
    return 'docx';
  }
  if (link.includes('docs.google.com/spreadsheets')) {
    return 'xlsx';
  }
  if (link.includes('docs.google.com/presentation')) {
    return 'pptx';
  }
  if (/(^|\s)(tài liệu|tai lieu|giáo trình|giao trinh|ebook|pdf|đề cương|de cuong|tổng hợp kiến thức)(\s|$|:|-)/i.test(name) && !/\.(mp4|webm|mkv|mov)/i.test(name)) {
    return 'pdf';
  }
  if (/(^|\s)(slide|bài giảng slide|powerpoint)(\s|$|:|-)/i.test(name) && !/\.(mp4|webm|mkv|mov)/i.test(name)) {
    return 'pptx';
  }
  if (/(^|\s)(excel|bảng tính|bang tinh)(\s|$|:|-)/i.test(name) && !/\.(mp4|webm|mkv|mov)/i.test(name)) {
    return 'xlsx';
  }
  if (link.includes('youtube.com') || link.includes('youtu.be') || link.includes('vimeo.com')) {
    return 'video';
  }
  if (link.includes('drive.google.com/file/d/')) {
    return 'video';
  }
  return 'link';
}

export function extractDriveFileId(url?: string | null): string | null {
  if (!url) return null;
  if (url.includes('/drive/folders/')) return null;
  const fileDMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch) return fileDMatch[1];
  const idParamMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch) return idParamMatch[1];
  return null;
}

export function buildHierarchyTree(rawNodes: any[], hasAccess = true, includeHidden = false): HierarchyNode[] {
  const nodeMap = new Map<string, HierarchyNode>();
  const rawById = new Map<string, any>();

  for (const n of rawNodes) {
    if (!includeHidden && n.isHidden) continue;
    rawById.set(n.id, n);

    const userProgress = n.progress && n.progress.length > 0 ? n.progress[0] : null;
    const isLesson = n.type === 'lesson';
    const canSeeSource = !isLesson || hasAccess || Boolean(n.isFreePreview);

    nodeMap.set(n.id, {
      id: n.id,
      courseId: n.courseId,
      parentId: n.parentId,
      type: n.type,
      title: n.title,
      url: canSeeSource ? n.url : null,
      driveFileId: canSeeSource ? n.driveFileId || extractDriveFileId(n.url) : null,
      fileType: n.fileType || (isLesson ? detectFileType(n.title, n.mimeType, n.url) : null),
      mimeType: n.mimeType || null,
      fileSize: n.fileSize || null,
      duration: n.duration,
      isFreePreview: Boolean(n.isFreePreview),
      isHidden: Boolean(n.isHidden),
      position: n.position,
      children: [],
      progress: userProgress
        ? {
            completed: Boolean(userProgress.completed),
            lastPosition: Number(userProgress.lastPosition || 0),
            isBookmarked: Boolean(userProgress.isBookmarked),
            note: userProgress.note || null,
          }
        : null,
    });
  }

  const rootNodes: HierarchyNode[] = [];

  for (const node of Array.from(nodeMap.values())) {
    if (node.parentId && nodeMap.has(node.parentId)) {
      const parent = nodeMap.get(node.parentId)!;
      parent.children = parent.children || [];
      parent.children.push(node);
    } else {
      rootNodes.push(node);
    }
  }

  const sortRecursive = (nodes: HierarchyNode[]) => {
    nodes.sort((a, b) => a.position - b.position);
    for (const child of nodes) {
      if (child.children && child.children.length > 0) {
        sortRecursive(child.children);
      }
    }
  };

  sortRecursive(rootNodes);

  // Khi chưa sở hữu khóa học -> giữ bài đã chỉ định Học thử (nếu có), nếu chưa có thì tự động mở bài đầu tiên
  if (!hasAccess) {
    const findFirstPreview = (list: HierarchyNode[]): HierarchyNode | null => {
      for (const item of list) {
        if (item.type === 'lesson' && item.isFreePreview) return item;
        if (item.children && item.children.length > 0) {
          const found = findFirstPreview(item.children);
          if (found) return found;
        }
      }
      return null;
    };

    const designatedPreview = findFirstPreview(rootNodes);
    if (!designatedPreview) {
      const findFirstLesson = (list: HierarchyNode[]): HierarchyNode | null => {
        for (const item of list) {
          if (item.children && item.children.length > 0) {
            const found = findFirstLesson(item.children);
            if (found) return found;
          } else if (item.type === 'lesson') {
            return item;
          }
        }
        return null;
      };
      const first = findFirstLesson(rootNodes);
      if (first) {
        const orig = rawById.get(first.id);
        first.isFreePreview = true;
        if (orig) {
          first.url = orig.url;
          first.driveFileId = orig.driveFileId || extractDriveFileId(orig.url);
        }
      }
    }
  }

  return rootNodes;
}

export function flattenHierarchy(
  nodes: any[],
  courseId: string,
  parentId: string | null = null,
  startPos = 0
): any[] {
  const flat: any[] = [];
  let pos = startPos;

  for (const item of nodes) {
    pos += 1;
    const currentId = item.id || `node_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const url = item.url || null;
    const driveFileId = item.driveFileId || extractDriveFileId(url);
    const fileType =
      item.type === 'lesson'
        ? item.fileType || detectFileType(item.title, item.mimeType, url)
        : null;

    flat.push({
      id: currentId,
      courseId,
      parentId,
      type: item.type || 'lesson',
      title: item.title,
      url,
      driveFileId,
      fileType,
      mimeType: item.mimeType || null,
      fileSize: item.fileSize || null,
      duration: item.duration || null,
      isFreePreview: Boolean(item.isFreePreview),
      isHidden: Boolean(item.isHidden),
      position: pos,
    });

    if (item.children && Array.isArray(item.children) && item.children.length > 0) {
      const childFlat = flattenHierarchy(item.children, courseId, currentId, 0);
      flat.push(...childFlat);
    }
  }

  return flat;
}
