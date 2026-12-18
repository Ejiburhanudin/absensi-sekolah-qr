const JAKARTA_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

export function getJakartaScheduleDay(date: Date = new Date()): number {
  const jakartaDate = new Date(date.getTime() + JAKARTA_UTC_OFFSET_MS);
  const sundayBasedDay = jakartaDate.getUTCDay();
  return sundayBasedDay === 0 ? 7 : sundayBasedDay;
}

export function getMillisecondsUntilNextJakartaDay(
  date: Date = new Date(),
): number {
  const jakartaDate = new Date(date.getTime() + JAKARTA_UTC_OFFSET_MS);
  const elapsedToday =
    jakartaDate.getUTCHours() * 60 * 60 * 1000 +
    jakartaDate.getUTCMinutes() * 60 * 1000 +
    jakartaDate.getUTCSeconds() * 1000 +
    jakartaDate.getUTCMilliseconds();

  return DAY_IN_MS - elapsedToday;
}
