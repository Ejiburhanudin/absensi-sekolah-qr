// Simpan di: src/app/actions/captcha.ts
"use server";

import { issueCaptcha } from "@/lib/captcha";

export async function createCaptcha() {
  return issueCaptcha();
}