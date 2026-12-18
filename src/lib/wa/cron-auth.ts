import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

const authorizationSchema = z.string().regex(/^Bearer \S+$/);

export function isCronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = authorizationSchema.safeParse(
    request.headers.get("authorization"),
  );
  if (!secret || !authorization.success) return false;

  const provided = Buffer.from(authorization.data.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return (
    provided.length === expected.length && timingSafeEqual(provided, expected)
  );
}
