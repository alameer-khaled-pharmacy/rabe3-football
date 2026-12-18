import { Capacitor, registerPlugin } from '@capacitor/core';

export interface UpdateCheck {
  updateAvailable: boolean;
  downloadUrl: string;
  releaseUpdatedAt: number;
  currentInstalledAt: number;
}

interface ApkUpdaterPlugin {
  check(): Promise<UpdateCheck>;
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<void>;
  downloadAndInstall(options: { url: string }): Promise<{ started: boolean; bytes: number }>;
}

const ApkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater');

export const updaterSupported = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export async function checkForUpdate(): Promise<UpdateCheck | null> {
  if (!updaterSupported()) return null;
  try {
    return await ApkUpdater.check();
  } catch {
    return null;
  }
}

export async function canInstallApk() {
  if (!updaterSupported()) return false;
  try {
    const res = await ApkUpdater.canInstall();
    return res.allowed;
  } catch {
    return false;
  }
}

export async function openInstallSettings() {
  if (!updaterSupported()) return;
  try {
    await ApkUpdater.openInstallSettings();
  } catch {
    /* ignore */
  }
}

export async function downloadAndInstall(url: string) {
  if (!updaterSupported()) return { started: false, bytes: 0 };
  return ApkUpdater.downloadAndInstall({ url });
}
