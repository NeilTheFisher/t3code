import type { ReviewDiffPreviewInput, ReviewDiffPreviewSource } from "@t3tools/contracts/review";

/** The preview kinds the review sheet reads a section from on its own. */
export type ReviewPreviewSourceKind = "working-tree" | "branch-range" | "commit";

export type ReviewPreviewSource = ReviewDiffPreviewSource & {
  readonly kind: ReviewPreviewSourceKind;
};

/** The preview facts a file read needs, without the whole diff. */
export interface ReviewPreviewSourceRef {
  readonly kind: ReviewPreviewSourceKind;
  readonly baseRef: string | null;
  readonly mergeBase?: string;
}

export function commitReviewSectionId(commitSha: string): string {
  return `commit:${commitSha}`;
}

export function commitReviewPreviewInput(cwd: string, commitSha: string): ReviewDiffPreviewInput {
  return { cwd, sourceKind: "commit", commitSha };
}

/**
 * One file read for a section whose preview was too large to include every patch.
 * A commit needs its sha on both the preview and the file request; the server reads
 * the patch from that commit's parent.
 */
export function buildReviewFilePatchInput(input: {
  readonly cwd: string;
  readonly source: ReviewPreviewSourceRef;
  readonly commitSha?: string;
  readonly file: NonNullable<ReviewDiffPreviewInput["file"]>;
}): {
  readonly preview: ReviewDiffPreviewInput;
  readonly request: ReviewDiffPreviewInput & {
    readonly file: NonNullable<ReviewDiffPreviewInput["file"]>;
  };
} {
  const commit = input.commitSha === undefined ? {} : { commitSha: input.commitSha };
  return {
    preview: { cwd: input.cwd, sourceKind: input.source.kind, ...commit },
    request: {
      cwd: input.cwd,
      sourceKind: input.source.kind,
      ...commit,
      ...(input.source.baseRef ? { baseRef: input.source.baseRef } : {}),
      ...(input.source.mergeBase ? { mergeBase: input.source.mergeBase } : {}),
      file: input.file,
    },
  };
}
