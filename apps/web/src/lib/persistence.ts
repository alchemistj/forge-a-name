"use client";

import { useCallback, useEffect, useState } from "react";
import type { WordGroup } from "@forge/shared-types";
import type { CombinationOrderMode } from "@forge/shared-types";

const STORAGE_VERSION = 1;
const STORAGE_KEY = "forge-a-name:v1";

export type PersistedSettings = {
  version: number;
  favorites: string[];
  recentGroups: WordGroup[][];
  selectedTlds: string[];
  orderMode: CombinationOrderMode;
  allowHyphens: boolean;
  prefixes: string;
  suffixes: string;
  maxLabelLength: number;
  maxCandidates: number;
};

const DEFAULT_SETTINGS: PersistedSettings = {
  version: STORAGE_VERSION,
  favorites: [],
  recentGroups: [],
  selectedTlds: ["com"],
  orderMode: "current",
  allowHyphens: false,
  prefixes: "",
  suffixes: "",
  maxLabelLength: 63,
  maxCandidates: 500,
};

function load(): PersistedSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    if (parsed.version !== STORAGE_VERSION) {
      // Future migrations go here
      return { ...DEFAULT_SETTINGS, ...parsed, version: STORAGE_VERSION };
    }
    return { ...DEFAULT_SETTINGS, ...parsed, version: STORAGE_VERSION };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useLocalPersistence() {
  const [settings, setSettings] = useState<PersistedSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setSettings(load());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings, hydrated]);

  const toggleFavorite = useCallback((domain: string) => {
    setSettings((prev) => {
      const key = domain.toLowerCase();
      const exists = prev.favorites.includes(key);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((d) => d !== key)
          : [...prev.favorites, key],
      };
    });
  }, []);

  const saveRecentGroups = useCallback((groups: WordGroup[]) => {
    setSettings((prev) => {
      const snapshot = groups.map((g) => ({ ...g, words: [...g.words] }));
      const recent = [
        snapshot,
        ...prev.recentGroups.filter(
          (g) => JSON.stringify(g) !== JSON.stringify(snapshot),
        ),
      ].slice(0, 8);
      return { ...prev, recentGroups: recent };
    });
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<PersistedSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  return {
    settings,
    hydrated,
    toggleFavorite,
    saveRecentGroups,
    updateSettings,
    setSettings,
  };
}
