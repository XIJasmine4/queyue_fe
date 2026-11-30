/** 生成正文或视频文件的 SHA-256 指纹。 */
export async function computeSha256(input: string | Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("文件校验需要 HTTPS 或 localhost");
  }
  const data = typeof input === "string" ? new TextEncoder().encode(input) : await input.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
