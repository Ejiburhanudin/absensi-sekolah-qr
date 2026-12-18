export const STUDENT_CARD_PHOTOS_BUCKET = "student-card-photos";

export function getStudentCardPhotoPath(studentId: string): string {
  return `${studentId}/card-photo.jpg`;
}

export function getAccountProfilePhotoPath(userId: string): string {
  return `profiles/${userId}/profile-photo.jpg`;
}

export function isMissingStudentCardPhoto(error: {
  message: string;
  status?: number;
  statusCode?: string;
  code?: string;
}): boolean {
  return (
    error.status === 404 ||
    error.statusCode === "404" ||
    error.code === "NoSuchKey" ||
    error.message === "Object not found"
  );
}
