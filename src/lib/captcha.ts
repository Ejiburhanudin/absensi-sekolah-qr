// Simpan di: src/lib/captcha.ts  (hanya dipakai di server)
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "captcha";
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa I, O, 0, 1
const MAX_AGE = 5 * 60; // detik

function sign(code: string, expires: number) {
  const secret = process.env.CAPTCHA_SECRET;
  if (!secret) throw new Error("CAPTCHA_SECRET belum diisi");
  return createHmac("sha256", secret).update(`${code}.${expires}`).digest("hex");
}

export async function issueCaptcha() {
  const code = Array.from({ length: 5 }, () => CHARS[randomInt(CHARS.length)]).join("");
  const expires = Date.now() + MAX_AGE * 1000;

  (await cookies()).set(COOKIE, `${expires}.${sign(code, expires)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  });

  return code;
}

export async function verifyCaptcha(input: FormDataEntryValue | null) {
  const store = await cookies();
  const [expiresText, signature] = store.get(COOKIE)?.value.split(".") ?? [];
  store.delete(COOKIE); // kode dibuang setelah dicoba

  const expires = Number(expiresText);
  if (typeof input !== "string" || !signature || !(expires > Date.now())) return false;

  const expected = Buffer.from(sign(input.trim().toUpperCase(), expires));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}