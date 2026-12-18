export function isOwnStudentQrRequest(
  requestedStudentId: string,
  linkedStudentId: string | null | undefined,
): boolean {
  return Boolean(linkedStudentId) && requestedStudentId === linkedStudentId;
}
