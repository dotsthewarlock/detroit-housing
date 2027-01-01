# Detroit Housing

Source for a mobile rental research application. The public repository contains no live inventory or application access link. The application uses a separate Worker and private storage. GitHub Actions does not deploy or collect data.

## Baseline

The v0.5.1 source commit is `a96f49062d36c3dcf5161903c07239cec60c7011`. The four frontend files and seven Worker modules matched the deployed files byte for byte. The entry point matched after substituting the inline geographic manifest for the JSON import. The original archive predates activation. Scheduled refresh acceptance is separate.

Historical logs, private replay tools and operational evidence are excluded. SHA256SUMS covers the imported code, tests and geographic assets. The 689 original binary tiles are packed together in geo/tiles.tar.gz. Extract from the repository root with `tar -xzf geo/tiles.tar.gz`. The edge test verifies every unpacked tile against geo/index.json.

## Validation and rollback

Hosted checks use Node 22, synthetic listings, mock transport and in-memory storage. They verify source integrity, filtering, ordering, reconciliation and geographic lookup. The same job captures synthetic browser evidence. Native acceptance is separate. Never include credentials, access paths, live listings or private snapshots in this repository, fixtures or logs.

For recovery, check out the pinned baseline commit in a separate worktree, verify SHA256SUMS and extract the tiles. Preserve subsequent history through a reviewed revert. Changing Git history does not roll back production. Any separately authorized deployment recovery must keep Worker and frontend assets together and preserve the private state and quota ledger.

## v0.5.5 district selector

Rent, type, district, distance and numeric facts precede the full address. Listing status has a separate line. Favorites still shows every saved home and retains the ordinary filters. Reset restores all defaults. The storage key, selection model, Worker, collection and geography are unchanged.

Target districts only limits the alphabetical choices in both District and Filters. Any covers the current scope. Changing scope retains a compatible choice and otherwise selects Any. In the quick menu, tap Any or a district to commit both values. Dismiss to cancel or reset to targets only and Any. The advanced sheet commits on Apply. Rent, beds and baths show the collection limits when unrestricted. These labels add no filters. Maximum rent and distance apply immediately. Beds and baths preview the ordinary result count until confirmed. Closing discards pending edits. Quick Reset clears only its category. The full sheet retains custom values, including area and property type.

Year built follows area. One card opens at a time. Distance styling and accessible labels preserve the straight-line band. Commute opens a Google Maps driving route from the formatted listing address to 2800 W Grand Blvd, Detroit, MI 48202. Map opens the property location. Listings searches Zillow, Realtor.com, Redfin and Apartments.com via Google. Search keeps the broader rental query. Neither search verifies an active listing. Links use the supplied address including any unit already present and send it to Google only when opened.

The hosted browser suite checks decoded destinations without following links and intercepts requests with synthetic responses. Its artifact contains the commit identity, responsive overview and state captures. Device acceptance, publication and refresh scheduling remain separate. The frozen parent is 1807f1bb89fb91f3dd7674fd56a7da7395dcb597. For a production rollback, restore the v0.5.4 Worker version `8a70958a-da68-4bfd-ab2d-759005b1ba3e` after verifying the current deployment and unchanged bindings. No storage migration is needed.
