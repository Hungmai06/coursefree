import React from 'react';
import { WatchLessonClient } from './WatchLessonClient';

export const dynamic = 'force-dynamic';

export default function WatchPage({
  params,
}: {
  params: { courseId: string; lessonId: string };
}) {
  return <WatchLessonClient courseId={params.courseId} lessonId={params.lessonId} />;
}
