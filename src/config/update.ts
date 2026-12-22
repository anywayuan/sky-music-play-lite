// Default production update source. VITE_UPDATE_MANIFEST_URL can still
// override this URL for local testing with a manifest or GitHub release JSON.
export const UPDATE_MANIFEST_URL =
  import.meta.env.VITE_UPDATE_MANIFEST_URL ||
  "https://api.github.com/repos/anywayuan/sky-music-play-lite/releases/latest";

export const UPDATE_RELEASE_REDIRECT_URL =
  "https://github.com/anywayuan/sky-music-play-lite/releases/latest";

export const RELEASES_PAGE_URL =
  "https://github.com/anywayuan/sky-music-play-lite/releases";

export const ALLOWED_RELEASE_URL_PREFIX =
  "https://github.com/anywayuan/sky-music-play-lite/releases";

export const USER_MANUAL_URL =
  "https://www.kdocs.cn/l/ca0kaYgxB59Z";
