import assert from "node:assert/strict";
import { classScheduleSchema } from "../src/types/class-schedule.ts";
import {
  getJakartaScheduleDay,
  getMillisecondsUntilNextJakartaDay,
} from "../src/lib/schedules/jakarta-day.ts";

const validSchedule = {
  class_id: "8a9e3a18-8638-4ed0-91a6-f5297a40b6d2",
  day_of_week: "1",
  lesson_number: "1",
  start_time: "07:00",
  end_time: "07:45",
  subject_name: "Matematika",
  teacher_name: "",
  room: "",
};

assert.equal(classScheduleSchema.safeParse(validSchedule).success, true);
for (const [start_time, end_time] of [
  ["13:00", "14:00"],
  ["14:00", "15:00"],
  ["15:00", "16:00"],
  ["23:00", "23:59"],
  ["00:00", "00:30"],
]) {
  assert.equal(
    classScheduleSchema.safeParse({ ...validSchedule, start_time, end_time })
      .success,
    true,
    `Expected 24-hour schedule ${start_time}–${end_time} to be valid`,
  );
}
assert.equal(
  classScheduleSchema.safeParse({ ...validSchedule, day_of_week: "0" }).success,
  false,
);
assert.equal(
  classScheduleSchema.safeParse({ ...validSchedule, lesson_number: "21" })
    .success,
  false,
);
assert.equal(
  classScheduleSchema.safeParse({ ...validSchedule, end_time: "07:00" })
    .success,
  false,
);
assert.equal(
  classScheduleSchema.safeParse({ ...validSchedule, start_time: "25:00" })
    .success,
  false,
);
assert.equal(
  classScheduleSchema.safeParse({ ...validSchedule, subject_name: " " })
    .success,
  false,
);

assert.equal(getJakartaScheduleDay(new Date("2026-12-06T16:59:59.000Z")), 7);
assert.equal(getJakartaScheduleDay(new Date("2026-12-06T17:00:00.000Z")), 1);
assert.equal(getJakartaScheduleDay(new Date("2026-12-07T17:00:00.000Z")), 2);
assert.equal(
  getMillisecondsUntilNextJakartaDay(new Date("2026-12-07T16:00:00.000Z")),
  60 * 60 * 1000,
);

console.log("Class schedule validation and Jakarta weekday tests passed");
