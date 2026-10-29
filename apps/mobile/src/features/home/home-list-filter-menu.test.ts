// oxlint-disable t3code/no-mock-soup-in-tests -- the Node test substitutes AppSymbol so native icon modules stay out of the menu logic.
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("../../components/ui/AppSymbol", () => ({ SymbolView: () => null }));

import { buildHomeListFilterMenuItems, UNSORTED_WORKSPACE_FILTER } from "./home-list-filter-menu";

const selectedOf = (item: unknown): boolean =>
  typeof item === "object" &&
  item !== null &&
  "selected" in item &&
  (item as { readonly selected?: boolean }).selected === true;

const workspaceItem = (selectedWorkspaceId: string | null) =>
  buildHomeListFilterMenuItems({
    environments: [],
    projects: [],
    workspaces: [
      { id: "work", name: "Work" },
      { id: "personal", name: "Personal" },
    ],
    selectedEnvironmentId: null,
    selectedProjectKey: null,
    selectedWorkspaceId,
    onEnvironmentChange: () => undefined,
    onProjectChange: () => undefined,
    onWorkspaceChange: () => undefined,
  }).find((item) => item.id === "workspace");

describe("buildHomeListFilterMenuItems workspaces", () => {
  it("lists every workspace with the selected one on", () => {
    const item = workspaceItem("work");
    if (item === undefined || !("items" in item)) throw new Error("no workspace submenu");

    expect(item.title).toBe("Workspace");
    expect(item.items.map((entry) => [entry.title, selectedOf(entry)])).toEqual([
      ["All workspaces", false],
      ["Work", true],
      ["Personal", false],
      ["Unsorted", false],
    ]);
  });

  it("selects all workspaces when none is chosen", () => {
    const item = workspaceItem(null);
    if (item === undefined || !("items" in item)) throw new Error("no workspace submenu");

    expect(selectedOf(item.items[0])).toBe(true);
  });

  it("offers Unsorted for threads with no workspace", () => {
    const item = workspaceItem(UNSORTED_WORKSPACE_FILTER);
    if (item === undefined || !("items" in item)) throw new Error("no workspace submenu");

    expect(item.items.map((entry) => [entry.title, selectedOf(entry)])).toEqual([
      ["All workspaces", false],
      ["Work", false],
      ["Personal", false],
      ["Unsorted", true],
    ]);
  });

  it("omits the submenu when no environment defines a workspace", () => {
    const items = buildHomeListFilterMenuItems({
      environments: [],
      projects: [],
      selectedEnvironmentId: null,
      selectedProjectKey: null,
      onEnvironmentChange: () => undefined,
      onProjectChange: () => undefined,
    });

    expect(items.some((item) => item.id === "workspace")).toBe(false);
  });
});
