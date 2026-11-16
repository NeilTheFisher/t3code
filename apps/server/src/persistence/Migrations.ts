import * as Migrator from "effect/sql/Migrator";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as DatabaseMigrationProgress from "./DatabaseMigrationProgress.ts";
import {
  DATABASE_MIGRATION_PROGRESS_MESSAGE,
  DATABASE_MIGRATIONS_FINISHED_MESSAGE,
  DATABASE_MIGRATIONS_STARTED_MESSAGE,
} from "@t3tools/shared/databaseMigrationLog";
import { reconcileV2PreviewMigration } from "./reconcileV2PreviewMigration.ts";

import Migration0001 from "./Migrations/001_OrchestrationEvents.ts";
import Migration0002 from "./Migrations/002_OrchestrationCommandReceipts.ts";
import Migration0003 from "./Migrations/003_CheckpointDiffBlobs.ts";
import Migration0004 from "./Migrations/004_ProviderSessionRuntime.ts";
import Migration0005 from "./Migrations/005_Projections.ts";
import Migration0006 from "./Migrations/006_ProjectionThreadSessionRuntimeModeColumns.ts";
import Migration0007 from "./Migrations/007_ProjectionThreadMessageAttachments.ts";
import Migration0008 from "./Migrations/008_ProjectionThreadActivitySequence.ts";
import Migration0009 from "./Migrations/009_ProviderSessionRuntimeMode.ts";
import Migration0010 from "./Migrations/010_ProjectionThreadsRuntimeMode.ts";
import Migration0011 from "./Migrations/011_OrchestrationThreadCreatedRuntimeMode.ts";
import Migration0012 from "./Migrations/012_ProjectionThreadsInteractionMode.ts";
import Migration0013 from "./Migrations/013_ProjectionThreadProposedPlans.ts";
import Migration0014 from "./Migrations/014_ProjectionThreadProposedPlanImplementation.ts";
import Migration0015 from "./Migrations/015_ProjectionTurnsSourceProposedPlan.ts";
import Migration0016 from "./Migrations/016_CanonicalizeModelSelections.test.ts";
import Migration0017 from "./Migrations/017_ProjectionThreadsArchivedAt.ts";
import Migration0018 from "./Migrations/018_ProjectionThreadsArchivedAtIndex.ts";
import Migration0019 from "./Migrations/019_ProjectionSnapshotLookupIndexes.ts";
import Migration0020 from "./Migrations/020_AuthAccessManagement.ts";
import Migration0021 from "./Migrations/021_AuthSessionClientMetadata.ts";
import Migration0022 from "./Migrations/022_AuthSessionLastConnectedAt.ts";
import Migration0023 from "./Migrations/023_ProjectionThreadShellSummary.ts";
import Migration0024 from "./Migrations/024_BackfillProjectionThreadShellSummary.ts";
import Migration0025 from "./Migrations/025_CleanupInvalidProjectionPendingApprovals.ts";
import Migration0026 from "./Migrations/026_CanonicalizeModelSelectionOptions.ts";
import Migration0027 from "./Migrations/027_ProviderSessionRuntimeInstanceId.ts";
import Migration0028 from "./Migrations/028_ProjectionThreadSessionInstanceId.ts";
import Migration0029 from "./Migrations/029_ProjectionThreadDetailOrderingIndexes.ts";
import Migration0030 from "./Migrations/030_ProjectionThreadShellArchiveIndexes.ts";
import Migration0031 from "./Migrations/031_AuthAuthorizationScopes.test.ts";
import Migration0032 from "./Migrations/032_AuthPairingProofKeyThumbprint.ts";
import Migration0033 from "./Migrations/033_ProjectionThreadsSettled.ts";
import Migration0034 from "./Migrations/034_ProjectionThreadsSnoozed.ts";
import Migration0035 from "./Migrations/035_ProjectionThreadTitleRegeneration.ts";
// Ids 36 and 37 are fork migrations live databases already recorded; they are
// no-ops here so the runner's `id > max(...)` rule cannot skip upstream's own
// migrations, which therefore sit above 56. Upstream migrations that arrived
// after the fork's 121 are appended above it.
import AlreadyApplied0036 from "./Migrations/applied/Fork0036_ProjectionThreadPendingBackgroundTasks.ts";
import AlreadyApplied0037 from "./Migrations/applied/Fork0037_ProjectionThreadTasks.ts";
import Migration0038 from "./Migrations/038_ProjectionThreadsPinned.ts";
import Migration0039 from "./Migrations/039_ProjectionTurnsKeysetIndex.ts";
import Migration0040 from "./Migrations/040_ProjectionThreadsPinOrderKey.ts";
import Migration0041 from "./Migrations/041_ProjectionProjectsDefaultThreadEnvMode.ts";
import Migration0042 from "./Migrations/042_ProjectionProjectFaviconPath.ts";
import Migration0043 from "./Migrations/043_AuthSessionClientConnection.ts";
import Migration0044 from "./Migrations/044_ProjectionThreadLinkedPullRequest.ts";
import Migration0045 from "./Migrations/045_ProjectionThreadsUnsettledAt.ts";
import Migration0046 from "./Migrations/046_ClearAutomaticProjectModelDefaults.ts";
import Migration0047 from "./Migrations/047_ProjectionProjectsAutoPull.ts";
import Migration0048 from "./Migrations/048_RepairAutomaticSettlementTimestamps.ts";
import Migration0049 from "./Migrations/049_ProjectionProjectIcon.ts";
import Migration0050 from "./Migrations/050_ProjectionThreadBranchPullRequest.ts";
import Migration0051 from "./Migrations/051_ProjectionThreadsActiveOrderKey.test.ts";
import Migration0052 from "./Migrations/052_ProjectionThreadPullRequests.test.ts";
import Migration0053 from "./Migrations/053_ProjectionThreadMessageContext.test.ts";
import Migration0054 from "./Migrations/054_ProjectionThreadTitleState.ts";
import Migration0055 from "./Migrations/055_PullRequestFilesViewed.ts";
import Migration0056 from "./Migrations/056_ProjectionThreadsAutoSettleDisabledAt.test.ts";
import Migration0057 from "./Migrations/057_OrchestrationV2.ts";
import Migration0058 from "./Migrations/058_RemoveRedundantProjectionIndexes.ts";
import Migration0059 from "./Migrations/059_ScheduledTaskWebhooks.test.ts";
import Migration0060 from "./Migrations/060_WebhookRelayDeliveries.ts";
import Migration0061 from "./Migrations/061_McpAppModelContext.ts";
import Migration0062 from "./Migrations/062_ThreadSnapshotWindowIndexes.ts";
import Migration0063 from "./Migrations/063_PullRequestReviewGuides.ts";
import Migration0064 from "./Migrations/064_ThreadFailureLookupIndex.ts";
import Migration0065 from "./Migrations/065_DropUnusedV1Projections.ts";
import Migration0066 from "./Migrations/066_CanonicalizeThreadPullRequestLinks.ts";
import Migration0067 from "./Migrations/067_CodexUsageNativeTurnIndex.ts";
import Migration0068 from "./Migrations/068_RepairClientSettlementTimestamps.test.ts";
import Migration0069 from "./Migrations/069_WebhookDedupe.ts";
import Migration0070 from "./Migrations/070_ShellStopRequestIndex.ts";
import Migration0071 from "./Migrations/071_ThreadMessageSearch.test.ts";
import Migration0072 from "./Migrations/072_PeerLinks.ts";
import Migration0073 from "./Migrations/073_PeerLinkFence.ts";
import Migration0074 from "./Migrations/074_WaitingLinkRequestIndex.ts";
import Migration0075 from "./Migrations/075_ActiveTurnItemIndexes.ts";
import Migration0076 from "./Migrations/076_ExcludeAttachmentPlaceholdersFromSearch.ts";
import Migration0077 from "./Migrations/077_SubagentDeliveryState.test.ts";
import Migration0078 from "./Migrations/078_ProjectionProjectsPinArchive.ts";
import Migration0079 from "./Migrations/079_RepairBooleanSettledOverride.test.ts";
import Migration0080 from "./Migrations/080_DropOrchestrationEventCorrelationIndex.ts";
import Migration0081 from "./Migrations/081_DelegatedRecoveryIndexes.ts";
import Migration0082 from "./Migrations/082_ScheduledTaskThreadMode.ts";
import Migration0083 from "./Migrations/083_ProjectionMessageSearchText.test.ts";
import Migration0084 from "./Migrations/084_TurnItemConversationIndex.ts";
import Migration0085 from "./Migrations/085_CommandReadIndexes.ts";
import Migration0086 from "./Migrations/086_LastExecutedRunIndex.ts";
import Migration0087 from "./Migrations/087_TurnItemCounts.ts";
import Migration0088 from "./Migrations/088_QueuedTurnInputIndex.test.ts";
import Migration0089 from "./Migrations/089_ProjectionProjectsCustomTitle.ts";
import Migration0090 from "./Migrations/090_TurnItemTypeStatusIndex.ts";
import Migration0091 from "./Migrations/091_ShellThreadReadIndexes.ts";
import Migration0092 from "./Migrations/092_AuthConnectDevices.ts";
import Migration0093 from "./Migrations/093_AuthConnectDeniedRequests.ts";
import Migration0094 from "./Migrations/094_QueuedTurnInputIndexJsonValid.ts";
import Migration0095 from "./Migrations/095_ProviderTurnAttemptIndex.ts";
import Migration0096 from "./Migrations/096_TurnItemMessageOrdinalIndex.ts";
import Migration0097 from "./Migrations/097_TurnItemInlineWorkOutput.ts";
import Migration0098 from "./Migrations/098_RepairStaleTitleRegeneration.ts";
import Migration0099 from "./Migrations/099_IssueTrackerBindings.ts";
import Migration0100 from "./Migrations/100_TurnStartReadIndexes.test.ts";
import Migration0101 from "./Migrations/101_BackgroundRecoveryIndexes.ts";
import Migration0102 from "./Migrations/102_TurnStartReadIndexes.ts";
import Migration0103 from "./Migrations/103_DelegatedTaskReadIndexes.ts";
import Migration0104 from "./Migrations/104_IssueTrackerAdditionalScopes.test.ts";
import Migration0105 from "./Migrations/105_ProjectionProjectsTrackedFolders.ts";
import Migration0106 from "./Migrations/106_TaskFolders.ts";
import Migration0107 from "./Migrations/107_WorktreePathKeyIndex.ts";
import Migration0108 from "./Migrations/108_DeferredSlashCommandIndex.ts";
import Migration0109 from "./Migrations/109_AgentFeedback.ts";
import Migration0110 from "./Migrations/110_IssueTrackerAccounts.ts";
import Migration0111 from "./Migrations/111_Workflows.ts";
import Migration0112 from "./Migrations/112_SupersededRunAttemptIndex.ts";
import Migration0113 from "./Migrations/113_ThreadItemCounts.ts";
import Migration0114 from "./Migrations/114_LayoutCommandApprovals.ts";
import Migration0115 from "./Migrations/115_WorkflowSkippedRuns.ts";
import Migration0116 from "./Migrations/116_WorkflowRunIndexes.ts";
import Migration0117 from "./Migrations/117_WorkflowRunTags.ts";
import Migration0118 from "./Migrations/118_ForkHistoryMembership.test.ts";
import Migration0119 from "./Migrations/119_WorkflowMailSender.ts";
import Migration0120 from "./Migrations/120_WorkflowPools.ts";
import Migration0121 from "./Migrations/121_WorkflowRunSubject.ts";
import Migration0122 from "./Migrations/122_PeerLinkReachabilityErrors.ts";
import Migration0123 from "./Migrations/123_AgentFeedbackErrorCode.ts";
import Migration0124 from "./Migrations/124_WorkflowOpenedRunReceipts.ts";
import Migration0125 from "./Migrations/125_WorkflowRunTagIndex.ts";
import Migration0126 from "./Migrations/126_PullRequestThreadIndex.ts";
import Migration0127 from "./Migrations/127_WorkflowRunReferenceLookup.ts";
import Migration0128 from "./Migrations/128_ScheduledTaskPendingOutcome.ts";
import Migration0129 from "./Migrations/129_ScheduledRunPromptIndex.ts";
import Migration0130 from "./Migrations/130_RunRestartContinuationIndex.ts";
import Migration0131 from "./Migrations/131_PendingSettleScripts.ts";
import Migration0132 from "./Migrations/132_CleanMessageSearchIndex.ts";
import Migration0133 from "./Migrations/133_WorkflowRunResultPreviews.ts";
import Migration0134 from "./Migrations/134_DropCommandReceiptSequenceIndex.ts";
import Migration0135 from "./Migrations/135_StripStoredToolOutputImageBytes.ts";

const migrationEntries = [
  [1, "OrchestrationEvents", Migration0001],
  [2, "OrchestrationCommandReceipts", Migration0002],
  [3, "CheckpointDiffBlobs", Migration0003],
  [4, "ProviderSessionRuntime", Migration0004],
  [5, "Projections", Migration0005],
  [6, "ProjectionThreadSessionRuntimeModeColumns", Migration0006],
  [7, "ProjectionThreadMessageAttachments", Migration0007],
  [8, "ProjectionThreadActivitySequence", Migration0008],
  [9, "ProviderSessionRuntimeMode", Migration0009],
  [10, "ProjectionThreadsRuntimeMode", Migration0010],
  [11, "OrchestrationThreadCreatedRuntimeMode", Migration0011],
  [12, "ProjectionThreadsInteractionMode", Migration0012],
  [13, "ProjectionThreadProposedPlans", Migration0013],
  [14, "ProjectionThreadProposedPlanImplementation", Migration0014],
  [15, "ProjectionTurnsSourceProposedPlan", Migration0015],
  [16, "CanonicalizeModelSelections.test", Migration0016],
  [17, "ProjectionThreadsArchivedAt", Migration0017],
  [18, "ProjectionThreadsArchivedAtIndex", Migration0018],
  [19, "ProjectionSnapshotLookupIndexes", Migration0019],
  [20, "AuthAccessManagement", Migration0020],
  [21, "AuthSessionClientMetadata", Migration0021],
  [22, "AuthSessionLastConnectedAt", Migration0022],
  [23, "ProjectionThreadShellSummary", Migration0023],
  [24, "BackfillProjectionThreadShellSummary", Migration0024],
  [25, "CleanupInvalidProjectionPendingApprovals", Migration0025],
  [26, "CanonicalizeModelSelectionOptions", Migration0026],
  [27, "ProviderSessionRuntimeInstanceId", Migration0027],
  [28, "ProjectionThreadSessionInstanceId", Migration0028],
  [29, "ProjectionThreadDetailOrderingIndexes", Migration0029],
  [30, "ProjectionThreadShellArchiveIndexes", Migration0030],
  [31, "AuthAuthorizationScopes.test", Migration0031],
  [32, "AuthPairingProofKeyThumbprint", Migration0032],
  [33, "ProjectionThreadsSettled", Migration0033],
  [34, "ProjectionThreadsSnoozed", Migration0034],
  [35, "ProjectionThreadTitleRegeneration", Migration0035],
  [36, "ProjectionThreadPendingBackgroundTasks", AlreadyApplied0036],
  [37, "ProjectionThreadTasks", AlreadyApplied0037],
  [38, "ProjectionThreadsPinned", Migration0038],
  [39, "ProjectionTurnsKeysetIndex", Migration0039],
  [40, "ProjectionThreadsPinOrderKey", Migration0040],
  [41, "ProjectionProjectsDefaultThreadEnvMode", Migration0041],
  [42, "ProjectionProjectFaviconPath", Migration0042],
  [43, "AuthSessionClientConnection", Migration0043],
  [44, "ProjectionThreadLinkedPullRequest", Migration0044],
  [45, "ProjectionThreadsUnsettledAt", Migration0045],
  [46, "ClearAutomaticProjectModelDefaults", Migration0046],
  [47, "ProjectionProjectsAutoPull", Migration0047],
  [48, "RepairAutomaticSettlementTimestamps", Migration0048],
  [49, "ProjectionProjectIcon", Migration0049],
  [50, "ProjectionThreadBranchPullRequest", Migration0050],
  [51, "ProjectionThreadsActiveOrderKey.test", Migration0051],
  [52, "ProjectionThreadPullRequests.test", Migration0052],
  [53, "ProjectionThreadMessageContext.test", Migration0053],
  [54, "ProjectionThreadTitleState", Migration0054],
  [55, "PullRequestFilesViewed", Migration0055],
  [56, "ProjectionThreadsAutoSettleDisabledAt.test", Migration0056],
  [57, "OrchestrationV2", Migration0057],
  [58, "RemoveRedundantProjectionIndexes", Migration0058],
  [59, "ScheduledTaskWebhooks.test", Migration0059],
  [60, "WebhookRelayDeliveries", Migration0060],
  [61, "McpAppModelContext", Migration0061],
  [62, "ThreadSnapshotWindowIndexes", Migration0062],
  [63, "PullRequestReviewGuides", Migration0063],
  [64, "ThreadFailureLookupIndex", Migration0064],
  [65, "DropUnusedV1Projections", Migration0065],
  [66, "CanonicalizeThreadPullRequestLinks", Migration0066],
  [67, "CodexUsageNativeTurnIndex", Migration0067],
  [68, "RepairClientSettlementTimestamps.test", Migration0068],
  [69, "WebhookDedupe", Migration0069],
  [70, "ShellStopRequestIndex", Migration0070],
  [71, "ThreadMessageSearch.test", Migration0071],
  [72, "PeerLinks", Migration0072],
  [73, "PeerLinkFence", Migration0073],
  [74, "WaitingLinkRequestIndex", Migration0074],
  [75, "ActiveTurnItemIndexes", Migration0075],
  [76, "ExcludeAttachmentPlaceholdersFromSearch", Migration0076],
  [77, "SubagentDeliveryState.test", Migration0077],
  [78, "ProjectionProjectsPinArchive", Migration0078],
  [79, "RepairBooleanSettledOverride.test", Migration0079],
  [80, "DropOrchestrationEventCorrelationIndex", Migration0080],
  [81, "DelegatedRecoveryIndexes", Migration0081],
  [82, "ScheduledTaskThreadMode", Migration0082],
  [83, "ProjectionMessageSearchText.test", Migration0083],
  [84, "TurnItemConversationIndex", Migration0084],
  [85, "CommandReadIndexes", Migration0085],
  [86, "LastExecutedRunIndex", Migration0086],
  [87, "TurnItemCounts", Migration0087],
  [88, "QueuedTurnInputIndex.test", Migration0088],
  [89, "ProjectionProjectsCustomTitle", Migration0089],
  [90, "TurnItemTypeStatusIndex", Migration0090],
  [91, "ShellThreadReadIndexes", Migration0091],
  [92, "AuthConnectDevices", Migration0092],
  [93, "AuthConnectDeniedRequests", Migration0093],
  [94, "QueuedTurnInputIndexJsonValid", Migration0094],
  [95, "ProviderTurnAttemptIndex", Migration0095],
  [96, "TurnItemMessageOrdinalIndex", Migration0096],
  [97, "TurnItemInlineWorkOutput", Migration0097],
  [98, "RepairStaleTitleRegeneration", Migration0098],
  [99, "IssueTrackerBindings", Migration0099],
  [100, "TurnStartReadIndexes.test", Migration0100],
  [101, "BackgroundRecoveryIndexes", Migration0101],
  [102, "TurnStartReadIndexes", Migration0102],
  [103, "DelegatedTaskReadIndexes", Migration0103],
  [104, "IssueTrackerAdditionalScopes.test", Migration0104],
  [105, "ProjectionProjectsTrackedFolders", Migration0105],
  [106, "TaskFolders", Migration0106],
  [107, "WorktreePathKeyIndex", Migration0107],
  [108, "DeferredSlashCommandIndex", Migration0108],
  [109, "AgentFeedback", Migration0109],
  [110, "IssueTrackerAccounts", Migration0110],
  [111, "Workflows", Migration0111],
  [112, "SupersededRunAttemptIndex", Migration0112],
  [113, "ThreadItemCounts", Migration0113],
  [114, "LayoutCommandApprovals", Migration0114],
  [115, "WorkflowSkippedRuns", Migration0115],
  [116, "WorkflowRunIndexes", Migration0116],
  [117, "WorkflowRunTags", Migration0117],
  [118, "ForkHistoryMembership.test", Migration0118],
  [119, "WorkflowMailSender", Migration0119],
  [120, "WorkflowPools", Migration0120],
  [121, "WorkflowRunSubject", Migration0121],
  [122, "PeerLinkReachabilityErrors", Migration0122],
  [123, "AgentFeedbackErrorCode", Migration0123],
  [124, "WorkflowOpenedRunReceipts", Migration0124],
  [125, "WorkflowRunTagIndex", Migration0125],
  [126, "PullRequestThreadIndex", Migration0126],
  [127, "WorkflowRunReferenceLookup", Migration0127],
  [128, "ScheduledTaskPendingOutcome", Migration0128],
  [129, "ScheduledRunPromptIndex", Migration0129],
  [130, "RunRestartContinuationIndex", Migration0130],
  [131, "PendingSettleScripts", Migration0131],
  [132, "CleanMessageSearchIndex", Migration0132],
  [133, "WorkflowRunResultPreviews", Migration0133],
  [134, "DropCommandReceiptSequenceIndex", Migration0134],
  [135, "StripStoredToolOutputImageBytes", Migration0135],
] as const;

export const migrationManifest = migrationEntries.map(([id, name]) => [id, name] as const);

const makeMigrationLoader = (throughId?: number) =>
  Migrator.fromRecord(
    Object.fromEntries(
      migrationEntries
        .filter(([id]) => throughId === undefined || id <= throughId)
        .map(([id, name, migration]) => [`${id}_${name}`, migration]),
    ),
  );

// V2's schema migrations start at 57 in the fork's id space (upstream's 36/37
// were reclaimed by fork migrations, so every upstream id below 102 is shifted +2).
const FIRST_V2_MIGRATION_ID = 57;

export function skippedV2Migrations(
  recorded: ReadonlyArray<{ readonly id: number; readonly name: string }>,
  throughId?: number,
): string[] {
  const latestRecordedId = Math.max(0, ...recorded.map((row) => row.id));
  const recordedNames = new Map(recorded.map((row) => [row.id, row.name]));
  return migrationManifest.flatMap(([id, name]) => {
    if (
      id < FIRST_V2_MIGRATION_ID ||
      id > latestRecordedId ||
      (throughId !== undefined && id > throughId)
    )
      return [];
    const recordedName = recordedNames.get(id);
    return recordedName === name ? [] : [`${id}_${name} (recorded: ${recordedName ?? "nothing"})`];
  });
}

// Migrators skip ids up to the highest recorded; reject collisions that would skip V2 schema.
const assertV2MigrationsCanRun = Effect.fn("assertV2MigrationsCanRun")(function* (
  throughId?: number,
) {
  const sql = yield* SqlClient.SqlClient;
  const tables = yield* sql`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'effect_sql_migrations'
  `;
  if (tables.length === 0) return;
  const recorded = yield* sql<{
    readonly migration_id: number;
    readonly name: string;
  }>`SELECT migration_id, name FROM effect_sql_migrations`;
  const skipped = skippedV2Migrations(
    recorded.map((row) => ({ id: row.migration_id, name: row.name })),
    throughId,
  );
  const latestRecordedId = Math.max(0, ...recorded.map((row) => row.migration_id));
  if (skipped.length === 0) return;
  return yield* new Migrator.MigrationError({
    kind: "BadState",
    message: `This database's migration history would skip required schema migrations: ${skipped.join(", ")}. The migrator skips every id up to the highest recorded id (${latestRecordedId}), regardless of name. It was probably written by a different build. Start the build that wrote it, or report this migration history so an upgrade path can be added.`,
  });
});

export function skippedV2Migrations(
  recorded: ReadonlyArray<{ readonly id: number; readonly name: string }>,
  throughId?: number,
): string[] {
  const latestRecordedId = Math.max(0, ...recorded.map((row) => row.id));
  const recordedNames = new Map(recorded.map((row) => [row.id, row.name]));
  return migrationManifest.flatMap(([id, name]) => {
    if (
      id < FIRST_V2_MIGRATION_ID ||
      id > latestRecordedId ||
      (throughId !== undefined && id > throughId)
    )
      return [];
    const recordedName = recordedNames.get(id);
    return recordedName === name ? [] : [`${id}_${name} (recorded: ${recordedName ?? "nothing"})`];
  });
}

const latestMigrationId = Math.max(...migrationEntries.map(([id]) => id));

// Mirrors the Migrator, which runs only ids above the highest recorded, plus the V2-preview reconciliation.
export const hasPendingMigrations = Effect.fn("hasPendingMigrations")(function* () {
  const sql = yield* SqlClient.SqlClient;
  const tables = yield* sql`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'effect_sql_migrations'
  `;
  if (tables.length === 0) return true;
  const rows = yield* sql<{ readonly latestId: number | null; readonly previewRows: number }>`
    SELECT
      MAX(migration_id) AS latestId,
      SUM(name = 'OrchestrationV2' AND migration_id IN (53, 54)) AS previewRows
    FROM effect_sql_migrations
  `;
  const row = rows[0];
  return (row?.latestId ?? 0) < latestMigrationId || (row?.previewRows ?? 0) > 0;
});

const run = Migrator.make({});

export interface RunMigrationsOptions {
  readonly toMigrationInclusive?: number | undefined;
}

export const runMigrations = Effect.fn("runMigrations")(function* ({
  toMigrationInclusive,
}: RunMigrationsOptions = {}) {
  const progress = yield* Effect.serviceOption(DatabaseMigrationProgress.DatabaseMigrationProgress);
  // The desktop waits past its readiness budget until the finished line follows this one.
  const hasPending = yield* hasPendingMigrations();
  if (hasPending) yield* Effect.log(DATABASE_MIGRATIONS_STARTED_MESSAGE);
  const includesV2 =
    toMigrationInclusive === undefined || toMigrationInclusive >= FIRST_V2_MIGRATION_ID;
  // The reconcile takes the write lock; CLI startup must not contend with the server for a no-op.
  const previewMigrations = includesV2 && hasPending ? yield* reconcileV2PreviewMigration() : [];
  if (includesV2) {
    yield* assertV2MigrationsCanRun(toMigrationInclusive);
  }
  const sql = yield* SqlClient.SqlClient;
  const ledger = yield* sql`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'effect_sql_migrations'
  `;
  const [latest] =
    ledger.length === 0
      ? []
      : yield* sql<{
          readonly id: number | null;
        }>`SELECT MAX(migration_id) AS id FROM effect_sql_migrations`;
  const latestRecordedId = latest?.id ?? 0;
  const pending = migrationEntries.filter(
    ([id]) =>
      id > latestRecordedId && (toMigrationInclusive === undefined || id <= toMigrationInclusive),
  );
  // One transaction per migration: an index build on a large database can take minutes, and a
  // restart then resumes after the last finished migration instead of rolling all of them back.
  const executedMigrations: Array<readonly [id: number, name: string]> = [...previewMigrations];
  yield* Effect.gen(function* () {
    for (const [index, [id, name]] of pending.entries()) {
      if (Option.isSome(progress)) {
        yield* Ref.set(progress.value.current, { current: index + 1, total: pending.length });
      }
      if (latestRecordedId > 0) {
        yield* Effect.log(
          `${DATABASE_MIGRATION_PROGRESS_MESSAGE} (${index + 1} of ${pending.length})`,
        ).pipe(
          Effect.annotateLogs({
            migration: `${id}_${name}`,
            progress: `${index + 1} of ${pending.length}`,
          }),
        );
      }
      executedMigrations.push(...(yield* run({ loader: makeMigrationLoader(id) })));
    }
  }).pipe(
    Effect.ensuring(Option.isSome(progress) ? Ref.set(progress.value.current, null) : Effect.void),
  );
  const migrations = executedMigrations.map(([id, name]) => `${id}_${name}`);
  yield* migrations.length === 0
    ? Effect.logDebug("Database schema is current")
    : Effect.log(DATABASE_MIGRATIONS_FINISHED_MESSAGE).pipe(Effect.annotateLogs({ migrations }));

  const recorded = yield* sql<{
    readonly migration_id: number;
    readonly name: string;
  }>`SELECT migration_id, name FROM effect_sql_migrations`;
  const manifestNames = new Map<number, string>(migrationEntries.map(([id, name]) => [id, name]));
  const divergent = recorded.flatMap((row) => {
    const expected = manifestNames.get(row.migration_id);
    if (expected === undefined) {
      return [`${row.migration_id}:${row.name} (unknown to this build)`];
    }
    return expected === row.name
      ? []
      : [`${row.migration_id}:${row.name} (this build: ${expected})`];
  });
  if (divergent.length > 0) {
    yield* Effect.logWarning(
      "Database migration history diverges from this build; recorded migration ids are skipped, not reconciled by name.",
    ).pipe(Effect.annotateLogs({ divergent }));
  }
  return executedMigrations;
});
