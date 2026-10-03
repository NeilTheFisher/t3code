import { assert, describe, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Migrator from "effect/sql/Migrator";
import * as SqlClient from "effect/sql/SqlClient";

import { migrationManifest, runMigrations } from "./Migrations.ts";
import PullRequestFilesViewed from "./Migrations/055_PullRequestFilesViewed.ts";
import RemoveRedundantProjectionIndexes from "./Migrations/058_RemoveRedundantProjectionIndexes.ts";
import OrchestrationV2 from "./Migrations/057_OrchestrationV2.ts";

// The V2 schema is unchanged from the published September 15–16 previews.
const seedPreview = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* runMigrations({ toMigrationInclusive: 54 });
  yield* Migrator.make({})({
    loader: Migrator.fromRecord({ "55_OrchestrationV2": OrchestrationV2 }),
  });
  yield* sql`
    INSERT INTO orchestration_v2_legacy_imports
      (thread_id, source_updated_at, shell_imported_at, transcript_imported_at, imported_message_count)
    VALUES ('preview-thread', '2026-09-15', '2026-09-15', '2026-09-16', 42)
  `;
  yield* sql`
    UPDATE effect_sql_migrations SET created_at = '2026-09-15 00:00:00' WHERE migration_id = 55
  `;
});

describe("V2 preview upgrade", () => {
  it.effect("upgrades a published preview without replaying V2 or losing import progress", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* seedPreview;
      const imports = yield* sql`SELECT * FROM orchestration_v2_legacy_imports`;
      assert.deepStrictEqual(yield* runMigrations(), [
        [55, "PullRequestFilesViewed"],
        [56, "ProjectionThreadsAutoSettleDisabledAt"],
        [58, "RemoveRedundantProjectionIndexes"],
        [59, "ScheduledTaskWebhooks"],
        [60, "WebhookRelayDeliveries"],
        [61, "McpAppModelContext"],
        [62, "ThreadSnapshotWindowIndexes"],
        [63, "PullRequestReviewGuides"],
        [64, "ThreadFailureLookupIndex"],
        [65, "DropUnusedV1Projections"],
        [66, "CanonicalizeThreadPullRequestLinks"],
        [67, "CodexUsageNativeTurnIndex"],
        [68, "RepairClientSettlementTimestamps"],
        [69, "WebhookDedupe"],
        [70, "ShellStopRequestIndex"],
        [71, "ThreadMessageSearch"],
        [72, "PeerLinks"],
        [73, "PeerLinkFence"],
        [74, "WaitingLinkRequestIndex"],
        [75, "ActiveTurnItemIndexes"],
        [76, "ExcludeAttachmentPlaceholdersFromSearch"],
        [77, "SubagentDeliveryState"],
        [78, "ProjectionProjectsPinArchive"],
        [79, "RepairBooleanSettledOverride"],
        [80, "DropOrchestrationEventCorrelationIndex"],
        [81, "DelegatedRecoveryIndexes"],
        [82, "ScheduledTaskThreadMode"],
        [83, "ProjectionMessageSearchText"],
        [84, "TurnItemConversationIndex"],
        [85, "CommandReadIndexes"],
        [86, "LastExecutedRunIndex"],
        [87, "TurnItemCounts"],
        [88, "QueuedTurnInputIndex"],
        [89, "ProjectionProjectsCustomTitle"],
        [90, "TurnItemTypeStatusIndex"],
        [91, "ShellThreadReadIndexes"],
        [92, "AuthConnectDevices"],
        [93, "AuthConnectDeniedRequests"],
        [94, "QueuedTurnInputIndexJsonValid"],
        [95, "ProviderTurnAttemptIndex"],
        [96, "TurnItemMessageOrdinalIndex"],
        [97, "TurnItemInlineWorkOutput"],
        [98, "RepairStaleTitleRegeneration"],
        [99, "IssueTrackerBindings"],
        [100, "ActiveShellIndexIndexes"],
        [101, "BackgroundRecoveryIndexes"],
        [102, "TurnStartReadIndexes"],
        [103, "DelegatedTaskReadIndexes"],
        [104, "IssueTrackerAdditionalScopes"],
        [105, "ProjectionProjectsTrackedFolders"],
        [106, "TaskFolders"],
        [107, "WorktreePathKeyIndex"],
        [108, "DeferredSlashCommandIndex"],
        [109, "AgentFeedback"],
        [110, "IssueTrackerAccounts"],
        [111, "Workflows"],
        [112, "SupersededRunAttemptIndex"],
        [113, "ThreadItemCounts"],
        [114, "LayoutCommandApprovals"],
        [115, "WorkflowSkippedRuns"],
        [116, "WorkflowRunIndexes"],
        [117, "WorkflowRunTags"],
        [118, "ForkHistoryMembership"],
        [119, "WorkflowMailSender"],
        [120, "WorkflowPools"],
        [121, "WorkflowRunSubject"],
        [122, "PeerLinkReachabilityErrors"],
        [123, "AgentFeedbackErrorCode"],
        [124, "WorkflowOpenedRunReceipts"],
        [125, "WorkflowRunTagIndex"],
        [126, "PullRequestThreadIndex"],
        [127, "WorkflowRunReferenceLookup"],
        [128, "ScheduledTaskPendingOutcome"],
        [129, "ScheduledRunPromptIndex"],
        [130, "RunRestartContinuationIndex"],
        [131, "PendingSettleScripts"],
        [132, "CleanMessageSearchIndex"],
        [133, "WorkflowRunResultPreviews"],
        [134, "DropCommandReceiptSequenceIndex"],
        [135, "StripStoredToolOutputImageBytes"],
        [136, "RefreshLinkLabelSearchText"],
        [137, "ScheduledTaskGateScript"],
        [138, "DropUnusedNodeAndTurnItemIndexes"],
        [139, "EffectClaimIndex"],
        [140, "ActiveShellIndexDelegatedFrom"],
        [141, "TurnItemFoldPlanningIndexes"],
        [142, "LimitRecoveryWakeIndex"],
        [143, "PendingHandoffIndex"],
        [144, "ThreadWorktreeLookupIndex"],
        [145, "IssueThreadIndex"],
        [146, "ScheduledTaskSendMode"],
        [147, "SubagentResultTransferIndex"],
        [148, "EffectOutboxPruneIndex"],
        [149, "WorkflowStepThreadIndex"],
        [150, "HomeWidgets"],
        [151, "HomeWidgetInlineWorkOutput"],
        [152, "ActiveThreadGroupIndex"],
        [153, "WebhookTaskDueIndex"],
        [154, "GuestShareLookupIndex"],
        [155, "RunUpdatedEventIndex"],
        [156, "WorkflowRunsByWorkflowIndex"],
        [157, "WorkflowExpiryIndexes"],
        [158, "WorkflowRunningStepIndex"],
        [159, "FreshContextRunIndex"],
        [160, "WorkflowRunsParentWaitIndex"],
        [161, "LiveRunForkIndex"],
        [162, "ProjectSettledThreadsIndex"],
        [163, "TimelineHistoryReadIndexes"],
        [164, "LegacyCommandReceiptsIndex"],
        [165, "ThreadMessageCjkSearch"],
        [166, "ProviderThreadNativeIdIndex"],
        [167, "ProviderTurnUsageIndex"],
        [168, "PendingMergeBackTransferIndex"],
        [169, "RemoteDelegatedTaskIndex"],
        [170, "TurnPlanningIndexes"],
      ]);
      assert.deepStrictEqual(yield* runMigrations(), []);
      assert.deepStrictEqual(yield* sql`SELECT * FROM orchestration_v2_legacy_imports`, imports);
      const history = yield* sql<{ readonly migration_id: number; readonly name: string }>`
        SELECT migration_id, name FROM effect_sql_migrations ORDER BY migration_id
      `;
      assert.deepStrictEqual(
        history.map((row) => [row.migration_id, row.name] as const),
        migrationManifest,
      );
      assert.deepStrictEqual(
        yield* sql`SELECT created_at FROM effect_sql_migrations WHERE migration_id = 57`,
        [{ created_at: "2026-09-15 00:00:00" }],
      );
      yield* sql`
        INSERT INTO pull_request_files_viewed
          (provider, host, repository, number, viewer, path, revision, viewed_at)
        VALUES ('github', 'github.com', 'owner/repo', 1, 'viewer', 'file.ts', 'revision', '2026-09-17')
      `;
      assert.strictEqual((yield* sql`SELECT * FROM pull_request_files_viewed`).length, 1);
    }).pipe(Effect.provide(NodeSqliteClient.layer({ filename: ":memory:" }))),
  );

  it.effect.each([false, true])(
    "upgrades preview migration 54 with index cleanup %s",
    (withIndexes) =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        yield* runMigrations({ toMigrationInclusive: 54 });
        yield* Migrator.make({})({
          loader: Migrator.fromRecord({
            "55_PullRequestFilesViewed": PullRequestFilesViewed,
            "56_OrchestrationV2": OrchestrationV2,
            ...(withIndexes
              ? { "57_RemoveRedundantProjectionIndexes": RemoveRedundantProjectionIndexes }
              : {}),
          }),
        });
        yield* runMigrations();
        assert.deepStrictEqual(yield* runMigrations(), []);
        const history = yield* sql<{
          readonly migration_id: number;
          readonly name: string;
        }>`SELECT migration_id, name FROM effect_sql_migrations ORDER BY migration_id`;
        assert.deepStrictEqual(
          history.map((row) => [row.migration_id, row.name] as const),
          migrationManifest,
        );
        const columns = yield* sql<{
          readonly name: string;
        }>`PRAGMA table_info(projection_threads)`;
        assert.ok(columns.some((column) => column.name === "auto_settle_disabled_at"));
      }).pipe(Effect.provide(NodeSqliteClient.layer({ filename: ":memory:" }))),
  );

  it.effect("rolls back schema and ledger together on failure and can retry", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* seedPreview;
      yield* sql`
        CREATE TRIGGER fail_preview_upgrade BEFORE INSERT ON effect_sql_migrations
        WHEN NEW.name = 'PullRequestFilesViewed'
        BEGIN SELECT RAISE(ABORT, 'injected failure'); END
      `;
      assert.ok(Exit.isFailure(yield* Effect.exit(runMigrations())));
      assert.deepStrictEqual(
        yield* sql`SELECT migration_id, name FROM effect_sql_migrations WHERE migration_id >= 55`,
        [{ migration_id: 55, name: "OrchestrationV2" }],
      );
      assert.deepStrictEqual(
        yield* sql`SELECT name FROM sqlite_master WHERE name = 'pull_request_files_viewed'`,
        [],
      );
      assert.strictEqual((yield* sql`SELECT * FROM orchestration_v2_legacy_imports`).length, 1);
      yield* sql`DROP TRIGGER fail_preview_upgrade`;
      assert.deepStrictEqual(yield* runMigrations(), [
        [55, "PullRequestFilesViewed"],
        [56, "ProjectionThreadsAutoSettleDisabledAt"],
        [58, "RemoveRedundantProjectionIndexes"],
        [59, "ScheduledTaskWebhooks"],
        [60, "WebhookRelayDeliveries"],
        [61, "McpAppModelContext"],
        [62, "ThreadSnapshotWindowIndexes"],
        [63, "PullRequestReviewGuides"],
        [64, "ThreadFailureLookupIndex"],
        [65, "DropUnusedV1Projections"],
        [66, "CanonicalizeThreadPullRequestLinks"],
        [67, "CodexUsageNativeTurnIndex"],
        [68, "RepairClientSettlementTimestamps"],
        [69, "WebhookDedupe"],
        [70, "ShellStopRequestIndex"],
        [71, "ThreadMessageSearch"],
        [72, "PeerLinks"],
        [73, "PeerLinkFence"],
        [74, "WaitingLinkRequestIndex"],
        [75, "ActiveTurnItemIndexes"],
        [76, "ExcludeAttachmentPlaceholdersFromSearch"],
        [77, "SubagentDeliveryState"],
        [78, "ProjectionProjectsPinArchive"],
        [79, "RepairBooleanSettledOverride"],
        [80, "DropOrchestrationEventCorrelationIndex"],
        [81, "DelegatedRecoveryIndexes"],
        [82, "ScheduledTaskThreadMode"],
        [83, "ProjectionMessageSearchText"],
        [84, "TurnItemConversationIndex"],
        [85, "CommandReadIndexes"],
        [86, "LastExecutedRunIndex"],
        [87, "TurnItemCounts"],
        [88, "QueuedTurnInputIndex"],
        [89, "ProjectionProjectsCustomTitle"],
        [90, "TurnItemTypeStatusIndex"],
        [91, "ShellThreadReadIndexes"],
        [92, "AuthConnectDevices"],
        [93, "AuthConnectDeniedRequests"],
        [94, "QueuedTurnInputIndexJsonValid"],
        [95, "ProviderTurnAttemptIndex"],
        [96, "TurnItemMessageOrdinalIndex"],
        [97, "TurnItemInlineWorkOutput"],
        [98, "RepairStaleTitleRegeneration"],
        [99, "IssueTrackerBindings"],
        [100, "ActiveShellIndexIndexes"],
        [101, "BackgroundRecoveryIndexes"],
        [102, "TurnStartReadIndexes"],
        [103, "DelegatedTaskReadIndexes"],
        [104, "IssueTrackerAdditionalScopes"],
        [105, "ProjectionProjectsTrackedFolders"],
        [106, "TaskFolders"],
        [107, "WorktreePathKeyIndex"],
        [108, "DeferredSlashCommandIndex"],
        [109, "AgentFeedback"],
        [110, "IssueTrackerAccounts"],
        [111, "Workflows"],
        [112, "SupersededRunAttemptIndex"],
        [113, "ThreadItemCounts"],
        [114, "LayoutCommandApprovals"],
        [115, "WorkflowSkippedRuns"],
        [116, "WorkflowRunIndexes"],
        [117, "WorkflowRunTags"],
        [118, "ForkHistoryMembership"],
        [119, "WorkflowMailSender"],
        [120, "WorkflowPools"],
        [121, "WorkflowRunSubject"],
        [122, "PeerLinkReachabilityErrors"],
        [123, "AgentFeedbackErrorCode"],
        [124, "WorkflowOpenedRunReceipts"],
        [125, "WorkflowRunTagIndex"],
        [126, "PullRequestThreadIndex"],
        [127, "WorkflowRunReferenceLookup"],
        [128, "ScheduledTaskPendingOutcome"],
        [129, "ScheduledRunPromptIndex"],
        [130, "RunRestartContinuationIndex"],
        [131, "PendingSettleScripts"],
        [132, "CleanMessageSearchIndex"],
        [133, "WorkflowRunResultPreviews"],
        [134, "DropCommandReceiptSequenceIndex"],
        [135, "StripStoredToolOutputImageBytes"],
        [136, "RefreshLinkLabelSearchText"],
        [137, "ScheduledTaskGateScript"],
        [138, "DropUnusedNodeAndTurnItemIndexes"],
        [139, "EffectClaimIndex"],
        [140, "ActiveShellIndexDelegatedFrom"],
        [141, "TurnItemFoldPlanningIndexes"],
        [142, "LimitRecoveryWakeIndex"],
        [143, "PendingHandoffIndex"],
        [144, "ThreadWorktreeLookupIndex"],
        [145, "IssueThreadIndex"],
        [146, "ScheduledTaskSendMode"],
        [147, "SubagentResultTransferIndex"],
        [148, "EffectOutboxPruneIndex"],
        [149, "WorkflowStepThreadIndex"],
        [150, "HomeWidgets"],
        [151, "HomeWidgetInlineWorkOutput"],
        [152, "ActiveThreadGroupIndex"],
        [153, "WebhookTaskDueIndex"],
        [154, "GuestShareLookupIndex"],
        [155, "RunUpdatedEventIndex"],
        [156, "WorkflowRunsByWorkflowIndex"],
        [157, "WorkflowExpiryIndexes"],
        [158, "WorkflowRunningStepIndex"],
        [159, "FreshContextRunIndex"],
        [160, "WorkflowRunsParentWaitIndex"],
        [161, "LiveRunForkIndex"],
        [162, "ProjectSettledThreadsIndex"],
        [163, "TimelineHistoryReadIndexes"],
        [164, "LegacyCommandReceiptsIndex"],
        [165, "ThreadMessageCjkSearch"],
        [166, "ProviderThreadNativeIdIndex"],
        [167, "ProviderTurnUsageIndex"],
        [168, "PendingMergeBackTransferIndex"],
        [169, "RemoteDelegatedTaskIndex"],
        [170, "TurnPlanningIndexes"],
      ]);
    }).pipe(Effect.provide(NodeSqliteClient.layer({ filename: ":memory:" }))),
  );

  it.effect("refuses unexpected later migrations without modifying their history", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* seedPreview;
      yield* sql`INSERT INTO effect_sql_migrations (migration_id, name) VALUES (56, 'UnknownFork')`;
      const history = yield* sql`SELECT * FROM effect_sql_migrations ORDER BY migration_id`;
      assert.ok(Exit.isFailure(yield* Effect.exit(runMigrations())));
      assert.deepStrictEqual(
        yield* sql`SELECT * FROM effect_sql_migrations ORDER BY migration_id`,
        history,
      );
    }).pipe(Effect.provide(NodeSqliteClient.layer({ filename: ":memory:" }))),
  );
});
