import { isIPv4, isIPv6 } from "node:net";

export class UrlValidationError extends Error {
  code: "URL_VALIDATION_ERROR" = "URL_VALIDATION_ERROR";

  constructor(message: string) {
    super(message);
    this.name = "UrlValidationError";
  }
}

function isPrivateIPv4(octets: number[]): boolean {
  if (octets.length !== 4) return false;
  const [a, b, c] = octets;

  if (a === 127) return true;
  if (a === 10) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;

  return false;
}

function isBlockedIPv6(addr: string): boolean {
  const lower = addr.toLowerCase();

  if (lower === "::1") return true;

  if (
    lower.startsWith("fc") ||
    lower.startsWith("fd")
  ) {
    return true;
  }

  if (
    lower.startsWith("fe80") ||
    lower.startsWith("fe81") ||
    lower.startsWith("fe82") ||
    lower.startsWith("fe83") ||
    lower.startsWith("fe84") ||
    lower.startsWith("fe85") ||
    lower.startsWith("fe86") ||
    lower.startsWith("fe87") ||
    lower.startsWith("fe88") ||
    lower.startsWith("fe89") ||
    lower.startsWith("fe8a") ||
    lower.startsWith("fe8b") ||
    lower.startsWith("fe8c") ||
    lower.startsWith("fe8d") ||
    lower.startsWith("fe8e") ||
    lower.startsWith("fe8f")
  ) {
    return true;
  }

  return false;
}

export function validateTargetUrl(rawUrl: string): string {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    throw new UrlValidationError("URLが空です。");
  }

  if (/[\s\u0000-\u001f\u007f-\u009f]/.test(rawUrl)) {
    throw new UrlValidationError("URLに空白または制御文字が含まれています。");
  }

  const lower = rawUrl.toLowerCase();
  if (lower.startsWith("https://r.jina.ai/") || lower.startsWith("http://r.jina.ai/")) {
    throw new UrlValidationError("Jina Reader URLは直接指定できません。");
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

  if (hostname === "localhost") {
    throw new UrlValidationError("localhostへのアクセスは許可されていません。");
  }

  if (hostname.endsWith(".localhost")) {
    throw new UrlValidationError("localhostへのアクセスは許可されていません。");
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
