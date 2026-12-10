// AviSeek documents up to 500 IDs per world/avatars request. 100 keeps the
// encoded GET URL comfortably below common proxy URL limits (~4.4 KB).
export const PLATFORM_CHECK_BATCH_SIZE = 100;
export const PLATFORM_CHECK_SESSION_MAX = 1000;
export const PLATFORM_CHECK_INTERVAL_SECONDS = 10;
