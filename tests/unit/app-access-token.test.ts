import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { GeminiApiError } from "@/lib/server/gemini";

// Env keys used by app-access-token
const KEYS = ["APP_ACCESS_TOKEN", "NODE_ENV"] as const;

// Helper to set env vars avoiding TS readonly errors
function setEnv(key: string, value: string | undefined) {
  (process.env as Record<string, string | undefined>)[key] = value;
}

function deleteEnv(key: string) {
  delete (process.env as Record<string, string | undefined>)[key];
}

function clearEnv() {
  for (const key of KEYS) {
    deleteEnv(key);
  }
}

function restoreEnv(saved: Record<string, string | undefined>) {
  for (const key of KEYS) {
    const val = saved[key];
    if (val === undefined) {
      deleteEnv(key);
    } else {
      setEnv(key, val);
    }
  }
}

function saveEnv(): Record<string, string | undefined> {
  const saved: Record<string, string | undefined> = {};
  for (const key of KEYS) {
    saved[key] = process.env[key];
  }
  return saved;
}

// Helper to re-import module
async function getModule() {
  return import("@/lib/server/app-access-token");
}

describe("isAppAccessTokenConfigured", () => {
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = saveEnv();
    clearEnv();
  });

  afterEach(() => {
    restoreEnv(saved);
  });

  it("returns false when APP_ACCESS_TOKEN is not set", async () => {
    const mod = await getModule();
    expect(mod.isAppAccessTokenConfigured()).toBe(false);
  });

  it("returns false when APP_ACCESS_TOKEN is empty string", async () => {
    setEnv("APP_ACCESS_TOKEN", "");
    const mod = await getModule();
    expect(mod.isAppAccessTokenConfigured()).toBe(false);
  });

  it("returns false when APP_ACCESS_TOKEN is whitespace only", async () => {
    setEnv("APP_ACCESS_TOKEN", "   ");
    const mod = await getModule();
    expect(mod.isAppAccessTokenConfigured()).toBe(false);
  });

  it("returns true when APP_ACCESS_TOKEN has a non-empty value", async () => {
    setEnv("APP_ACCESS_TOKEN", "my-secret-token");
    const mod = await getModule();
    expect(mod.isAppAccessTokenConfigured()).toBe(true);
  });

  it("trims the token value before checking", async () => {
    setEnv("APP_ACCESS_TOKEN", "  my-token  ");
    const mod = await getModule();
    expect(mod.isAppAccessTokenConfigured()).toBe(true);
  });
});

describe("verifyAppAccessToken", () => {
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = saveEnv();
    clearEnv();
    // Default to test environment
    setEnv("NODE_ENV", "test");
  });

  afterEach(() => {
    restoreEnv(saved);
  });

  function createRequest(token?: string): Request {
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (token !== undefined) {
      headers["x-app-access-token"] = token;
    }
    return new Request("http://localhost:3000/api/generate-quiz", {
      method: "POST",
      headers,
    });
  }

  it("allows in development when APP_ACCESS_TOKEN is not set", async () => {
    setEnv("NODE_ENV", "development");
    const mod = await getModule();
    expect(() => mod.verifyAppAccessToken(createRequest())).not.toThrow();
  });

  it("allows in test when APP_ACCESS_TOKEN is not set", async () => {
    setEnv("NODE_ENV", "test");
    const mod = await getModule();
    expect(() => mod.verifyAppAccessToken(createRequest())).not.toThrow();
  });

  it("throws 503 in production when APP_ACCESS_TOKEN is not set", async () => {
    setEnv("NODE_ENV", "production");
    const mod = await getModule();
    try {
      mod.verifyAppAccessToken(createRequest());
      expect.unreachable("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(GeminiApiError);
      const geminiError = error as GeminiApiError;
      expect(geminiError.status).toBe(503);
      expect(geminiError.code).toBe("CONFIGURATION_REQUIRED");
    }
  });

  it("allows when token matches", async () => {
    setEnv("APP_ACCESS_TOKEN", "my-secret-token");
    setEnv("NODE_ENV", "production");
    const mod = await getModule();
    expect(() =>
      mod.verifyAppAccessToken(createRequest("my-secret-token"))
    ).not.toThrow();
  });

  it("throws 401 when token does not match", async () => {
    setEnv("APP_ACCESS_TOKEN", "my-secret-token");
    setEnv("NODE_ENV", "production");
    const mod = await getModule();
    try {
      mod.verifyAppAccessToken(createRequest("wrong-token"));
      expect.unreachable("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(GeminiApiError);
      const geminiError = error as GeminiApiError;
      expect(geminiError.status).toBe(401);
      expect(geminiError.code).toBe("UNAUTHORIZED");
    }
  });

  it("throws 401 when token is missing but configured", async () => {
    setEnv("APP_ACCESS_TOKEN", "my-secret-token");
    setEnv("NODE_ENV", "production");
    const mod = await getModule();
    try {
      mod.verifyAppAccessToken(createRequest());
      expect.unreachable("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(GeminiApiError);
      const geminiError = error as GeminiApiError;
      expect(geminiError.status).toBe(401);
      expect(geminiError.code).toBe("UNAUTHORIZED");
    }
  });

  it("performs trim comparison on token", async () => {
    setEnv("APP_ACCESS_TOKEN", "  my-secret-token  ");
    setEnv("NODE_ENV", "production");
    const mod = await getModule();
    expect(() =>
      mod.verifyAppAccessToken(createRequest("my-secret-token"))
    ).not.toThrow();
  });

  it("validates even in development when token is configured", async () => {
    setEnv("APP_ACCESS_TOKEN", "my-secret-token");
    setEnv("NODE_ENV", "development");
    const mod = await getModule();
    try {
      mod.verifyAppAccessToken(createRequest("wrong-token"));
      expect.unreachable("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(GeminiApiError);
      expect((error as GeminiApiError).status).toBe(401);
    }
  });

  it("allows in development with correct token", async () => {
    setEnv("APP_ACCESS_TOKEN", "my-secret-token");
    setEnv("NODE_ENV", "development");
    const mod = await getModule();
    expect(() =>
      mod.verifyAppAccessToken(createRequest("my-secret-token"))
    ).not.toThrow();
  });
});
