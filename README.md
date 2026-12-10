> **December 2026 provider update:** Read [PROVIDER_UPDATE.md](PROVIDER_UPDATE.md) first. This supersedes older provider lists and setup instructions.

> **October 2026 API safety update:** The manual bulk platform checker is now **OFF by default**, owner-only, and requires shared Redis throttling before activation. See [SAFE_API_TRAFFIC_SETUP.md](SAFE_API_TRAFFIC_SETUP.md). The public provider SEARCH and AUTO IMPORT routes have separate traffic considerations.

> **18 October 2026:** Fixes for 120-result cap, provider mixing, PAW/AviSeek platform previews, and cramped avatar cards. See [AVATAR_RESULTS_FIX_OCT_2026.md](AVATAR_RESULTS_FIX_OCT_2026.md).

# Ava-Valt Web Admin V2

## What changed
- Next.js patched to `^16.0.10`.
- Removed deprecated no-op middleware.
- Removed four retired providers from active configuration.
- Standardized VRCX-style provider requests to `?search=...&n=...`.
- Provider health now reports working / blocked / rate-limited / unavailable.
- Explicit blocks are skipped; this project does not evade bans, access controls, or rate limits.
- Added manual **RUN AUTO IMPORT NOW**.
- Added Vercel Cron auto-import route.
- Auto-import deduplicates first and makes one GitHub database commit per run.

## Vercel environment variables
Set `GITHUB_TOKEN`, `ADMIN_PASSWORD`, `SESSION_SECRET`, and `CRON_SECRET` as **Secret** values.
The GitHub token should be fine-grained and limited to the Ava-Valt-Database repository with Contents read/write.

Optional:
- `AUTO_IMPORT_MAX_ADD=300`
- `AUTO_IMPORT_TERMS=avatar,fox,cat,dog,furry,cute,robot,dragon`

## Automatic schedule
`vercel.json` defaults to `15 3 * * *` (03:15 UTC daily), which is compatible with Vercel Hobby's daily cron restriction.
If your Vercel plan supports more frequent Cron Jobs, you can change the schedule.

## Safety
Do not put secrets in source code. Do not commit `.env.local`.
Providers that explicitly block this service should remain disabled/skipped rather than bypassed.

## Discord bot notification integration

The website now calls the Ava-Valt v2.12.0 bot after successful manual or automatic imports. See [WEBSITE_DISCORD_INTEGRATION.md](WEBSITE_DISCORD_INTEGRATION.md) for the deployment steps, WispByte HTTPS requirement, Vercel environment variables, fallback behavior, and testing.

## Automatic Platform Needs Review (5/hour, non-VRChat)

See [PLATFORM_AUTO_REVIEW.md](PLATFORM_AUTO_REVIEW.md). This opt-in worker
collects low-rate third-party metadata suggestions for owner review; it never
scrapes VRChat or publishes avatar platform changes without confirmation.

## Avatar sites and supported platforms

The retired search services have been removed from all active provider lists,
API routes, platform-repair lookups, and stored settings. An earlier saved
`auto-import-settings.json` is filtered at read/write time; the removed
providers cannot be re-enabled by stale settings. Existing GitHub avatar records
are **not** deleted or rewritten merely because they originally came from an
older provider.

**AviSeek** is a new enabled-by-default import provider using its official,
keyless catalog API: `GET /api/world/search?q=fox&limit=120`.
Exact-ID lookups use the documented `GET /api/world/avatars?ids=avtr_...` route,
which does not count a page view. The adapter handles `avatars` JSON records, reports provider errors, caches
successful searches for at least 60 seconds, and maps explicit `PC`, `Quest`
(`Android`) and `iOS` metadata without inferring missing builds. The importer
credits [AviSeek / VRChat Legends](https://aviseek.vrchatlegends.com/).
Its public API rules: https://aviseek.vrchatlegends.com/docs/.

**CuteNative** uses the documented native Cute Avatar Search API routes; its platform codes are normalized. **NSVRWorld** is an optional additional NekoSuneVR world-format search route, disabled until tested. Both are alternate API modes of existing catalogs, not separate databases. No live coverage is guaranteed. The GitHub write-back workflow remains unchanged.

To test a single source, choose **AVISEEK ONLY** in the import panel. On the
Needs Review page, choose **LOOK UP AVISEEK** for a single exact `avtr_` ID
before manually confirming the suggested platforms.

## Website versus Unity
The Unity client and a serverless Vercel function do not share an IP address,
network environment, authentication context or request headers. A provider may
allow Unity/VRCX desktop traffic while restricting server/cloud traffic. An
HTTP 400, 401, 403 or 429 cannot be solved by changing platform mapping or
adding an extra query parameter indiscriminately; follow the provider docs
and respect their rate limits/terms. This release improves local JSON parsing
and exposes per-provider results, but does not guarantee third-party access.

## Verification
Run `npm run test` for isolated mocked-network tests, and `npm run build`
with Node 20.9+ and installed dependencies to verify the Next.js compilation.
No live provider or GitHub writes are made by the test suite.

## Bulk import from Platform Needs Review

After manually checking platform compatibility, tick the supported PC,
Android and/or iOS boxes for the avatars you want to publish, then click
**IMPORT ALL TICKED (N)**. Selections persist while changing pages/searches
in the same browser session. The owner-only endpoint checks creator opt-outs,
validates each avatar against the active review queue and updates the live
GitHub database in groups of up to 50. Successful records are removed from
review; rejected ones remain. See `DEPLOY_THIS_UPDATE.md`.

## Checking many avatar platforms

In the manual search, use **SELECT ALL UNKNOWN** to select all loaded avatars with unknown platform labels, then **CHECK SELECTED PLATFORMS**. The check processes your entire selection in sequential 10-avatar requests, showing progress and offering a Stop button. See `BULK_PLATFORM_CHECK_FIX_OCT_2026.md` for details.

## Select all confirmed (known) avatars

The manual Smart Avatar Search results toolbar now has **SELECT ALL KNOWN (N)** between **SELECT THIS PAGE** and **SELECT ALL UNKNOWN**. It selects every *loaded* avatar with an explicitly reported PC, Android/Quest or iOS platform across search-result pages, not just the current page. It never infers a platform or calls external APIs. The button adds these avatars to your current selection; to select **only** known avatars, click **CLEAR SELECTION** first. The search-result limit still determines how many avatars have been loaded.
