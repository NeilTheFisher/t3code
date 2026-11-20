import { describe, expect, it } from "vite-plus/test";

import {
  buildReviewFilePatchInput,
  commitReviewPreviewInput,
  commitReviewSectionId,
} from "./commitReview";

const file = {
  path: "src/index.ts",
  previousPath: null,
  changeType: "change" as const,
  sourceKind: "commit" as const,
};

describe("commit review parameters", () => {
  it("reads a commit preview by sha, not by the thread's sections", () => {
    expect(commitReviewPreviewInput("/repos/example", "abc123")).toEqual({
      cwd: "/repos/example",
      sourceKind: "commit",
      commitSha: "abc123",
    });
  });

  it("keeps one section id per commit", () => {
    expect(commitReviewSectionId("abc123")).toBe("commit:abc123");
    expect(commitReviewSectionId("abc123")).not.toBe(commitReviewSectionId("abc124"));
  });

  it("passes the commit sha to both the preview and the file read", () => {
    const read = buildReviewFilePatchInput({
      cwd: "/repos/example",
      source: { kind: "commit", baseRef: "abc122" },
      commitSha: "abc123",
      file,
    });

    expect(read.preview).toEqual({
      cwd: "/repos/example",
      sourceKind: "commit",
      commitSha: "abc123",
    });
    expect(read.request).toEqual({
      cwd: "/repos/example",
      sourceKind: "commit",
      commitSha: "abc123",
      baseRef: "abc122",
      file,
    });
  });

  it("reads a branch section without inventing a commit sha", () => {
    const read = buildReviewFilePatchInput({
      cwd: "/repos/example",
      source: { kind: "branch-range", baseRef: "main", mergeBase: "def456" },
      file: { ...file, sourceKind: "branch-range" },
    });

    expect(read.preview).not.toHaveProperty("commitSha");
    expect(read.request).not.toHaveProperty("commitSha");
    expect(read.request).toMatchObject({ baseRef: "main", mergeBase: "def456" });
  });
});
