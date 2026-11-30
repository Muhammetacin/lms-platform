export type LessonUploadInfo = { mediaType: string; name: string; altText: string | null };
export type UploadLessonType = "IMAGE" | "VIDEO" | "PDF";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const videoTypes = ["video/mp4", "video/webm"];
const documentTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

export const lessonFileRules = {
  IMAGE: { types: imageTypes, extensions: ".jpg,.jpeg,.png,.webp", limitMB: 5 },
  VIDEO: { types: videoTypes, extensions: ".mp4,.webm", limitMB: 20 },
  PDF: { types: documentTypes, extensions: ".pdf,.doc,.docx", limitMB: 10 },
};

export function isUploadLesson(type: string): type is UploadLessonType {
  return Object.hasOwn(lessonFileRules, type);
}

export function lessonFilePath(courseId: string, lessonId: string) {
  return `/api/courses/${courseId}/lesson-files/${lessonId}`;
}

export function byteRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || !size) return null;
  const suffix = match[1] === "";
  const start = suffix ? Math.max(0, size - Number(match[2])) : Number(match[1]);
  const end = suffix || !match[2] ? size - 1 : Math.min(size - 1, Number(match[2]));
  if (start >= size || start > end || (suffix && Number(match[2]) === 0)) return null;
  return { start, end };
}
