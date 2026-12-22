export type NodeType = 'chapter' | 'folder' | 'lesson';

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
  type: NodeType;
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

export interface CourseWithStats {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  category: string;
  instructor?: string | null;
  level?: string | null;
  duration?: string | null;
  isFree: boolean;
  price: number;
  originalPrice?: number | null;
  isOwned?: boolean;
  totalChapters: number;
  totalLessons: number;
  completedLessons: number;
  progressPercentage: number;
  firstLessonId?: string | null;
  createdAt: string | Date;
  updatedAt?: string | Date;
}

export interface ComboPackage {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  price: number;
  originalPrice?: number | null;
  isActive: boolean;
  isOwned?: boolean;
  courses: {
    id: string;
    title: string;
    thumbnail: string;
    category: string;
    price: number;
    isFree: boolean;
  }[];
}

export interface ParsedJsonNode {
  type: 'chapter' | 'folder' | 'lesson';
  title: string;
  url?: string;
  duration?: string;
  isFreePreview?: boolean;
  children?: ParsedJsonNode[];
}

export interface ParsedCourseJson {
  title: string;
  description?: string;
  category?: string;
  instructor?: string;
  thumbnail?: string;
  children: ParsedJsonNode[];
}
