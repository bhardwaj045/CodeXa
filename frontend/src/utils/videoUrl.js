/**
 * Parses any video URL (YouTube, Vimeo, Google Drive, or direct/uploaded video)
 * into a playable player descriptor for both Admin previews and Student learning.
 */
export const extractYouTubeId = (url) => {
  if (!url) return null;
  const trimmed = String(url).trim();
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m && m[1]) return m[1];
  }
  return null;
};

export const extractVimeoId = (url) => {
  if (!url) return null;
  const m = String(url).trim().match(/(?:vimeo\.com\/|player\.vimeo\.com\/video\/)(\d+)/);
  return m ? m[1] : null;
};

export const extractGoogleDriveId = (url) => {
  if (!url) return null;
  const trimmed = String(url).trim();
  const m1 = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1 && m1[1]) return m1[1];
  const m2 = trimmed.match(/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/);
  return m2 ? m2[1] : null;
};

export const parseVideoSource = (rawUrl, resolveTokenUrl = (u) => u) => {
  if (!rawUrl || !String(rawUrl).trim()) {
    return { kind: 'NONE', rawUrl: '' };
  }
  const trimmed = String(rawUrl).trim();

  const ytId = extractYouTubeId(trimmed);
  if (ytId) {
    return {
      kind: 'YOUTUBE',
      videoId: ytId,
      embedUrl: `https://www.youtube.com/embed/${ytId}?enablejsapi=1&rel=0&modestbranding=1`,
      rawUrl: trimmed,
    };
  }

  const vimeoId = extractVimeoId(trimmed);
  if (vimeoId) {
    return {
      kind: 'IFRAME',
      provider: 'Vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      rawUrl: trimmed,
    };
  }

  const driveId = extractGoogleDriveId(trimmed);
  if (driveId) {
    return {
      kind: 'IFRAME',
      provider: 'Google Drive',
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      rawUrl: trimmed,
    };
  }

  return {
    kind: 'HTML5',
    src: resolveTokenUrl(trimmed),
    rawUrl: trimmed,
  };
};
