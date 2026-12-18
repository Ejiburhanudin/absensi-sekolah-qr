export interface AttendanceClockSettings {
  clock_in_start: string;
  late_after: string;
  clock_in_end: string;
  clock_out_start: string;
}

export function isAttendanceClockOrderValid(
  settings: AttendanceClockSettings,
): boolean {
  return (
    settings.clock_in_start < settings.late_after &&
    settings.late_after < settings.clock_in_end &&
    settings.clock_in_end <= settings.clock_out_start
  );
}
