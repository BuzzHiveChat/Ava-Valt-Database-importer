> Historical notes: the December provider update supersedes provider names and endpoints below. See [PROVIDER_UPDATE.md](PROVIDER_UPDATE.md).

# Ava-Valt relaunch — importer update

## Deploy
1. Back up your current website repository. Extract the ZIP and replace the corresponding files in the existing repository (not inside a second nested folder).
2. Keep your existing Vercel environment variables, GitHub credentials and database repository. No database migration is needed for this code update.
3. Redeploy. Sign in as owner, stop auto importing while testing, and open **Auto Import Settings**. Enable VRCNDb or VRCove individually, save, then return to the dashboard and search a small batch (120). Check Source diagnostics before enabling another provider or scheduled imports.
4. Keep the retired avtrDB source disabled in this installation; no change to that prior decision. Extra platform lookup remains opt-in, owner-only, and requires existing Redis safety configuration.

## Changes
- New VRCNDb and VRCove source adapters, disabled by default until tested by the owner. They use the public VRCX-compatible interface; no account login or private avatar access.
- NekoSuneVR uses its documented public v1 search route and limit parameter.
- Confirmed results are ranked ahead of missing evidence before the display cap; selected platform matches rank first. Latest/random sorting is within those priority groups. Legacy providers may only support keyword discovery, so latest is based on timestamps returned, not a guaranteed global newest list.
- All-platform search initially displays both known and unknown; exact requested platform filters still exclude unknown. Typing a query selects Search mode. A no-confirmed result automatically disables the confirmed-only view. No platform is fabricated.
- Provider-by-provider counts, confirmed counts, blocked/rate-limited/unavailable/partial diagnostics, cache indicator, reset filters, copy ID, direct VRChat link and selected import count.
- Explicit private/blacklisted/unlisted/deleted search records rejected; existing GitHub import and creator opt-out review unchanged. Public catalog metadata can become stale; respect creator removal requests and provider terms.
- Recognise documented CuteDB platform codes and case-insensitive positive platform flags; only recognised performance grades count as evidence. A partial AviSeek rate limit preserves the first page and pauses further fresh searches for the affected provider. Manual search cooldown honours Retry-After when present. Existing auto-import/repair request policies are separate.

## Provider references
- https://db.vrcnext.com/ and https://db.vrcnext.com/faq/ — VRCNDb public index and VRCX integration. VRCX endpoint reported as https://db.vrcnext.com/api/vrcx by its developer; live response not verified here.
- https://vrcove.st/about — public avatar search and VRCX integration, https://vrcove.st/api/vrcx/avatars.
- https://vrcavatarsearch.nekosunevr.co.uk/apidocs — public /api/v1/avatars/search endpoint.
- https://avtr.icu/docs — platform codes and performance ratings.
- https://aviseek.vrchatlegends.com/docs/world-api — public catalog, limits and paging.

## Verification
Run `npm test`. This release was checked with mocked provider responses and a TypeScript JSX syntax parser. The environment has no live provider access or installed Next.js dependencies, so neither a live API test nor a full Next.js production build was performed. Test on your Vercel preview deployment before production. Existing provider availability is not guaranteed; blocked services are not bypassed.
