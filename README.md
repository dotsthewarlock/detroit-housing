# Detroit Housing

Source for a mobile rental research application. The public repository contains no live inventory or application access link. The application uses a separate Worker and private storage. GitHub Actions does not deploy or collect data.

## Baseline

The v0.5.1 source commit is `a96f49062d36c3dcf5161903c07239cec60c7011`. The four frontend files and seven Worker modules matched the deployed files byte for byte. The entry point matched after substituting the inline geographic manifest for the JSON import. The original archive predates activation. Scheduled refresh acceptance is separate.

Historical logs, private replay tools and operational evidence are excluded. SHA256SUMS covers the imported code, tests and geographic assets. The 689 original binary tiles are packed together in geo/tiles.tar.gz. Extract from the repository root with `tar -xzf geo/tiles.tar.gz`. The edge test verifies every unpacked tile against geo/index.json.

## Validation and rollback

Hosted checks use Node 22, synthetic listings, mock transport and in-memory storage. They verify source integrity, filtering, ordering, reconciliation and geographic lookup. The same job captures synthetic browser evidence. Native acceptance is separate. Never include credentials, access paths, live listings or private snapshots in this repository, fixtures or logs.

For recovery, check out the pinned baseline commit in a separate worktree, verify SHA256SUMS and extract the tiles. Preserve subsequent history through a reviewed revert. Changing Git history does not roll back production. Any separately authorized deployment recovery must keep Worker and frontend assets together and preserve the private state and quota ledger.

## v0.5.6 unattended refresh candidate

G7 remains on hold. No schedule is installed by this repository. No UI, query or inventory contract changes. The existing scheduled handler supports a daily 12:00 UTC eligibility check (`0 12 * * *`). One deterministic Workflow ID per scheduled time, a second check inside collect, and a conditional R2 reservation precede any fetch. No provider retries. Actual cooldown is conservative, at least 48 hours from the attempt through settlement plus the next daily check. A delayed run may skip an extra day. The ledger counts attempts in (now − 32 days, now], retaining at most 45 with no automatic monthly reset. It requires exclusive provider use. External use or changed plan terms require suspension and reconciliation. A free allowance and uninterrupted service are not guaranteed.

### G7 runbook (separate authority required)

1. Check deployed identity, idle workflow, no cron, provider allowance and exclusive usage. Preserve the prior Worker version and read the private ledger with its ETag. Stop on drift. Keep collection disabled during transition.
2. In a trusted maintenance context with the existing bucket interface, call the exported store helper `migrate(db, expectedETag, nowMs)` once. Never expose a migration route. It accepts the reviewed two-attempt legacy shape, verifies initial history and last response metadata against the promoted ID, saves the exact prior bytes under a create-only content-addressed key, checks the digest and conditionally replaces the ledger. Repeating with the original ETag verifies the backup without resetting usage. Check timestamps, last slot, outcome, idle state and backup hash before proceeding.
3. Use the hosted-verified backend with unchanged assets, bindings, maps and secrets. Verify inventory and fallback. Enable the existing gate and daily trigger only under activation authority. Observe the first naturally eligible run, one reservation, complete extraction and spatial processing, conditional promotion, freshness and settlement. Never add a live smoke request.
4. A later daily tick reconciles only a confirmed terminal owner. Checksum-verified promotion wins even if closing failed. An absent response after interruption or completion without promotion puts acquisition on hold. Unknown, inaccessible and nonterminal instances keep ownership. Never force-clear on age. HTTP 401/403, 402 and 429 hold indefinitely. Reconcile account state and any provider backoff before explicit release. Three consecutive failures also hold. Resolve the cause and reconcile all attempts before clearing a hold by reviewed conditional write. Never remove charges. Ordinary failures keep existing inventory.
5. Rollback first removes the trigger, disables acquisition and drains or reconciles owners. Preserve the latest rolling ledger and its backup. Restore the paired v0.5.5 Worker and assets for read-only service. Schema 56 lacks legacy cycle fields so legacy reservations fail closed. Never overwrite later attempts with the old backup. Before any legacy collection, separately reconcile the provider cycle and every later attempt, retaining cooldown, holds and all charges. Otherwise keep scheduling off. Reapply the verified rolling version to resume with the retained ledger.

## v0.5.5 district selector

Rent, type, district, distance and numeric facts precede the full address. Listing status has a separate line. Favorites still shows every saved home and retains the ordinary filters. Reset restores all defaults. The storage key, selection model, Worker, collection and geography are unchanged.

Target districts only limits the alphabetical choices in both District and Filters. Any covers the current scope. Changing scope retains a compatible choice and otherwise selects Any. In the quick menu, tap Any or a district to commit both values. Dismiss to cancel or reset to targets only and Any. The advanced sheet commits on Apply. Rent, beds and baths show the collection limits when unrestricted. These labels add no filters. Maximum rent and distance apply immediately. Beds and baths preview the ordinary result count until confirmed. Closing discards pending edits. Quick Reset clears only its category. The full sheet retains custom values, including area and property type.

Year built follows area. One card opens at a time. Distance styling and accessible labels preserve the straight-line band. Commute opens a Google Maps driving route from the formatted listing address to 2800 W Grand Blvd, Detroit, MI 48202. Map opens the property location. Listings searches Zillow, Realtor.com, Redfin and Apartments.com via Google. Search keeps the broader rental query. Neither search verifies an active listing. Links use the supplied address including any unit already present and send it to Google only when opened.

The hosted browser suite checks decoded destinations without following links and intercepts requests with synthetic responses. Its artifact contains the commit identity, responsive overview and state captures. Device acceptance, publication and refresh scheduling remain separate. The frozen parent is 1807f1bb89fb91f3dd7674fd56a7da7395dcb597. For a production rollback, restore the v0.5.4 Worker version `8a70958a-da68-4bfd-ab2d-759005b1ba3e` after verifying the current deployment and unchanged bindings. No storage migration is needed.
