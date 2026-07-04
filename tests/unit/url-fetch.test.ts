import { describe, it, expect } from "vitest";
import {
  validateTargetUrl,
  buildJinaReaderUrl,
  UrlValidationError,
} from "@/lib/server/url-fetch";

describe("validateTargetUrl", () => {
  // === 正常系 ===
  it("allows https://example.com", () => {
    const result = validateTargetUrl("https://example.com");
    expect(result).toBe("https://example.com/");
  });

  it("allows http://example.com", () => {
    const result = validateTargetUrl("http://example.com");
    expect(result).toBe("http://example.com/");
  });

  it("returns normalized URL", () => {
    const result = validateTargetUrl("https://example.com/foo/bar/");
    expect(result).toBe("https://example.com/foo/bar/");
  });

  // === プロトコル ===
  it("rejects ftp://example.com", () => {
    expect(() => validateTargetUrl("ftp://example.com")).toThrow(UrlValidationError);
  });

  // === 空/空白/制御文字 ===
  it("rejects empty string", () => {
    expect(() => validateTargetUrl("")).toThrow(UrlValidationError);
  });

  it("rejects whitespace-only string", () => {
    expect(() => validateTargetUrl("   ")).toThrow(UrlValidationError);
  });

  it("rejects URL with whitespace", () => {
    expect(() => validateTargetUrl("https://example.com/path with space")).toThrow(
      UrlValidationError
    );
  });

  it("rejects URL with control character", () => {
    expect(() => validateTargetUrl("https://example.com/\npath")).toThrow(
      UrlValidationError
    );
  });

  // === localhost ===
  it("rejects http://localhost:3000", () => {
    expect(() => validateTargetUrl("http://localhost:3000")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://localhost.", () => {
    expect(() => validateTargetUrl("http://localhost.")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://foo.localhost", () => {
    expect(() => validateTargetUrl("http://foo.localhost")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://foo.localhost.", () => {
    expect(() => validateTargetUrl("http://foo.localhost.")).toThrow(
      UrlValidationError
    );
  });

  // === IPv4 private ===
  it("rejects http://127.0.0.1", () => {
    expect(() => validateTargetUrl("http://127.0.0.1")).toThrow(UrlValidationError);
  });

  it("rejects http://127.0.0.2", () => {
    expect(() => validateTargetUrl("http://127.0.0.2")).toThrow(UrlValidationError);
  });

  it("rejects http://10.0.0.1", () => {
    expect(() => validateTargetUrl("http://10.0.0.1")).toThrow(UrlValidationError);
  });

  it("rejects http://172.16.0.1", () => {
    expect(() => validateTargetUrl("http://172.16.0.1")).toThrow(UrlValidationError);
  });

  it("rejects http://172.31.255.255", () => {
    expect(() => validateTargetUrl("http://172.31.255.255")).toThrow(
      UrlValidationError
    );
  });

  it("allows http://172.32.0.1", () => {
    expect(() => validateTargetUrl("http://172.32.0.1")).not.toThrow();
  });

  it("rejects http://192.168.0.1", () => {
    expect(() => validateTargetUrl("http://192.168.0.1")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://169.254.1.1", () => {
    expect(() => validateTargetUrl("http://169.254.1.1")).toThrow(
      UrlValidationError
    );
  });

  // === IPv4追加block: 0.0.0.0/8, 100.64.0.0/10 ===
  it("rejects http://0.0.0.0", () => {
    expect(() => validateTargetUrl("http://0.0.0.0")).toThrow(UrlValidationError);
  });

  it("rejects http://0.1.2.3", () => {
    expect(() => validateTargetUrl("http://0.1.2.3")).toThrow(UrlValidationError);
  });

  it("rejects http://100.64.0.1", () => {
    expect(() => validateTargetUrl("http://100.64.0.1")).toThrow(UrlValidationError);
  });

  it("rejects http://100.127.255.255", () => {
    expect(() => validateTargetUrl("http://100.127.255.255")).toThrow(
      UrlValidationError
    );
  });

  it("allows http://100.128.0.1", () => {
    expect(() => validateTargetUrl("http://100.128.0.1")).not.toThrow();
  });

  // === IPv6 block ===
  it("rejects http://[::]", () => {
    expect(() => validateTargetUrl("http://[::]")).toThrow(UrlValidationError);
  });

  it("rejects http://[::1]", () => {
    expect(() => validateTargetUrl("http://[::1]")).toThrow(UrlValidationError);
  });

  it("rejects http://[fc00::1]", () => {
    expect(() => validateTargetUrl("http://[fc00::1]")).toThrow(UrlValidationError);
  });

  it("rejects http://[fd00::1]", () => {
    expect(() => validateTargetUrl("http://[fd00::1]")).toThrow(UrlValidationError);
  });

  it("rejects http://[fe80::1]", () => {
    expect(() => validateTargetUrl("http://[fe80::1]")).toThrow(UrlValidationError);
  });

  it("rejects http://[fe90::1]", () => {
    expect(() => validateTargetUrl("http://[fe90::1]")).toThrow(UrlValidationError);
  });

  it("rejects http://[fea0::1]", () => {
    expect(() => validateTargetUrl("http://[fea0::1]")).toThrow(UrlValidationError);
  });

  it("rejects http://[febf::1]", () => {
    expect(() => validateTargetUrl("http://[febf::1]")).toThrow(UrlValidationError);
  });

  it("allows http://[fec0::1] (not in fe80::/10)", () => {
    expect(() => validateTargetUrl("http://[fec0::1]")).not.toThrow();
  });

  // === IPv4-mapped IPv6 ===
  it("rejects http://[::ffff:127.0.0.1]", () => {
    expect(() => validateTargetUrl("http://[::ffff:127.0.0.1]")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://[::ffff:10.0.0.1]", () => {
    expect(() => validateTargetUrl("http://[::ffff:10.0.0.1]")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://[::ffff:169.254.169.254]", () => {
    expect(() => validateTargetUrl("http://[::ffff:169.254.169.254]")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://[::ffff:192.168.0.1]", () => {
    expect(() => validateTargetUrl("http://[::ffff:192.168.0.1]")).toThrow(
      UrlValidationError
    );
  });

  it("rejects http://[::ffff:100.64.0.1]", () => {
    expect(() => validateTargetUrl("http://[::ffff:100.64.0.1]")).toThrow(
      UrlValidationError
    );
  });

  // === Jina Reader host bypass ===
  it("rejects https://r.jina.ai/http%3A%2F%2Fexample.com", () => {
    expect(() =>
      validateTargetUrl("https://r.jina.ai/http%3A%2F%2Fexample.com")
    ).toThrow(UrlValidationError);
  });

  it("rejects https://r.jina.ai/https://example.com", () => {
    expect(() =>
      validateTargetUrl("https://r.jina.ai/https://example.com")
    ).toThrow(UrlValidationError);
  });

  it("rejects http://r.jina.ai/http://example.com", () => {
    expect(() =>
      validateTargetUrl("http://r.jina.ai/http://example.com")
    ).toThrow(UrlValidationError);
  });

  it("rejects https://user:pass@r.jina.ai/https://example.com", () => {
    expect(() =>
      validateTargetUrl("https://user:pass@r.jina.ai/https://example.com")
    ).toThrow(UrlValidationError);
  });

  it("rejects https://r.jina.ai./https://example.com (trailing dot)", () => {
    expect(() =>
      validateTargetUrl("https://r.jina.ai./https://example.com")
    ).toThrow(UrlValidationError);
  });

  it("rejects https://R.JINA.AI/https://example.com (uppercase)", () => {
    expect(() =>
      validateTargetUrl("https://R.JINA.AI/https://example.com")
    ).toThrow(UrlValidationError);
  });

  // === IPv4 shorthand / numeric ===
  it("rejects http://127.1 (IPv4 shorthand)", () => {
    expect(() => validateTargetUrl("http://127.1")).toThrow(UrlValidationError);
  });

  it("rejects http://2130706433 (decimal numeric)", () => {
    expect(() => validateTargetUrl("http://2130706433")).toThrow(UrlValidationError);
  });

  it("rejects http://0177.0.0.1 (octal IPv4)", () => {
    expect(() => validateTargetUrl("http://0177.0.0.1")).toThrow(UrlValidationError);
  });
});

describe("buildJinaReaderUrl", () => {
  it("builds Jina Reader URL for normal URL", () => {
    const result = buildJinaReaderUrl("https://example.com");
    expect(result).toBe(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
  });

  it("builds Jina Reader URL for Japanese URL", () => {
    const result = buildJinaReaderUrl("https://example.com/日本語");
    expect(result).toBe(
      "https://r.jina.ai/https%3A%2F%2Fexample.com%2F%E6%97%A5%E6%9C%AC%E8%AA%9E"
    );
  });

  it("builds Jina Reader URL for URL with query parameters", () => {
    const result = buildJinaReaderUrl("https://example.com/page?q=test&lang=en");
    expect(result).toBe(
      "https://r.jina.ai/https%3A%2F%2Fexample.com%2Fpage%3Fq%3Dtest%26lang%3Den"
    );
  });

  it("builds Jina Reader URL for URL with hash", () => {
    const result = buildJinaReaderUrl("https://example.com/page#section");
    expect(result).toBe(
      "https://r.jina.ai/https%3A%2F%2Fexample.com%2Fpage%23section"
    );
  });

  it("does not create double prefix", () => {
    const url = "https://example.com";
    const result = buildJinaReaderUrl(url);
    const match = result.match(/r\.jina\.ai/g);
    expect(match).toHaveLength(1);
    expect(result).toBe(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
  });

  it("encodes the validated URL with encodeURIComponent", () => {
    const url = "https://example.com/path?query=value";
    const expected = `https://r.jina.ai/${encodeURIComponent(url)}`;
    expect(buildJinaReaderUrl(url)).toBe(expected);
  });
});
