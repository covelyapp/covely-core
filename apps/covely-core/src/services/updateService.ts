import { fetch } from '@tauri-apps/plugin-http';

const VERSION_URL = 'https://covely.ourcrmonline.com/version.json';

export interface UpdateInfo {
  updateAvailable: boolean;
  latestVersion: string;
  currentVersion: string;
}

/**
 * Compares two semantic version strings.
 * Returns true if v1 > v2.
 */
function isNewerVersion(v1: string, v2: string): boolean {
  const parts1 = v1.split('.').map(Number);
  const parts2 = v2.split('.').map(Number);
  
  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;
    if (p1 > p2) return true;
    if (p1 < p2) return false;
  }
  return false;
}

export async function checkForUpdates(): Promise<UpdateInfo | null> {
  // Apple handles updates for the Mac App Store. Only prompt users on the standalone Stripe build.
  const rawChannel = import.meta.env.VITE_DISTRIBUTION_CHANNEL || 'stripe';
  if (rawChannel.trim().toLowerCase() !== 'stripe') {
    return null;
  }

  const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';

  try {
    const response = await fetch(VERSION_URL, {
      method: 'GET',
      headers: {
        'Cache-Control': 'no-cache'
      }
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const latestVersion = data.latest;

    if (!latestVersion) {
      return null;
    }

    const updateAvailable = isNewerVersion(latestVersion, currentVersion);

    return {
      updateAvailable,
      latestVersion,
      currentVersion
    };
  } catch (error) {
    // Fail silently so it never interrupts the app
    return null;
  }
}
