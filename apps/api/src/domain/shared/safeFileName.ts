const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f]/g;

/** Nome de arquivo seguro em Windows, macOS e Linux. */
export function safeFileName(raw: string, maxLength = 150): string {
  const cleaned = raw.replace(FORBIDDEN, "").replace(/\s+/g, " ").trim().replace(/\.+$/, "");
  return (cleaned || "arquivo").slice(0, maxLength).trim();
}
