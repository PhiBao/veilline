import { describe, expect, it } from "vitest";
import { resolveInitialLens } from "../src/hooks/useLens.tsx";

describe("resolveInitialLens", () => {
  it("defaults to observer, honors mine, ignores garbage", () => {
    expect(resolveInitialLens(null)).toBe("observer");
    expect(resolveInitialLens("mine")).toBe("mine");
    expect(resolveInitialLens("observer")).toBe("observer");
    expect(resolveInitialLens("whatever")).toBe("observer");
    expect(resolveInitialLens("")).toBe("observer");
  });
});
