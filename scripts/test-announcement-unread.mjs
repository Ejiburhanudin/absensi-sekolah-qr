import assert from "node:assert/strict";
import { getUnreadAnnouncementIds } from "../src/lib/announcements/unread.ts";

assert.deepEqual(
  getUnreadAnnouncementIds(["one", "two", "three"], ["two"]),
  ["one", "three"],
);
assert.deepEqual(
  getUnreadAnnouncementIds(["one", "two"], ["one", "two"]),
  [],
);
assert.deepEqual(getUnreadAnnouncementIds([], []), []);

console.log("Announcement unread count tests passed");
