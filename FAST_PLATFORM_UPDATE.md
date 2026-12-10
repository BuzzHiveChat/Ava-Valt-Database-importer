# Fast platform lookup update — December 2026

Replace the existing importer website files with this archive and redeploy.
The GitHub database structure, opt-outs and staff authentication are unchanged.

- Smart Search enables automatic follow-up by default **only if** the owner and
  existing shared Redis safety configuration permit it. Uncheck to disable it.
- Up to 1,000 loaded IDs can be checked in a single session. The separate
  **CHECK ALL MISSING** button starts or resumes the current list without selecting rows.
- The old 10-ID / 30-second checker is replaced by 100 IDs per request and a
  ten-second delay after uncached requests. A fully cached batch needs no delay.
- AviSeek documents a maximum of 500 IDs per world/avatars request. We cap at
  100 to keep GET URLs below common proxy size limits. A full 1,000-ID session
  needs at most ten provider lookups and nine ten-second waits, plus request time.
- Positive and negative results are cached separately for six hours and 30
  minutes respectively. The cache namespace was bumped to discard stale parser misses.
- Checks now recognise the same platform evidence as Smart Search, including
  known positive build performance ratings and explicit supported-platform flags.
- Missing evidence stays unknown. Private/unlisted results are not positive evidence.
  A provider error pauses the run and does not mark the unprocessed IDs checked.
- If all providers lack evidence, choose AviSeek only and check the source diagnostics.
  No provider can guarantee the compatibility of an avatar that is not in its public catalog.

## Setup
Existing `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` and
`SAFE_PLATFORM_VERIFY_ENABLED=true` are required for extra platform lookups.
No additional variables are needed. Sign in as the owner, search, and leave
that page open for the check to complete. A provider rate limit pauses the
session. Resume using CHECK ALL MISSING once the provider is available again.
Use SELECT ALL KNOWN to import only verified results.

## Testing
`npm test` exercises mocked providers, cache reuse, provider pauses, and all
1,000 IDs. This is not a live provider test or a full production build.

Documentation: https://aviseek.vrchatlegends.com/docs/reference
