import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { createMemoryStorage } from "./lib/storage";

const STORAGE_KEY = "t3code:sidebar-profiles:v1";

async function freshStore(initial?: string) {
  const storage = createMemoryStorage();
  if (initial !== undefined) storage.setItem(STORAGE_KEY, initial);
  vi.stubGlobal("window", { localStorage: storage });
  vi.resetModules();
  const { useSidebarProfilesStore } = await import("./sidebarProfilesStore");
  return { store: useSidebarProfilesStore, storage };
}

describe("sidebarProfilesStore", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a named profile with a default color and switches to it", async () => {
    const { store, storage } = await freshStore();
    const first = store.getState().createProfile(["env:p1"]);
    const second = store.getState().createProfile([]);

    expect(first.name).toBe("Profile 1");
    expect(second.name).toBe("Profile 2");
    expect(first.color).not.toBe("gray");
    expect(store.getState().activeProfileId).toBe(second.id);
    expect(store.getState().profiles.map((profile) => profile.projectKeys)).toEqual([
      ["env:p1"],
      [],
    ]);
    expect(JSON.parse((await storage.getItem(STORAGE_KEY)) ?? "{}")).toMatchObject({
      activeProfileId: second.id,
    });
  });

  it("updates fields and skips writes when nothing changed", async () => {
    const { store, storage } = await freshStore();
    const profile = store.getState().createProfile(["env:p1"]);
    const setItem = vi.spyOn(storage, "setItem");

    store.getState().updateProfile(profile.id, { name: "Work", projectKeys: ["env:p1", "env:p2"] });
    expect(store.getState().profiles[0]).toMatchObject({
      name: "Work",
      projectKeys: ["env:p1", "env:p2"],
    });
    expect(setItem).toHaveBeenCalledOnce();

    setItem.mockClear();
    store.getState().updateProfile(profile.id, { name: "Work", projectKeys: ["env:p1", "env:p2"] });
    expect(setItem).not.toHaveBeenCalled();
  });

  it("clears the active profile when the active one is deleted", async () => {
    const { store } = await freshStore();
    const first = store.getState().createProfile([]);
    const second = store.getState().createProfile([]);
    expect(store.getState().activeProfileId).toBe(second.id);

    store.getState().deleteProfile(first.id);
    expect(store.getState().activeProfileId).toBe(second.id);
    store.getState().deleteProfile(second.id);
    expect(store.getState().profiles).toEqual([]);
    expect(store.getState().activeProfileId).toBeNull();
  });

  it("drops an unknown active id and malformed entries from storage", async () => {
    const { store } = await freshStore(
      JSON.stringify({
        profiles: [
          { id: "a", name: "Work", color: "red", projectKeys: ["env:p1", 4] },
          { id: "b", name: "Bad color", color: "chartreuse", projectKeys: [] },
          { id: 3, name: "Broken" },
        ],
        activeProfileId: "missing",
      }),
    );

    expect(store.getState().profiles).toEqual([
      { id: "a", name: "Work", color: "red", projectKeys: ["env:p1"] },
      { id: "b", name: "Bad color", color: "gray", projectKeys: [] },
    ]);
    expect(store.getState().activeProfileId).toBeNull();
  });

  it("starts empty when stored JSON is corrupt", async () => {
    const { store } = await freshStore("{not json");
    expect(store.getState().profiles).toEqual([]);
    expect(store.getState().activeProfileId).toBeNull();
  });
});
