import type { ScanRepository } from "./scan";

export function withClassScope(
  repository: ScanRepository,
  allowedClassIds: ReadonlySet<string>,
): ScanRepository {
  return {
    ...repository,
    async findStudent(studentId) {
      const student = await repository.findStudent(studentId);
      return student && allowedClassIds.has(student.class_id) ? student : null;
    },
  };
}
