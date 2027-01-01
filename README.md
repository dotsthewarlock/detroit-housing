# Detroit Housing

Source for a mobile rental research application. The public repository contains no live inventory or application access link. The application uses a separate Worker and private storage. GitHub Actions does not deploy or collect data.

## Baseline

The v0.5.1 source commit is `a96f49062d36c3dcf5161903c07239cec60c7011`. The four frontend files and seven Worker modules matched the deployed files byte for byte. The entry point matched after substituting the inline geographic manifest for the JSON import. The original archive predates activation. Scheduled refresh acceptance is separate.

Historical logs, private replay tools and operational evidence are excluded. SHA256SUMS covers the imported code, tests and geographic assets. The 689 original binary tiles are packed together in geo/tiles.tar.gz. Extract from the repository root with `tar -xzf geo/tiles.tar.gz`. The edge test verifies every unpacked tile against geo/index.json.

## Validation and rollback

Hosted checks use Node 22, synthetic listings, mock transport and in-memory storage. They verify source integrity, filtering, ordering, reconciliation and geographic lookup. Browser acceptance is separate. Never include credentials, access paths, live listings or private snapshots in this repository, fixtures or logs.

For recovery, check out the pinned baseline commit in a separate worktree, verify SHA256SUMS and extract the tiles. Preserve subsequent history through a reviewed revert. Changing Git history does not roll back production. Any separately authorized deployment recovery must keep Worker and frontend assets together and preserve the private state and quota ledger.
