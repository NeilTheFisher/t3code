import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/shell";
import { turnItemDetailRevision } from "@t3tools/client-runtime/work-log/item-detail";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  trimAsciiWhitespace,
  type RunId,
  type ThreadId,
  type TurnItemId,
} from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { withNewFilesFolded } from "./lib/diffCollapse";
import { resolveStorage } from "./lib/storage";

export interface ToolCallDiffTarget {
  readonly threadId: ThreadId;
  readonly itemId: TurnItemId;
  readonly revision: string;
}

export type DiffPanelSelection =
  | ({ kind: "tool-call" } & ToolCallDiffTarget)
  | { kind: "branch"; baseRef: string | null }
  | { kind: "unstaged" }
  /** Follows the thread's newest turn, falling back to the branch while it has none. */
  | { kind: "latest-turn" }
  | { kind: "commit"; sha: string; baseRef: string | null }
  | { kind: "commit-range"; from: string; to: string; label: string }
  | { kind: "submodule"; path: string; from: string; to: string | null; label: string }
  | { kind: "checkout-uncommitted"; cwd: string; label: string }
  | {
      kind: "turn";
      turnId: RunId;
      /** From the thread's folder, so a tracked repository's file carries that repository's folder. */
      filePath: string | null;
      revealRequestId: number;
      /** A turn diff section key to narrow to; absent shows every repository. */
      repository?: string;
    };

/** The scope picked last in the panel's menu; threads without their own pick open on it. */
export type DiffPanelDefaultScope = "branch" | "unstaged" | "latest-turn";

const DEFAULT_SELECTIONS: Record<DiffPanelDefaultScope, DiffPanelSelection> = {
  branch: { kind: "branch", baseRef: null },
  unstaged: { kind: "unstaged" },
  "latest-turn": { kind: "latest-turn" },
};

/**
 * Selections whose content comes from the git preview RPC. A new git-backed
 * scope must be added here, or the panel renders an empty diff for it.
 */
const GIT_DIFF_SELECTION_KINDS: ReadonlySet<DiffPanelSelection["kind"]> = new Set([
  "branch",
  "unstaged",
  "commit",
  "commit-range",
  "checkout-uncommitted",
]);

export function isGitDiffSelection(selection: DiffPanelSelection): boolean {
  return GIT_DIFF_SELECTION_KINDS.has(selection.kind);
}

/**
 * The scopes visited for a thread, so the panel can step back and forth. Held in
 * memory only: a reload starts a fresh trail rather than replaying old scopes.
 */
interface DiffPanelHistory {
  readonly entries: ReadonlyArray<DiffPanelSelection>;
  readonly index: number;
}

interface DiffPanelStoreState {
  byThreadKey: Record<string, DiffPanelSelection>;
  defaultScope: DiffPanelDefaultScope;
  branchBaseRefByThreadKey: Record<string, string | null>;
  /** A tracked repository the Git scopes read instead of the thread's folder. */
  gitRepositoryPathByThreadKey: Record<string, string>;
  historyByThreadKey: Record<string, DiffPanelHistory>;
  selectGitScope: (ref: ScopedThreadRef, scope: "branch" | "unstaged") => void;
  selectDefaultScope: (ref: ScopedThreadRef) => void;
  setDefaultScope: (scope: DiffPanelDefaultScope) => void;
  selectBranchBaseRef: (ref: ScopedThreadRef, baseRef: string | null) => void;
  selectToolCall: (ref: ScopedThreadRef, target: ToolCallDiffTarget) => void;
  selectCommitRange: (
    ref: ScopedThreadRef,
    range: { from: string; to: string; label: string },
  ) => void;
  selectSubmodule: (
    ref: ScopedThreadRef,
    range: { path: string; from: string; to: string | null; label: string },
  ) => void;
  selectCheckoutUncommitted: (
    ref: ScopedThreadRef,
    checkout: { cwd: string; label: string },
  ) => void;
  selectTurn: (ref: ScopedThreadRef, turnId: RunId, filePath?: string) => void;
  selectTurnRepository: (ref: ScopedThreadRef, turnId: RunId, repository: string | null) => void;
  /** Records the checkout the commit came from; null is the thread's folder. */
  selectCommit: (ref: ScopedThreadRef, sha: string, repositoryPath: string | null) => void;
  selectGitRepository: (ref: ScopedThreadRef, repositoryPath: string | null) => void;
  reconcileTurnSelection: (ref: ScopedThreadRef, availableTurnIds: ReadonlyArray<RunId>) => void;
  goBack: (ref: ScopedThreadRef) => void;
  goForward: (ref: ScopedThreadRef) => void;
  removeThread: (ref: ScopedThreadRef) => void;
}

function selectionKey(selection: DiffPanelSelection): string {
  return JSON.stringify(selection);
}

/** Records a newly chosen scope, dropping any forward trail it replaces. */
function pushHistory(
  history: Record<string, DiffPanelHistory>,
  threadKey: string,
  selection: DiffPanelSelection,
): Record<string, DiffPanelHistory> {
  const current = history[threadKey];
  const entries = current?.entries.slice(0, (current?.index ?? -1) + 1) ?? [];
  const last = entries[entries.length - 1];
  if (last !== undefined && selectionKey(last) === selectionKey(selection)) return history;
  return {
    ...history,
    [threadKey]: { entries: [...entries, selection], index: entries.length },
  };
}

/** Moves the history cursor and follows it with the thread's selection. */
function stepHistory(
  state: DiffPanelStoreState,
  ref: ScopedThreadRef,
  direction: -1 | 1,
): Partial<DiffPanelStoreState> {
  const threadKey = scopedThreadKey(ref);
  const history = state.historyByThreadKey[threadKey];
  if (history === undefined) return {};
  const index = history.index + direction;
  const selection = history.entries[index];
  if (selection === undefined) return {};
  return {
    byThreadKey: { ...state.byThreadKey, [threadKey]: selection },
    historyByThreadKey: { ...state.historyByThreadKey, [threadKey]: { ...history, index } },
  };
}

function normalizeBaseRef(baseRef: string | null): string | null {
  const normalized = baseRef === null ? null : trimAsciiWhitespace(baseRef);
  return normalized ? normalized : null;
}

function branchBaseRef(
  state: Pick<DiffPanelStoreState, "byThreadKey" | "branchBaseRefByThreadKey">,
  threadKey: string,
): string | null {
  const previous = state.byThreadKey[threadKey];
  return previous?.kind === "branch" || previous?.kind === "commit"
    ? previous.baseRef
    : (state.branchBaseRefByThreadKey[threadKey] ?? null);
}

function withGitRepositoryPath(
  byThreadKey: Record<string, string>,
  threadKey: string,
  repositoryPath: string | null,
): Record<string, string> {
  const { [threadKey]: _previous, ...rest } = byThreadKey;
  return repositoryPath === null ? rest : { ...rest, [threadKey]: repositoryPath };
}

function withScope(
  state: Pick<DiffPanelStoreState, "byThreadKey" | "branchBaseRefByThreadKey">,
  ref: ScopedThreadRef,
  scope: DiffPanelDefaultScope,
): Pick<DiffPanelStoreState, "byThreadKey" | "branchBaseRefByThreadKey"> {
  const threadKey = scopedThreadKey(ref);
  const previous = state.byThreadKey[threadKey];
  return {
    byThreadKey: {
      ...state.byThreadKey,
      [threadKey]:
        scope === "branch"
          ? { kind: "branch", baseRef: branchBaseRef(state, threadKey) }
          : { ...DEFAULT_SELECTIONS[scope] },
    },
    branchBaseRefByThreadKey:
      previous?.kind === "branch" || previous?.kind === "commit"
        ? { ...state.branchBaseRefByThreadKey, [threadKey]: previous.baseRef }
        : state.branchBaseRefByThreadKey,
  };
}

export const useDiffPanelStore = create<DiffPanelStoreState>()(
  persist(
    (set, get) => ({
      byThreadKey: {},
      defaultScope: "branch",
      branchBaseRefByThreadKey: {},
      gitRepositoryPathByThreadKey: {},
      historyByThreadKey: {},
      selectGitScope: (ref, scope) =>
        set((state) => {
          const next = withScope(state, ref, scope);
          const threadKey = scopedThreadKey(ref);
          return {
            ...next,
            historyByThreadKey: pushHistory(
              state.historyByThreadKey,
              threadKey,
              next.byThreadKey[threadKey]!,
            ),
          };
        }),
      selectDefaultScope: (ref) => set((state) => withScope(state, ref, state.defaultScope)),
      setDefaultScope: (defaultScope) => set({ defaultScope }),
      selectBranchBaseRef: (ref, baseRef) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          const normalizedBaseRef = normalizeBaseRef(baseRef);
          const selection: DiffPanelSelection = { kind: "branch", baseRef: normalizedBaseRef };
          return {
            byThreadKey: { ...state.byThreadKey, [threadKey]: selection },
            historyByThreadKey: pushHistory(state.historyByThreadKey, threadKey, selection),
            branchBaseRefByThreadKey: {
              ...state.branchBaseRefByThreadKey,
              [threadKey]: normalizedBaseRef,
            },
          };
        }),
      selectToolCall: (ref, target) =>
        set((state) => ({
          byThreadKey: {
            ...state.byThreadKey,
            [scopedThreadKey(ref)]: { kind: "tool-call", ...target },
          },
        })),
      selectCommitRange: (ref, range) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          const previous = state.byThreadKey[threadKey];
          const selection: DiffPanelSelection = {
            kind: "commit-range",
            from: range.from,
            to: range.to,
            label: range.label,
          };
          return {
            byThreadKey: { ...state.byThreadKey, [threadKey]: selection },
            historyByThreadKey: pushHistory(state.historyByThreadKey, threadKey, selection),
            // A commit range replaces the branch base ref, so the branch scope
            // keeps the base the user last chose once they leave the range.
            branchBaseRefByThreadKey:
              previous?.kind === "branch"
                ? { ...state.branchBaseRefByThreadKey, [threadKey]: previous.baseRef }
                : state.branchBaseRefByThreadKey,
          };
        }),
      selectSubmodule: (ref, range) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          const selection: DiffPanelSelection = {
            kind: "submodule",
            path: range.path,
            from: range.from,
            to: range.to,
            label: range.label,
          };
          return {
            byThreadKey: { ...state.byThreadKey, [threadKey]: selection },
            historyByThreadKey: pushHistory(state.historyByThreadKey, threadKey, selection),
          };
        }),
      selectCheckoutUncommitted: (ref, checkout) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          const selection: DiffPanelSelection = {
            kind: "checkout-uncommitted",
            cwd: checkout.cwd,
            label: checkout.label,
          };
          return {
            byThreadKey: { ...state.byThreadKey, [threadKey]: selection },
            historyByThreadKey: pushHistory(state.historyByThreadKey, threadKey, selection),
          };
        }),
      selectTurn: (ref, turnId, filePath) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          const previous = state.byThreadKey[threadKey];
          // Git reports paths with their edge whitespace; only a blank one means no file.
          const requestedPath = filePath !== undefined && filePath.trim() !== "" ? filePath : null;
          const selection: DiffPanelSelection = {
            kind: "turn",
            turnId,
            filePath: requestedPath,
            revealRequestId: previous?.kind === "turn" ? previous.revealRequestId + 1 : 1,
            // A requested file may sit outside the repository the view was narrowed to.
            ...(requestedPath === null &&
            previous?.kind === "turn" &&
            previous.repository !== undefined
              ? { repository: previous.repository }
              : {}),
          };
          return {
            byThreadKey: { ...state.byThreadKey, [threadKey]: selection },
            historyByThreadKey: pushHistory(state.historyByThreadKey, threadKey, selection),
          };
        }),
      selectTurnRepository: (ref, turnId, repository) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          const previous = state.byThreadKey[threadKey];
          const selection: DiffPanelSelection = {
            kind: "turn",
            turnId,
            filePath: null,
            revealRequestId: previous?.kind === "turn" ? previous.revealRequestId : 0,
            ...(repository === null ? {} : { repository }),
          };
          return {
            byThreadKey: { ...state.byThreadKey, [threadKey]: selection },
            historyByThreadKey: pushHistory(state.historyByThreadKey, threadKey, selection),
          };
        }),
      selectCommit: (ref, sha, repositoryPath) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          const baseRef = branchBaseRef(state, threadKey);
          return {
            byThreadKey: {
              ...state.byThreadKey,
              [threadKey]: { kind: "commit", sha, baseRef },
            },
            branchBaseRefByThreadKey: { ...state.branchBaseRefByThreadKey, [threadKey]: baseRef },
            gitRepositoryPathByThreadKey: withGitRepositoryPath(
              state.gitRepositoryPathByThreadKey,
              threadKey,
              repositoryPath,
            ),
          };
        }),
      selectGitRepository: (ref, repositoryPath) =>
        set((state) => ({
          gitRepositoryPathByThreadKey: withGitRepositoryPath(
            state.gitRepositoryPathByThreadKey,
            scopedThreadKey(ref),
            repositoryPath,
          ),
        })),
      goBack: (ref) => set((state) => stepHistory(state, ref, -1)),
      goForward: (ref) => set((state) => stepHistory(state, ref, 1)),
      reconcileTurnSelection: (ref, availableTurnIds) => {
        const state = get();
        const threadKey = scopedThreadKey(ref);
        const previous = state.byThreadKey[threadKey];
        const latestTurnId = availableTurnIds[0];
        if (previous?.kind !== "turn" || availableTurnIds.includes(previous.turnId)) return;
        if (latestTurnId === undefined) {
          set(withScope(state, ref, state.defaultScope));
          return;
        }
        set({
          byThreadKey: {
            ...state.byThreadKey,
            [threadKey]: { ...previous, turnId: latestTurnId },
          },
        });
      },
      removeThread: (ref) =>
        set((state) => {
          const threadKey = scopedThreadKey(ref);
          if (
            !(threadKey in state.byThreadKey) &&
            !(threadKey in state.branchBaseRefByThreadKey) &&
            !(threadKey in state.gitRepositoryPathByThreadKey)
          ) {
            return state;
          }
          const { [threadKey]: _removed, ...byThreadKey } = state.byThreadKey;
          const { [threadKey]: _removedHistory, ...historyByThreadKey } = state.historyByThreadKey;
          const { [threadKey]: _removedBaseRef, ...branchBaseRefByThreadKey } =
            state.branchBaseRefByThreadKey;
          const { [threadKey]: _removedRepository, ...gitRepositoryPathByThreadKey } =
            state.gitRepositoryPathByThreadKey;
          return {
            byThreadKey,
            branchBaseRefByThreadKey,
            gitRepositoryPathByThreadKey,
            historyByThreadKey,
          };
        }),
    }),
    {
      name: "t3code:diff-panel-state:v1",
      version: 2,
      storage: createJSONStorage(() =>
        resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined),
      ),
      partialize: (state) => ({
        byThreadKey: state.byThreadKey,
        defaultScope: state.defaultScope,
        branchBaseRefByThreadKey: state.branchBaseRefByThreadKey,
        gitRepositoryPathByThreadKey: state.gitRepositoryPathByThreadKey,
      }),
    },
  ),
);

interface DiffPanelSessionStoreState {
  collapsedFileKeysByScopeKey: Record<string, ReadonlySet<string>>;
  // Every file present at a fold change; a file outside it starts folded as the default says.
  knownFileKeysByScopeKey: Record<string, ReadonlySet<string>>;
  updateCollapsedFileKeys: (
    scopeKey: string,
    fileKeys: ReadonlyArray<string>,
    defaults: ReadonlySet<string>,
    update: (current: ReadonlySet<string>) => ReadonlySet<string>,
  ) => void;
  // Null follows the diffIgnoreWhitespace setting until the panel toggle is used.
  ignoreWhitespace: boolean | null;
  setIgnoreWhitespace: (ignoreWhitespace: boolean) => void;
}

// Session-only so folds and the whitespace toggle survive right-panel switches without
// changing reload defaults.
export const useDiffPanelSessionStore = create<DiffPanelSessionStoreState>()((set) => ({
  collapsedFileKeysByScopeKey: {},
  knownFileKeysByScopeKey: {},
  updateCollapsedFileKeys: (scopeKey, fileKeys, defaults, update) =>
    set((state) => {
      const current = withNewFilesFolded(
        state.collapsedFileKeysByScopeKey[scopeKey],
        state.knownFileKeysByScopeKey[scopeKey],
        defaults,
      );
      const next = update(current);
      if (next === current) return state;
      const known = state.knownFileKeysByScopeKey[scopeKey] ?? [];
      return {
        collapsedFileKeysByScopeKey: { ...state.collapsedFileKeysByScopeKey, [scopeKey]: next },
        knownFileKeysByScopeKey: {
          ...state.knownFileKeysByScopeKey,
          [scopeKey]: new Set([...known, ...fileKeys]),
        },
      };
    }),
  ignoreWhitespace: null,
  setIgnoreWhitespace: (ignoreWhitespace) => set({ ignoreWhitespace }),
}));

export function selectThreadDiffPanelSelection(
  state: Pick<DiffPanelStoreState, "byThreadKey" | "defaultScope">,
  ref: ScopedThreadRef | null | undefined,
  hasWorkingTreeChanges = false,
): DiffPanelSelection {
  const fallback = DEFAULT_SELECTIONS[state.defaultScope] ?? DEFAULT_SELECTIONS.branch;
  if (!ref) return fallback;
  const saved = state.byThreadKey[scopedThreadKey(ref)];
  if (saved) return saved;
  return hasWorkingTreeChanges && state.defaultScope === "branch"
    ? DEFAULT_SELECTIONS.unstaged
    : fallback;
}

export function selectThreadBranchBaseRef(
  state: Pick<DiffPanelStoreState, "byThreadKey" | "branchBaseRefByThreadKey">,
  ref: ScopedThreadRef | null | undefined,
): string | null {
  return ref ? branchBaseRef(state, scopedThreadKey(ref)) : null;
}

export function selectThreadGitRepositoryPath(
  state: Pick<DiffPanelStoreState, "gitRepositoryPathByThreadKey">,
  ref: ScopedThreadRef | null | undefined,
): string | null {
  return ref ? (state.gitRepositoryPathByThreadKey[scopedThreadKey(ref)] ?? null) : null;
}

export function resolveToolCallDiffTarget(
  target: ToolCallDiffTarget,
  items: ReadonlyArray<ThreadStructureVisibleTurnItem>,
): ToolCallDiffTarget {
  const row = items.find(
    (row) => row.sourceThreadId === target.threadId && row.sourceItemId === target.itemId,
  );
  if (row?.item.type !== "file_change") return target;
  const revision = turnItemDetailRevision(row.item);
  return revision === target.revision ? target : { ...target, revision };
}
