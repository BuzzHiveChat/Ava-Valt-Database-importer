# December 2026 — Platform-first provider update

## Install
Replace the website source files with this ZIP and redeploy on Vercel. No new environment variables are needed. Stop scheduled import while testing. Saved provider settings are filtered against the new registry. Existing avatar records are preserved, even if their historical source has been removed.

## Active provider configurations
- AviSeek — documented public platform-rich API.
- CuteNative — new native API mode for Cute Avatar Search (`/search`, `/latest`, `/random`), with w/a/i platform codes. The routes and codes are documented; request parameters and live response schema still need validation in deployment.
- CuteDB — retained VRCX mode of the same catalog.
- NSVRWorld — new optional NekoSuneVR `/vrchat_world_search` API mode; enable in Auto Import Settings to test. Actual platform coverage and response structure need live validation.
- NSVR, PAW, VRCWB — retained; platform availability varies.

Removed from active search, settings, and enrichment: avtrDB, AvtrZip, VRCove, VRCNDb. Historical data is not deleted.

The dashboard now defaults to AviSeek and CuteNative, when enabled. Use PLATFORM-FIRST SOURCES to restore this selection; SELECT ALL ENABLED includes other sources. The existing 100-ID automatic check batches and shared Redis safety controls are retained. Unknown platforms remain unknown. Native platform-code parsing accepts explicit w/a/i combinations only; no letter-substring guesses.

## API sources
- https://aviseek.vrchatlegends.com/docs/reference
- https://avtr.icu/docs
- https://vrcavatarsearch.nekosunevr.co.uk/apidocs

No additional independent public database with a verified compatible platform metadata contract was found in this research. The two new API modes are alternate interfaces, not independent catalogs. Do not enable scheduled imports until you have tested their results. Check source diagnostics and use AviSeek only if a new mode is unavailable. Providers must respect public visibility, creator opt-outs, rate limits and API terms.

## Verification
80 mocked automated tests passed. JS/JSX syntax checked. No live provider calls, production build, GitHub changes or Vercel deployment were performed in this environment.
