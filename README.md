# Potup landing page

Run `npm install`, then `npm run dev` for a local preview. Run `npm test`
and `npm run check` to verify the server and signup handler.

## Commits

`npm install` enables the Husky commit-message hook. Every commit must follow
Conventional Commits: `type(scope): description` (scope is optional), for example
`feat(waitlist): add signup validation` or `fix: correct mobile navigation`.
Use `!` before the colon for breaking changes. Allowed types are `build`, `chore`,
`ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, and `test`.
Keep headers within 100 characters and use a lowercase description.

GitHub Actions checks every new commit on pushes and pull requests, including
the initial commit. To block merges when validation fails, make the
`commitlint` check required in the GitHub ruleset for `main`. Use squash or
rebase merging so generated merge commits also follow the convention.

## Netlify

Connect this repository to Netlify. `netlify.toml` configures the build,
public assets, security headers, and the function serving `/api/waitlist`.
Set the Google Sheets variables listed in `.env.example` in Netlify's
environment settings with Functions scope. Never copy `.env.local` into
the published directory. `PUBLIC_SITE_URL`, if set, also needs Build scope.

If `/api/waitlist` returns 502, inspect Netlify's `waitlist` function logs.
The handler reports a safe diagnostic for key formatting, authentication,
permissions, missing spreadsheets, and invalid ranges without logging contact
details or credentials. Check the production environment values against
`.env.example`, including the exact tab name. The private key accepts actual
newlines or literal `\n` escapes; copied surrounding quotes are removed.
Redeploy after changing function environment variables.
See [Netlify's function environment variable documentation](https://docs.netlify.com/build/functions/environment-variables/).

CSP violations referencing `about:srcdoc` come from an embedded document.
This site does not create one. Recheck in a clean browser profile and open
the deployed URL directly to isolate injected preview or extension code.

The function uses Netlify's trusted `context.ip` for client identity.
Local Node requests use the socket address. Neither trusts client-supplied
forwarding headers. Netlify enforces ten requests per IP and domain over
three minutes across function instances (its maximum supported window).
Enforcement can lag by up to ten seconds. The handler additionally checks
ten attempts per fifteen minutes in memory; this longer window is best
effort on Netlify because instances do not share memory.
See [Netlify's rate limiting documentation](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/).

Google Sheets retry deduplication is persisted, but the write queue only
serialises writes within an instance. Simultaneous retries across instances
can still create duplicate rows; strict cross-instance deduplication would
require a datastore with atomic uniqueness.

Production builds enable indexing with `https://potup.comunalabs.com` as
the canonical origin. Deploy previews remain unindexed unless
`PUBLIC_SITE_URL` is explicitly set.
