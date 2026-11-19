import { describe, expect, it } from "vite-plus/test";

import { SETTINGS_SEARCH_ITEMS } from "./settingsSearch";

// Every searchable settings entry must point at a real control: rebase merges can
// silently drop upstream's `{...searchableSetting(id)}` rows when the fork
// rewrote the region, which is how the context window indicator went missing.
const settingsSources = Object.entries(
  import.meta.glob("./**/*.{ts,tsx}", {
    query: "?raw",
    import: "default",
    eager: true,
  }) as Record<string, string>,
)
  .filter(([path]) => !path.includes(".test."))
  .map(([, source]) => source);

const renderedSettingIds = new Set<string>();
for (const source of settingsSources) {
  // `setting(id)` is the fork's wrapper that forwards to `searchableSetting`, so a
  // row written that way is just as real as one written with the long form.
  for (const match of source.matchAll(/searchableSetting\(\s*"([^"]+)"/g)) {
    if (match[1]) {
      renderedSettingIds.add(match[1]);
    }
  }
  // The panels spread the fork's `setting(id)`/`useTranslatedSearchableSetting()` rows,
  // which forward to `searchableSetting`; a spread of one is a real row too. The same
  // call also anchors a row by its `id`/`title` (`id={setting("app-version").id}`).
  for (const match of source.matchAll(/\bsetting\(\s*"([^"]+)"/g)) {
    if (match[1]) {
      renderedSettingIds.add(match[1]);
    }
  }
}

// Upstream anchors one search entry per keybinding command to that command's
// first row. The id is built at runtime (`keybindingSearchAnchorId`), so the
// literal scan above cannot see it; treat every `keybinding-*` entry as rendered
// only while the Keybindings page still references that helper.
const rendersKeybindingAnchors = settingsSources.some((source) =>
  source.includes("keybindingSearchAnchorId("),
);

// Upstream anchors one search entry per source control host to that host's
// settings form. The id is built at runtime (`sourceControlHostSettingsSearchId`),
// so the literal scan above cannot see it; treat every `source-control-host-*`
// entry as rendered only while the Source Control page still references that helper.
const rendersSourceControlHostAnchors = settingsSources.some((source) =>
  source.includes("sourceControlHostSettingsSearchId("),
);

// Search entries that intentionally have no rendered control: upstream rows the
// fork has not ported yet, plus anchor ids rendered without searchableSetting.
const NON_CONTROL_SEARCH_IDS = new Set<string>([
  // Server-scoped setting; the fork's unified settings do not carry it yet.
  "continue-threads-after-server-update",
  // Anchor ids (rendered with a raw id, not a searchableSetting row).
  "device-hosts",
  // Upstream anchors the device sources panel at `<SettingsSection id="device-sources">`.
  "device-sources",
  // Its row lives inside that panel, found by `targetId`.
  "device-platform-support",
  "browser-default-profile",
  // Upstream storage sections anchor to `<SettingsSection id="storage-…">`.
  "storage-worktrees",
  "storage-artifacts",
  // Upstream's OpenTelemetry section anchors to `<SettingsSection id="telemetry-export">`.
  "telemetry-export",
  // Upstream-only project/settings panels the fork has not ported yet.
  "project-defaults",
  // Anchored by `<SettingsSection id="project-repositories">` in that panel.
  "project-repositories",
  // Rendered as `<SettingsSearchTarget id="read-aloud">` inside the voice panel.
  "read-aloud",
  // Rendered as `<SettingsSection id="mcp-servers">` inside the tools panel.
  "mcp-servers",
  "project-overview",
  "default-model",
  "default-diff-file-state",
  "open-source-licenses",
  "automatic-pull",
  "project-actions",
]);

// Settings the fork relies on and must never lose to a merge. Kept separate from
// the general coverage check so a drop names the feature instead of an id list.
const FORK_CRITICAL_SETTING_IDS = [
  "composer-collapse",
  "proactive-panels",
  "skills-in-slash-menu",
] as const;

describe("settings search coverage", () => {
  it("renders a control for every searchable settings entry", () => {
    const missing = SETTINGS_SEARCH_ITEMS.filter((item) => {
      const { id } = item;
      const targetId = "targetId" in item ? item.targetId : undefined;
      if (renderedSettingIds.has(id) || NON_CONTROL_SEARCH_IDS.has(id)) return false;
      if (id.startsWith("keybinding-") && rendersKeybindingAnchors) return false;
      if (id.startsWith("source-control-host-") && rendersSourceControlHostAnchors) return false;
      // Some entries are search aliases whose row is anchored under `targetId`
      // (e.g. "environment-icon" -> "connections-environment").
      if (targetId !== undefined && renderedSettingIds.has(targetId)) return false;
      return true;
    }).map((item) => item.id);

    expect(missing).toEqual([]);
  });

  it("keeps the fork-critical settings wired so rebases cannot silently drop them", () => {
    const dropped = FORK_CRITICAL_SETTING_IDS.filter((id) => !renderedSettingIds.has(id));

    expect(dropped).toEqual([]);
  });

  it("does not allow a fork-critical setting to be excused as a non-control entry", () => {
    const excused = FORK_CRITICAL_SETTING_IDS.filter((id) => NON_CONTROL_SEARCH_IDS.has(id));

    expect(excused).toEqual([]);
  });
});
