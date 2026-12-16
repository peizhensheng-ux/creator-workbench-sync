export const AUTH_COOKIE_NAME = "wb_auth";

export function getWorkbenchPassword(): string {
  return (process.env.WORKBENCH_PASSWORD || "").trim();
}

export async function computeAuthToken(password: string): Promise<string> {
  const secret = process.env.AUTH_SECRET || "creator-workbench-auth-v1";
  const data = new TextEncoder().encode(`${secret}:${password}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
