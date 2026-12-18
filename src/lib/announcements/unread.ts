export function getUnreadAnnouncementIds(
  announcementIds: string[],
  readAnnouncementIds: string[],
): string[] {
  const readIds = new Set(readAnnouncementIds);
  return announcementIds.filter((id) => !readIds.has(id));
}
