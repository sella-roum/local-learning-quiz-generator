import { describe, it, expect, vi } from "vitest";
import { shuffleArray } from "@/lib/random";

describe("shuffleArray", () => {
  it("should not mutate the original array", () => {
    const original = [1, 2, 3, 4, 5];
    const copy = [...original];
    shuffleArray(original);
    expect(original).toEqual(copy);
  });

  it("should return an array of the same length", () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffleArray(input);
    expect(result).toHaveLength(input.length);
  });

  it("should contain the same elements", () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffleArray(input);
    expect(result.sort()).toEqual(input.sort());
  });

  it("should handle an empty array", () => {
    const input: number[] = [];
    const result = shuffleArray(input);
    expect(result).toEqual([]);
  });

  it("should handle a single-element array", () => {
    const input = [42];
    const result = shuffleArray(input);
    expect(result).toEqual([42]);
  });

  it("should swap elements when Math.random produces specific values", () => {
    const randomSpy = vi.spyOn(Math, "random").mockImplementation(() => 0.5);
    try {
      const input = [1, 2, 3];
      const result = shuffleArray(input);
      expect(result).toEqual([1, 3, 2]);
    } finally {
      randomSpy.mockRestore();
    }
  });
});
