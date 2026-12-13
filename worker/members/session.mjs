import { Buffer } from "node:buffer";

const name = "__Host-la_member";
const lifetime = 7 * 24 * 3600;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const cookieFlags = "; Path=/; Secure; HttpOnly; SameSite=Lax";
export const clearSession = `${name}=${cookieFlags}; Max-Age=0`;

export async function sessionCodec(secret, origin) {
  if (!/^[\w-]{43}$/.test(secret ?? "")) throw new Error("Invalid member session configuration");
  const key = await crypto.subtle.importKey("raw", Buffer.from(secret, "base64url"), "AES-GCM", false, ["encrypt", "decrypt"]);
  const context = { name: "AES-GCM", additionalData: encoder.encode(`${name}:${origin}:1`) };
  return {
    async read(request) {
      const value = (request.headers.get("Cookie") ?? "").split(";").map(item => item.trim()).find(item => item.startsWith(`${name}=`))?.slice(name.length + 1);
      if (!value || value.length > 3900 || !/^[\w-]+$/.test(value)) return null;
      try {
        const input = Buffer.from(value, "base64url");
        const data = await crypto.subtle.decrypt({ ...context, iv: input.subarray(0, 12) }, key, input.subarray(12));
        const session = JSON.parse(decoder.decode(data));
        return session.until > Math.floor(Date.now() / 1000) ? session : null;
      } catch {
        return null;
      }
    },
    async write(session, deadline) {
      const now = Math.floor(Date.now() / 1000);
      const until = deadline ?? now + lifetime;
      const data = {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_at: session.expires_at,
        until,
      };
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({ ...context, iv }, key, encoder.encode(JSON.stringify(data)));
      const value = Buffer.concat([iv, new Uint8Array(ciphertext)]).toString("base64url");
      if (value.length > 3900 || until <= now) throw new Error("Member session exceeds its allowed limit");
      return `${name}=${value}${cookieFlags}; Max-Age=${until - now}`;
    },
  };
}
