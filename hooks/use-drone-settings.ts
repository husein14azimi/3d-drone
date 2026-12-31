'use client';

import {useCallback, useSyncExternalStore} from 'react';
import {
  DEFAULT_DRONE_SETTINGS,
  DEFAULT_HUD_VISIBILITY,
  SETTINGS_STORAGE_KEY,
  loadStoredSettings,
  saveStoredSettings,
} from '@/lib/drone/settings';
import type {DroneSettings, HudVisibility} from '@/lib/drone/types';

let cachedSettings: DroneSettings = DEFAULT_DRONE_SETTINGS;
let cacheInitialized = false;
const listeners = new Set<() => void>();

function getSnapshot(): DroneSettings {
  if (!cacheInitialized && typeof window !== 'undefined') {
    cachedSettings = loadStoredSettings();
    cacheInitialized = true;
  }
  return cachedSettings;
}

function getServerSnapshot(): DroneSettings {
  return DEFAULT_DRONE_SETTINGS;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SETTINGS_STORAGE_KEY) {
      cachedSettings = loadStoredSettings();
      cacheInitialized = true;
      callback();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function emitChange(next: DroneSettings): void {
  cachedSettings = next;
  cacheInitialized = true;
  saveStoredSettings(next);
  listeners.forEach((l) => l());
}

export function useDroneSettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const updateSettings = useCallback((updater: (prev: DroneSettings) => DroneSettings) => {
    const current = getSnapshot();
    const next = updater(current);
    emitChange(next);
  }, []);

  const toggleHudItem = useCallback(
    (key: keyof HudVisibility) => {
      updateSettings((prev) => ({
        ...prev,
        hud: {
          ...prev.hud,
          [key]: !prev.hud[key],
        },
      }));
    },
    [updateSettings],
  );

  const resetDefaults = useCallback(() => {
    emitChange({
      ...DEFAULT_DRONE_SETTINGS,
      hud: {...DEFAULT_HUD_VISIBILITY},
    });
  }, []);

  return {settings, updateSettings, toggleHudItem, resetDefaults};
}
