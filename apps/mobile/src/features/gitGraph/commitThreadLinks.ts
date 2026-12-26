import type { VcsGraphCommit, VcsGraphWorktree } from "@t3tools/contracts/git";

/** The part of a thread shell a commit can be tied to. */
export interface CommitThreadLinkThread {
  readonly threadId: string;
  readonly title: string;
  readonly branch: string | null;
  readonly worktreePath: string | null;
}

export interface CommitThreadLink {
  readonly threadId: string;
  readonly title: string;
}

export type CommitThreadLinks = ReadonlyMap<string, ReadonlyArray<CommitThreadLink>>;

function normalizePath(path: string): string {
  const trimmed = path.trim().replace(/\/+$/, "");
  return trimmed.length > 0 ? trimmed : path;
}

/**
 * A commit belongs to a thread when a checkout for that thread sits on it, or when
 * it is the tip of the thread's branch. Threads without a worktree are not tied to
 * the main checkout's head; their branch tip links them instead.
 */
export function buildCommitThreadLinks(input: {
  readonly commits: ReadonlyArray<Pick<VcsGraphCommit, "sha" | "refs">>;
  readonly worktrees: ReadonlyArray<VcsGraphWorktree> | undefined;
  readonly threads: ReadonlyArray<CommitThreadLinkThread>;
}): CommitThreadLinks {
  const commitsInGraph = new Set(input.commits.map((commit) => commit.sha));
  const branchTips = new Map<string, string>();
  for (const commit of input.commits) {
    for (const ref of commit.refs) {
      if (ref.kind === "branch") {
        branchTips.set(ref.name, commit.sha);
      }
    }
  }

  const worktreesByPath = new Map<string, VcsGraphWorktree>();
  for (const worktree of input.worktrees ?? []) {
    const path = normalizePath(worktree.path);
    if (!worktreesByPath.has(path)) {
      worktreesByPath.set(path, worktree);
    }
  }

  const linksBySha = new Map<string, CommitThreadLink[]>();
  const linkedThreads = new Set<string>();
  const link = (sha: string | undefined, thread: CommitThreadLinkThread) => {
    if (sha === undefined || !commitsInGraph.has(sha)) {
      return;
    }
    const key = `${sha}:${thread.threadId}`;
    if (linkedThreads.has(key)) {
      return;
    }
    linkedThreads.add(key);
    const links = linksBySha.get(sha) ?? [];
    links.push({ threadId: thread.threadId, title: thread.title });
    linksBySha.set(sha, links);
  };

  for (const thread of input.threads) {
    const worktree =
      thread.worktreePath === null
        ? undefined
        : worktreesByPath.get(normalizePath(thread.worktreePath));
    link(worktree?.head, thread);
    if (thread.branch !== null) {
      link(branchTips.get(thread.branch), thread);
    }
  }

  return linksBySha;
}
