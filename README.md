# Detroit Housing

Source for a mobile rental research application. The public repository contains no live inventory or application access link. The application uses a separate Worker and private storage. GitHub Actions does not deploy or collect data.

## Baseline

The v0.5.1 source commit is `a96f49062d36c3dcf5161903c07239cec60c7011`. The four frontend files and seven Worker modules matched the deployed files byte for byte. The entry point matched after substituting the inline geographic manifest for the JSON import. The original archive predates activation. Scheduled refresh acceptance is separate.

Historical logs, private replay tools and operational evidence are excluded. SHA256SUMS covers the imported code, tests and geographic assets. The 689 original binary tiles are packed together in geo/tiles.tar.gz. Extract from the repository root with `tar -xzf geo/tiles.tar.gz`. The edge test verifies every unpacked tile against geo/index.json.

## Validation and rollback

Hosted checks use Node 22, synthetic listings, mock transport and in-memory storage. They verify source integrity, filtering, ordering, reconciliation and geographic lookup. Browser acceptance is separate. Never include credentials, access paths, live listings or private snapshots in this repository, fixtures or logs.

For recovery, check out the pinned baseline commit in a separate worktree, verify SHA256SUMS and extract the tiles. Preserve subsequent history through a reviewed revert. Changing Git history does not roll back production. Any separately authorized deployment recovery must keep Worker and frontend assets together and preserve the private state and quota ledger.

## v0.5.3 property research candidate

Rent, type, district, distance and numeric facts precede the full address. Listing status has a separate line. Favorites still shows every saved home and retains the ordinary filters. Reset restores all defaults. The storage key, selection model, Worker, collection and geography are unchanged.

Year built follows area. The expanded distance label describes the existing straight-line band. Commute opens a Google Maps driving route from the formatted listing address to 2800 W Grand Blvd, Detroit, MI 48202. Map opens the property location. Find listing searches Zillow, Realtor.com, Redfin and Apartments.com via Google. Search address keeps the broader rental query. Neither search verifies an active listing. Links use the supplied address including any unit already present and send it to Google only when opened.

The hosted browser suite checks decoded destinations without following links and intercepts requests with synthetic responses. Its artifact contains the commit identity, responsive overview and state captures. Device acceptance, publication and refresh scheduling remain separate. The frozen parent is 31751c3163164e26d2c4d3803f1a8c987e323845. To discard this candidate, keep main at 301d6a02c9f274c445fb90e3daf02aedc7cb4e5a. No production rollback is needed for branch testing.
