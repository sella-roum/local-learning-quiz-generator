import { isIPv4, isIPv6 } from "node:net";

export class UrlValidationError extends Error {
  code: "URL_VALIDATION_ERROR" = "URL_VALIDATION_ERROR";

  constructor(message: string) {
    super(message);
    this.name = "UrlValidationError";
  }
}

function normalizeHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

function isPrivateIPv4(octets: number[]): boolean {
  if (octets.length !== 4) return false;
  const [a, b] = octets;

  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;

  return false;
}

function parseIPv4MappedIPv6(addr: string): number[] | null {
  const lower = addr.toLowerCase();

  const match = lower.match(/^::ffff:(.+)$/);
  if (!match) return null;

  const embedded = match[1];

  // Try dotted decimal notation
  const dottedMatch = embedded.match(
    /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
  );
  if (dottedMatch) {
    const octets = [
      Number(dottedMatch[1]),
      Number(dottedMatch[2]),
      Number(dottedMatch[3]),
      Number(dottedMatch[4]),
    ];
    if (octets.some((n) => n > 255)) return null;
    return octets;
  }

  // Try hex notation (e.g. 7f00:1 → 127.0.0.1)
  const hexMatch = embedded.match(
    /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/
  );
  if (hexMatch) {
    const combined = parseInt(hexMatch[1], 16) * 0x10000 + parseInt(hexMatch[2], 16);
    return [
      (combined >>> 24) & 0xff,
      (combined >>> 16) & 0xff,
      (combined >>> 8) & 0xff,
      combined & 0xff,
    ];
  }

  return null;
}

function getFirstHextet(addr: string): string {
  const clean = addr.replace(/^::ffff:/, "");
  if (clean.startsWith(":")) return "";
  const colonIdx = clean.indexOf(":");
  if (colonIdx === -1) return clean;
  return clean.slice(0, colonIdx);
}

function isBlockedIPv6(addr: string): boolean {
  const lower = addr.toLowerCase();

  if (lower === "::" || lower === "::1") return true;

  // fc00::/7 unique-local
  if (
    lower.startsWith("fc") ||
    lower.startsWith("fd")
  ) {
    return true;
  }

  // fe80::/10 link-local
  const first = getFirstHextet(lower);
  if (/^fe[89ab]/.test(first)) return true;

  // IPv4-mapped IPv6
  const mapped = parseIPv4MappedIPv6(lower);
  if (mapped && isPrivateIPv4(mapped)) return true;

  return false;
}

function isDecimalNumericDomain(hostname: string): boolean {
  return /^\d+$/.test(hostname);
}

function isOctalNumericDomain(hostname: string): boolean {
  return /^0\d+$/.test(hostname);
}

function isNumericIPv4Shorthand(hostname: string): boolean {
  // Only apply to non-standard forms: 1-3 parts (shorthand) or
  // 4 parts where at least one octet exceeds 255 (invalid dotted quad)
  const parts = hostname.split(".");
  if (parts.length < 2 || parts.length > 4) return false;
  if (!parts.every((part) => /^\d+$/.test(part))) return false;

  // 4-part dotted quad with all octets 0-255 is a standard IPv4, let isPrivateIPv4 handle it
  if (parts.length === 4) {
    const octets = parts.map(Number);
    if (octets.every((n) => n >= 0 && n <= 255)) return false;
  }

  return true;
}

export function validateTargetUrl(rawUrl: string): string {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    throw new UrlValidationError("URLが空です。");
  }

  if (/[\s\u0000-\u001f\u007f-\u009f]/.test(rawUrl)) {
    throw new UrlValidationError("URLに空白または制御文字が含まれています。");
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UrlValidationError("不正なURL形式です。");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UrlValidationError(
      `サポートされていないプロトコルです: ${parsed.protocol}`
    );
  }

  const hostname = parsed.hostname;
  const normalizedHostname = normalizeHostname(hostname);

  // Jina Reader URL拒否 (parsed hostnameベース)
  if (normalizedHostname === "r.jina.ai" || normalizedHostname.endsWith(".r.jina.ai")) {
    throw new UrlValidationError("Jina Reader URLは直接指定できません。");
  }

  // localhost判定 (正規化後)
  if (
    normalizedHostname === "localhost" ||
    normalizedHostname.endsWith(".localhost")
  ) {
    throw new UrlValidationError("localhostへのアクセスは許可されていません。");
  }

  // IPv4 shorthand / numeric表現の拒否 (private/loopback到達の可能性)
  if (isDecimalNumericDomain(hostname)) {
    throw new UrlValidationError("不正なhost形式です。");
  }

  if (isOctalNumericDomain(hostname)) {
    throw new UrlValidationError("不正なhost形式です。");
  }

  if (isNumericIPv4Shorthand(hostname)) {
    throw new UrlValidationError("不正なhost形式です。");
  }

  if (isIPv4(hostname)) {
    const octets = hostname.split(".").map(Number);
    if (isPrivateIPv4(octets)) {
      throw new UrlValidationError("プライベートIPアドレスへのアクセスは許可されていません。");
    }
  }

  // Strip brackets for IPv6 (new URL returns [::1] format)
  const ipv6Host = hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;

  if (isIPv6(ipv6Host)) {
    const normalized = ipv6Host.toLowerCase();
    if (isBlockedIPv6(normalized)) {
      throw new UrlValidationError("プライベートIPアドレスへのアクセスは許可されていません。");
    }
  }

  return parsed.href;
}

export function buildJinaReaderUrl(validatedTargetUrl: string): string {
  return `https://r.jina.ai/${encodeURIComponent(validatedTargetUrl)}`;
}
