import * as Effect from "effect/Effect";
import * as Migrator from "effect/sql/Migrator";
import * as SqlClient from "effect/sql/SqlClient";

type MigrationRow = { readonly id: number; readonly name: string };

// Published previews assigned V2 to 53, then 54: keep their schema and import
// progress while reserving the fork's ids. Every id here is offset by +2 because this
// fork shipped migrations 36 and 37 first (see Migrations.ts).
function v2PreviewId(history: ReadonlyArray<MigrationRow>): number | "invalid" | undefined {
  const later = history.filter((row) => row.id >= 55);
  const legacy = later.find(
    (row) => row.name === "OrchestrationV2" && (row.id === 55 || row.id === 56),
  );
  if (!legacy) return undefined;
  const valid = later.every(
    (row) =>
      row === legacy ||
      (legacy.id === 56 &&
        ((row.id === 55 && row.name === "PullRequestFilesViewed") ||
          (row.id === 57 && row.name === "RemoveRedundantProjectionIndexes"))),
  );
  return valid ? legacy.id : "invalid";
}

/** The history as startup's preview reconciliation leaves it, or null when startup rejects it. */
export function reconciledV2PreviewHistory(
  history: ReadonlyArray<MigrationRow>,
): ReadonlyArray<MigrationRow> | null {
  const previewId = v2PreviewId(history);
  if (previewId === undefined) return history;
  if (previewId === "invalid") return null;
  return [
    ...history.filter((row) => row.id < 55),
    { id: 55, name: "PullRequestFilesViewed" },
    { id: 56, name: "ProjectionThreadsAutoSettleDisabledAt" },
    { id: 57, name: "OrchestrationV2" },
    ...(history.some((row) => row.id === 57)
      ? [{ id: 58, name: "RemoveRedundantProjectionIndexes" }]
      : []),
  ];
}

export const reconcileV2PreviewMigration = Effect.fn("reconcileV2PreviewMigration")(function* () {
  const sql = yield* SqlClient.SqlClient;
  return yield* sql.withTransaction(
    Effect.gen(function* () {
      const tables = yield* sql`
        SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'effect_sql_migrations'
      `;
      if (tables.length === 0) return [];
      const history = yield* sql<{ readonly migration_id: number; readonly name: string }>`
        SELECT migration_id, name FROM effect_sql_migrations WHERE migration_id >= 55
      `;
      const previewId = v2PreviewId(
        history.map((row) => ({ id: row.migration_id, name: row.name })),
      );
      if (previewId === undefined) return [];
      if (previewId === "invalid") {
        return yield* new Migrator.MigrationError({
          kind: "BadState",
          message: "Cannot upgrade V2 preview with unexpected later migrations.",
        });
      }
      const executed: Array<readonly [number, string]> = [];
      if (previewId === 55) {
        const pullRequestFilesViewed = yield* Effect.promise(
          () => import("./Migrations/055_PullRequestFilesViewed.ts"),
        );
        yield* pullRequestFilesViewed.default;
        executed.push([55, "PullRequestFilesViewed"]);
      }
      const autoSettleDisabledAt = yield* Effect.promise(
        () => import("./Migrations/056_ProjectionThreadsAutoSettleDisabledAt.ts"),
      );
      yield* autoSettleDisabledAt.default;
      executed.push([56, "ProjectionThreadsAutoSettleDisabledAt"]);
      // Move the later entry first to avoid a primary-key collision.
      yield* sql`UPDATE effect_sql_migrations SET migration_id = 58 WHERE migration_id = 57 AND name = 'RemoveRedundantProjectionIndexes'`;
      yield* sql`UPDATE effect_sql_migrations SET migration_id = 57 WHERE migration_id = ${previewId} AND name = 'OrchestrationV2'`;
      if (previewId === 55) {
        yield* sql`INSERT INTO effect_sql_migrations (migration_id, name) VALUES (55, 'PullRequestFilesViewed')`;
      }
      yield* sql`INSERT INTO effect_sql_migrations (migration_id, name) VALUES (56, 'ProjectionThreadsAutoSettleDisabledAt')`;
      return executed;
    }),
  );
});
