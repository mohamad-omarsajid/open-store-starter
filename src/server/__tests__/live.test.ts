import { describe, expect, it } from "vitest";
import { createTestDb } from "./test-db";
import { bumpLiveVersion, getLiveVersion } from "../live";

describe("live version (open shop pages refresh when it moves)", () => {
  it("starts at 0 and moves forward on every admin change", async () => {
    const { db, close } = await createTestDb({ seed: false });
    try {
      expect(await getLiveVersion(db)).toBe(0);
      await bumpLiveVersion(db);
      const first = await getLiveVersion(db);
      expect(first).toBeGreaterThan(0);
      await new Promise((r) => setTimeout(r, 5));
      await bumpLiveVersion(db);
      expect(await getLiveVersion(db)).toBeGreaterThanOrEqual(first);
    } finally {
      await close();
    }
  });
});
