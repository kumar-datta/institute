/** Some devices, such as iPhones, cannot show a page in full screen. */
export const hasFullScreen = () => document.fullscreenEnabled === true;

/** False when the browser could go full screen but did not. */
export async function enterFullScreen(): Promise<boolean> {
  if (!hasFullScreen() || document.fullscreenElement) return true;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {
    return false;
  }
  return document.fullscreenElement !== null;
}

export async function leaveFullScreen() {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
}
