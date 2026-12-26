import type { VcsGraphCommit, VcsGraphRef, VcsGraphWorktree } from "@t3tools/contracts/git";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { buildCommitThreadLinks, type CommitThreadLinkThread } from "./commitThreadLinks";

const ref = (kind: VcsGraphRef["kind"], name: string): VcsGraphRef => ({ kind, name });

const commit = (sha: string, refs: ReadonlyArray<VcsGraphRef> = []): VcsGraphCommit => ({
  sha,
  parents: [],
  subject: `commit ${sha}`,
  authorName: "Author",
  authoredAt: DateTime.makeUnsafe("2026-12-07T00:00:00.000Z"),
  refs: [...refs],
});

const worktree = (overrides: Partial<VcsGraphWorktree>): VcsGraphWorktree => ({
  path: "/repos/example",
  branch: "main",
  head: "a".repeat(40),
  isMain: false,
  isCurrent: false,
  dirty: false,
  ...overrides,
});

const thread = (overrides: Partial<CommitThreadLinkThread>): CommitThreadLinkThread => ({
  threadId: "thread-1",
  title: "Fix login",
  branch: null,
  worktreePath: null,
  ...overrides,
});

describe("buildCommitThreadLinks", () => {
  it("links the thread whose checkout sits on a commit", () => {
    const sha = "a".repeat(40);
    const links = buildCommitThreadLinks({
      commits: [commit(sha)],
      worktrees: [worktree({ path: "/repos/worktrees/feature/", head: sha, branch: "feature" })],
      threads: [thread({ worktreePath: "/repos/worktrees/feature" })],
    });

    expect(links.get(sha)).toEqual([{ threadId: "thread-1", title: "Fix login" }]);
  });

  it("links the tip of the branch a thread is on", () => {
    const tip = "b".repeat(40);
    const older = "c".repeat(40);
    const links = buildCommitThreadLinks({
      commits: [commit(tip, [ref("branch", "feature")]), commit(older)],
      worktrees: [],
      threads: [thread({ branch: "feature" })],
    });

    expect(links.get(tip)).toEqual([{ threadId: "thread-1", title: "Fix login" }]);
    expect(links.has(older)).toBe(false);
  });

  it("shows one chip when the checkout and branch name the same commit", () => {
    const sha = "d".repeat(40);
    const links = buildCommitThreadLinks({
      commits: [commit(sha, [ref("branch", "feature")])],
      worktrees: [worktree({ path: "/repos/worktrees/feature", head: sha })],
      threads: [thread({ branch: "feature", worktreePath: "/repos/worktrees/feature" })],
    });

    expect(links.get(sha)).toHaveLength(1);
  });

  it("keeps every thread on the same commit, in thread order", () => {
    const sha = "e".repeat(40);
    const links = buildCommitThreadLinks({
      commits: [commit(sha, [ref("branch", "main")])],
      worktrees: [],
      threads: [
        thread({ threadId: "thread-1", title: "First", branch: "main" }),
        thread({ threadId: "thread-2", title: "Second", branch: "main" }),
      ],
    });

    expect(links.get(sha)?.map((link) => link.threadId)).toEqual(["thread-1", "thread-2"]);
  });

  it("ignores a checkout head the graph did not load", () => {
    const links = buildCommitThreadLinks({
      commits: [commit("f".repeat(40))],
      worktrees: [worktree({ path: "/repos/worktrees/feature", head: "1".repeat(40) })],
      threads: [thread({ worktreePath: "/repos/worktrees/feature" })],
    });

    expect(links.size).toBe(0);
  });

  it("does not treat remote refs as a thread's branch tip", () => {
    const sha = "2".repeat(40);
    const links = buildCommitThreadLinks({
      commits: [commit(sha, [ref("remote", "origin/feature")])],
      worktrees: [],
      threads: [thread({ branch: "origin/feature" })],
    });

    expect(links.size).toBe(0);
  });

  it("keeps the main checkout's head off threads that have no worktree", () => {
    const sha = "3".repeat(40);
    const links = buildCommitThreadLinks({
      commits: [commit(sha)],
      worktrees: [worktree({ path: "/repos/example", head: sha, isMain: true })],
      threads: [thread({ worktreePath: null })],
    });

    expect(links.size).toBe(0);
  });

  it("reads a long history once, linking only refs and checkout heads", () => {
    const commits = Array.from({ length: 1_000 }, (_, index) =>
      commit(index.toString(16).padStart(40, "0"), index === 999 ? [ref("branch", "main")] : []),
    );
    const links = buildCommitThreadLinks({
      commits,
      worktrees: [],
      threads: [thread({ branch: "main" })],
    });

    expect(links.size).toBe(1);
    expect(links.get(commits[999]!.sha)?.map((link) => link.threadId)).toEqual(["thread-1"]);
  });
});
