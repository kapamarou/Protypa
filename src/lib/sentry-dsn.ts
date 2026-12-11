// Do not initialize with example placeholders or malformed DSNs.
export function validSentryDsn(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && /^[a-zA-Z0-9]+$/.test(url.username) && !!url.hostname && /\/\d+\/?$/.test(url.pathname) && !url.search && !url.hash;
  } catch { return false; }
}
