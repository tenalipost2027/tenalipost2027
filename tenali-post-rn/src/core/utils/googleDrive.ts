/** Utilities for turning public Google Drive file links into app-friendly URLs. */

export function isGoogleDriveUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'drive.google.com' || host.endsWith('.drive.google.com') ||
      host === 'docs.google.com' || host.endsWith('.docs.google.com');
  } catch {
    return false;
  }
}

export function extractGoogleDriveFileId(value: string | null | undefined): string | null {
  if (!value || !isGoogleDriveUrl(value)) return null;
  try {
    const url = new URL(value);
    const pathMatch = url.pathname.match(/\/(?:file|document)\/d\/([^/]+)/i);
    if (pathMatch?.[1]) return pathMatch[1];
    return url.searchParams.get('id') || null;
  } catch {
    return null;
  }
}

/** URL used by the embedded viewer. The Drive file must be shared as "Anyone with the link". */
export function toGoogleDrivePreviewUrl(value: string | null | undefined): string | null {
  const id = extractGoogleDriveFileId(value);
  return id ? `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview` : null;
}

/** URL used when a student is allowed to download a Drive-hosted PDF. */
export function toGoogleDriveDownloadUrl(value: string | null | undefined): string | null {
  const id = extractGoogleDriveFileId(value);
  return id ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}` : null;
}
