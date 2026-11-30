declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export async function minimizeDesktopWindow(): Promise<void> {
  if (!isTauriDesktop()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeDesktopWindow(): Promise<void> {
  if (!isTauriDesktop()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().toggleMaximize();
}

export async function closeDesktopWindow(): Promise<void> {
  if (!isTauriDesktop()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

export interface GitHubUpdateInfo {
  available: boolean;
  versionOrBranch: string;
  summary: string;
  canSelfPull: boolean;
}

export async function checkGitHubUpdates(): Promise<GitHubUpdateInfo> {
  if (isTauriDesktop()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const status = await invoke<{
        is_git_checkout: boolean;
        current_branch: string;
        local_commit: string;
        remote_commit: string;
        behind_commits: u32;
        message: string;
      }>('native_check_git_update');
      if (status.is_git_checkout) {
        return {
          available: status.behind_commits > 0,
          versionOrBranch: `${status.current_branch} (${status.local_commit || 'HEAD'})`,
          summary: status.message,
          canSelfPull: status.behind_commits > 0,
        };
      }
    } catch {
      // Fallback to GitHub API check
    }
  }

  try {
    const resp = await fetch('https://api.github.com/repos/danilka-revin/ploter_a1/releases/latest');
    if (resp.ok) {
      const data = (await resp.json()) as { tag_name?: string; name?: string };
      const tag = data.tag_name ?? 'v0.4.0';
      return {
        available: tag !== 'v0.4.0',
        versionOrBranch: tag,
        summary: data.name ?? `Latest GitHub release ${tag}`,
        canSelfPull: false,
      };
    }
  } catch {
    // Offline mode
  }

  return {
    available: false,
    versionOrBranch: 'v0.4.0 (Native)',
    summary: 'Offline / Up to date with danilka-revin/ploter_a1',
    canSelfPull: false,
  };
}

type u32 = number;

export async function applyGitSelfUpdate(): Promise<string> {
  if (!isTauriDesktop()) {
    return 'Run `./run.sh --update` or `install-windows.cmd` to pull latest commits.';
  }
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('native_apply_git_update');
}

export async function saveBinaryFileNativeOrDownload(
  bytes: ArrayBuffer,
  defaultFilename: string,
  mime: string
): Promise<void> {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
