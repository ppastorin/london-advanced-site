---
name: la-safe-deployment
description: Safely release London Advanced repository changes through GitHub and Cloudflare. Use for any task that publishes, deploys, merges, releases, updates production content, changes generated deployment assets, or verifies a production rollout.
---

# Safe deployment

Release only the change authorised by the task. Treat every gate below as blocking.

## Mandatory environment preflight (before clone or fetch)

Run this gate in every fresh execution environment before the first Git network
operation. If there is no local checkout yet, read `AGENTS.md` and this skill via
the authorised GitHub connector. Repeat the preflight when the shell or certificate
configuration changes; a previous successful session is not evidence for a new one.

1. Confirm Git, Node.js and npm are available. Identify the environment-provided
   trusted CA bundle, normally `SSL_CERT_FILE`. If it is set, confirm it is a
   readable regular file and use it as `GIT_SSL_CAINFO` for Git in this session.
   Otherwise retain an already trusted runtime-provided `GIT_SSL_CAINFO` or the
   default system trust store. Do not trust a certificate obtained from the
   failing connection or an unverified download.
2. Require certificate verification and verify read-only access to the actual
   repository with `git ls-remote --exit-code <repository HTTPS URL> HEAD` before
   cloning. Use the same verified CA configuration for all subsequent Git network
   commands. This Bash example is the standard preflight for London Advanced:

   ```bash
   set -eu
   repo_url=https://github.com/ppastorin/london-advanced-site.git
   git --version
   node --version
   npm --version
   unset GIT_SSL_NO_VERIFY
   if [ -n "${SSL_CERT_FILE:-}" ]; then
     test -f "$SSL_CERT_FILE" && test -r "$SSL_CERT_FILE" || {
       printf 'Runtime CA bundle is not readable.\n' >&2
       exit 1
     }
     export GIT_SSL_CAINFO="$SSL_CERT_FILE"
   elif [ -n "${GIT_SSL_CAINFO:-}" ]; then
     test -f "$GIT_SSL_CAINFO" && test -r "$GIT_SSL_CAINFO" || {
       printf 'Configured Git CA bundle is not readable.\n' >&2
       exit 1
     }
   fi
   test "$(git -c http.sslVerify=true config --type=bool \
     --get-urlmatch http.sslVerify "$repo_url")" = true || {
     printf 'Git certificate verification is not enabled.\n' >&2
     exit 1
   }
   GIT_TERMINAL_PROMPT=0 git -c http.sslVerify=true \
     ls-remote --exit-code "$repo_url" HEAD
   ```

3. On success, use the same shell (or explicitly reapply the trusted CA configuration
   in each new shell), keep TLS verification enabled for clone/fetch/push, and
   proceed with the normal checkout and local tests below. Do not treat successful
   connector access or `ls-remote` alone as evidence that a clone or test completed.
4. On failure, identify whether certificate validation, connectivity, authentication,
   missing tools, checkout or dependency installation is actually blocked. Correct
   only the supported configuration using the runtime's trusted CA bundle, then
   retry the affected operation. Do not disable Git, npm or Node.js TLS validation,
   install an unverified certificate, bypass network restrictions, or expose secrets.
5. Request a narrowly scoped, explicit owner exception only if the required local
   checkout or full `npm test` remains impossible after these checks and safe
   corrective steps. Record the failure and what was attempted, propose the exact
   latest-head `Site safety checks` as a substitution for the unavailable local test
   where appropriate, and identify any other unverified gate. A build or test failure
   caused by the code is not an environment exception: fix it or stop. Do not proceed past a
   blocked gate without the required authority; never waive exact-head CI, Cloudflare
   verification, repository protections or applicable UI checks implicitly.

## Prepare

1. Read the root `AGENTS.md`, the relevant task state when one exists, and the files that
   define the affected build and tests.
2. After passing the mandatory environment preflight, start from the current `main`
   head on a scoped branch. Inspect the worktree first and preserve unrelated changes.
3. Define task-specific acceptance criteria. Keep source, generated output, tests and
   referenced assets in one atomic change.
4. During iteration, use `npm run test:changed -- --files <paths...>` when its mapping is
   applicable. Install the lockfile dependencies with `npm ci` when needed. Before
   opening the pull request, run the full `npm test`.

## Protect assets and generated output

- Do not edit generated files without updating their source when a source exists.
- If an API is used to create large binary blobs, send base64 chunks whose decoded size
  is divisible by three, concatenate them, and verify every returned blob SHA with
  `git hash-object <local-file>`.
- Build the complete commit before opening the pull request. Do not add missing assets in
  a later release.

## Review and merge

1. Inspect the final diff and changed-file manifest. It must contain every intended file
   and no unrelated file.
2. Open a pull request to `main`. Record its exact head SHA.
3. Wait for the latest `Site safety checks` run for that exact head SHA. Do not accept a
   green run for an earlier commit.
4. If a check fails, inspect the relevant failure, fix only an in-scope cause, rerun the
   full local test suite and repeat the exact-head check.
5. Merge only when the task authorises completion through production and every gate has
   passed. Never force-push, bypass a required check or weaken a ruleset to merge.

## Verify production

1. Production deployment is owned by `Workers Builds: london-advanced-site` after merge
   to `main`. Never run `wrangler deploy` or `npm run deploy` directly.
2. Wait for the Cloudflare check attached to the merge commit, not the pull-request head,
   to finish successfully.
3. Fetch the affected live route and exact asset or data URL. Confirm the expected bytes,
   identifiers or content and the user-visible page that consumes them.
4. For visible changes, apply `la-ui-validation` to the deployed route as well.
5. Report the pull request, merge commit, exact CI result, Cloudflare result, live checks
   and any unresolved exception. A successful build without a successful live readback is
   incomplete.

## Stop conditions

Leave production unchanged and report the blocker when the intended manifest is unclear,
tests fail, the exact-head check is missing, the Cloudflare build fails, live output does
not match the merge, or required authority is absent.
