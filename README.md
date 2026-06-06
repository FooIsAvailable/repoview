# Repoview

Repoview is a read-only Git commit and branch visualizer inspired by GitKraken's graph view.

Phase 1 reads a local cloned repository and renders recent commits, branches, tags, and merges. Phase 2 will add Forgejo/Gitea integration with bare repository and mirror-cache support.

## Development

```bash
npm install
npm run dev
```

The API runs on `http://localhost:4317` and the web app runs on `http://localhost:5173`.

## Forgejo/Gitea mode

Repoview can read a forge repository as a bare Git source:

```bash
FORGEJO_BASE_URL=https://git.example.com \
FORGEJO_API_TOKEN=... \
FORGEJO_REPO_ROOT=/var/lib/gitea/data/gitea-repositories \
npm run dev
```

Direct bare mode expects repositories at `<FORGEJO_REPO_ROOT>/<owner>/<repo>.git`.
When `FORGEJO_REPO_ROOT` is not configured, Repoview uses a temporary mirror cache:

```bash
FORGEJO_BASE_URL=https://git.example.com \
FORGEJO_API_TOKEN=... \
REPOVIEW_MIRROR_CACHE=/tmp/repoview-mirrors \
npm run dev
```

Forge links can point to `/forge/<owner>/<repo>`.
