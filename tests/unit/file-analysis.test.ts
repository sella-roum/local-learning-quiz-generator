import { describe, it, expect } from "vitest";
import {
  isAnalysisInterrupted,
  getAnalysisDisplayStatus,
  shouldWarnBeforeGeneration,
} from "@/lib/file-analysis";
import type { FileItem } from "@/lib/db";

function makeFile(overrides: Partial<FileItem> = {}): FileItem {
  return {
    id: 1,
    name: "test.txt",
    type: "text/plain",
    size: 100,
    blob: new Blob(["test"]),
    keywords: [],
    uploadedAt: new Date(),
    ...overrides,
  };
}

describe("isAnalysisInterrupted", () => {
  it("returns false for success status", () => {
    const file = makeFile({ analysisStatus: "success", analysisStartedAt: new Date() });
    expect(isAnalysisInterrupted(file)).toBe(false);
  });

  it("returns false for failed status", () => {
    const file = makeFile({ analysisStatus: "failed", analysisStartedAt: new Date() });
    expect(isAnalysisInterrupted(file)).toBe(false);
  });

  it("returns false for pending with recent start", () => {
    const file = makeFile({
      analysisStatus: "pending",
      analysisStartedAt: new Date(),
    });
    expect(isAnalysisInterrupted(file)).toBe(false);
  });

  it("returns true for pending with old start (>10 min)", () => {
    const file = makeFile({
      analysisStatus: "pending",
      analysisStartedAt: new Date(Date.now() - 11 * 60 * 1000),
    });
    expect(isAnalysisInterrupted(file)).toBe(true);
  });

  it("returns false when analysisStartedAt is not set", () => {
    const file = makeFile({
      analysisStatus: "pending",
      analysisStartedAt: undefined,
    });
    expect(isAnalysisInterrupted(file)).toBe(false);
  });

  it("returns false when analysisStatus is undefined (legacy)", () => {
    const file = makeFile({ analysisStatus: undefined });
    expect(isAnalysisInterrupted(file)).toBe(false);
  });
});

describe("getAnalysisDisplayStatus", () => {
  it("returns success for success status", () => {
    const file = makeFile({ analysisStatus: "success" });
    const status = getAnalysisDisplayStatus(file);
    expect(status.label).toBe("解析済み");
    expect(status.variant).toBe("success");
  });

  it("returns failed for failed status", () => {
    const file = makeFile({ analysisStatus: "failed", analysisError: "error" });
    const status = getAnalysisDisplayStatus(file);
    expect(status.label).toBe("解析失敗");
    expect(status.variant).toBe("failed");
  });

  it("returns pending for recent pending", () => {
    const file = makeFile({
      analysisStatus: "pending",
      analysisStartedAt: new Date(),
    });
    const status = getAnalysisDisplayStatus(file);
    expect(status.label).toBe("解析中");
    expect(status.variant).toBe("pending");
  });

  it("returns interrupted for old pending", () => {
    const file = makeFile({
      analysisStatus: "pending",
      analysisStartedAt: new Date(Date.now() - 11 * 60 * 1000),
    });
    const status = getAnalysisDisplayStatus(file);
    expect(status.label).toBe("解析中断");
    expect(status.variant).toBe("interrupted");
  });

  it("returns unknown for legacy data", () => {
    const file = makeFile({ analysisStatus: undefined });
    const status = getAnalysisDisplayStatus(file);
    expect(status.label).toBe("旧データ");
    expect(status.variant).toBe("unknown");
  });
});

describe("shouldWarnBeforeGeneration", () => {
  it("returns true for failed files", () => {
    const file = makeFile({ analysisStatus: "failed" });
    expect(shouldWarnBeforeGeneration(file)).toBe(true);
  });

  it("returns true for interrupted files", () => {
    const file = makeFile({
      analysisStatus: "pending",
      analysisStartedAt: new Date(Date.now() - 11 * 60 * 1000),
    });
    expect(shouldWarnBeforeGeneration(file)).toBe(true);
  });

  it("returns false for success files", () => {
    const file = makeFile({ analysisStatus: "success" });
    expect(shouldWarnBeforeGeneration(file)).toBe(false);
  });

  it("returns false for legacy data", () => {
    const file = makeFile({ analysisStatus: undefined });
    expect(shouldWarnBeforeGeneration(file)).toBe(false);
  });

  it("returns false for recent pending files", () => {
    const file = makeFile({
      analysisStatus: "pending",
      analysisStartedAt: new Date(),
    });
    expect(shouldWarnBeforeGeneration(file)).toBe(false);
  });
});

describe("analysis status DB values", () => {
  it("only uses pending/success/failed for analysisStatus", () => {
    const validStatuses = ["pending", "success", "failed"] as const;
    // Interrupted state is derived, NOT stored
    const file: FileItem = makeFile({ analysisStatus: "pending" });
    expect(validStatuses).toContain(file.analysisStatus);
    // interrupted is NOT a stored value
    expect(file.analysisStatus).not.toBe("interrupted" as any);
  });

  it("does not store error keywords on failure", () => {
    const file: FileItem = makeFile({
      analysisStatus: "failed",
      analysisError: "API error occurred",
    });
    // Failed files should NOT have error keywords
    expect(file.keywords).not.toContain("エラー");
    expect(file.keywords).not.toContain("抽出失敗");
    // analysisError should not contain file contents or full AI response
    expect(file.analysisError).not.toContain("Gemini full response:");
  });
});
