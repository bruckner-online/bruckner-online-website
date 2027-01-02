# Bruckner online

Website for the Bruckner online project, deployed at <https://www.bruckner-online.at>.

## Research services and data sources

The website brings together several research services and datasets:

| Section                          | Service or data source                                                        | Integration                                                                                                                                                                                                                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lexikon                          | [Bruckner-Lexikon API](https://api-brucknerlex.acdh.oeaw.ac.at)               | Fetches lexicon articles and indexes at request time. Successful responses are cached in memory per server process: articles for 1 hour, indexes and author pages for 10 minutes.                                                                                                                 |
| Werkverzeichnis                  | [Werkverzeichnis Anton Bruckner (WAB)](https://dwab.acdh-dev.oeaw.ac.at)      | Embeds the external catalogue. `/werkverzeichnis/wab?WAB=wab-001` loads `wab-001.html`; without `WAB` it loads the catalogue navigation.                                                                                                                                                          |
| Chronologie                      | [Anton Bruckner Chronologie Datenbank](https://abcd.acdh-dev.oeaw.ac.at)      | Embedded in the `forschung/chronologie-datenbank` content page.                                                                                                                                                                                                                                   |
| Manuscripts, first editions, AGA | [IIIF Presentation service](https://iiifpresentation.acdh.oeaw.ac.at)         | Displays digitised sources in Mirador. Manuscripts (`/handschriften`) use manifests under `bruckner/<siglum>`. First editions (`/erstdrucke?wabId=`) and the Alte Gesamtausgabe (`/aga?aga=`) use `bruckner/drucke/<id>`, with identifiers such as `WAB001`, `WAB083_1`, `WAB084,1`, and `AGA15`. |
| Kopisten                         | [bruckner-kopisten-data](https://github.com/acdh-oeaw/bruckner-kopisten-data) | Downloads XML data and generates the edition locally using Java, Ant, and Saxon in Docker. See [Kopisten edition data](#kopisten-edition-data).                                                                                                                                                   |
| Bibliography                     | Local JSON database export and a configured Typesense instance                | Imports the export into Typesense for frontend search. See [Bibliography search](#bibliography-search).                                                                                                                                                                                           |

### Supporting services

| Service                                                 | Used for                                                              | Configuration                                          | When                                                                                     |
| ------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [ACDH imprint service](https://imprint.acdh.oeaw.ac.at) | Imprint page text                                                     | `PUBLIC_IMPRINT_SERVICE_BASE_URL`, `PUBLIC_REDMINE_ID` | Build time: `/impressum` is prerendered, so the build needs the service to be reachable. |
| Matomo                                                  | Analytics                                                             | `PUBLIC_MATOMO_BASE_URL`, `PUBLIC_MATOMO_ID`           | In the browser                                                                           |
| SMTP server                                             | Contact form delivery                                                 | `EMAIL_SMTP_*`, `EMAIL_CONTACT_ADDRESS`                | Request time                                                                             |
| GitHub                                                  | Content editing at `/admin`, and content of pages rendered on request | `CMS_*`                                                | Request time. See [Content](#content).                                                   |
| imgproxy and S3 bucket                                  | Lexikon article images                                                | `IMGPROXY_*`, `S3_BUCKET_NAME`                         | In the browser. See [Lexikon images](#lexikon-images).                                   |

### When a service is unavailable

| Service       | What visitors see                                                                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lexikon API   | An error message with a retry link that keeps the current filters. Failed responses are not cached.                                                      |
| Typesense     | A "search unavailable" message with a retry button. An outage is never shown as zero results.                                                            |
| IIIF          | A "digitised sources unavailable" message with a retry button when the first manifest cannot load. After startup, Mirador handles image failures itself. |
| WAB catalogue | The catalogue's own error inside the embed, with a direct link to the catalogue above it.                                                                |
| Chronologie   | The database's own error inside the embed. There is no fallback link.                                                                                    |

### Embedding external pages

Content pages embed external tools with the "Embed" block. The external host must allow being
framed: no `X-Frame-Options: DENY` or `SAMEORIGIN`, and no `frame-ancestors` policy that excludes
this site.

### URLs of the previous site

URLs of the previous site are still linked from elsewhere. Redirect them permanently (301) instead
of recreating pages:

- URLs matched by pattern or query parameter (`/ABLO_<id>`, `/wab-<nnn>`, `/miradorAGA.php?AGA=`,
  `/miradorDrucke.php?WAB=`) are redirected in `src/middleware.ts`.
- Fixed paths, including pages moved or removed in the CMS, are redirected in `redirects` in
  `astro.config.ts`.

Content links to current, relative URLs. `e2e/tests/app/legacy-urls.test.ts` covers the redirects.
Links, and navigation entries, which reference a page in the CMS follow when its path changes, but
links from other websites need a redirect.

## Source layout

Astro routes live in `src/pages/`. Research implementations are grouped in `src/features/`:

| Feature             | Contents                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------- |
| `lexicon`           | API client, indexes, search form, citations, navigation, and layout.                          |
| `kopisten`          | Copyist selection, edition tables and maps, language toggle, navigation, layouts, and footer. |
| `bibliography`      | Search UI, Typesense schema, indexing script, and database export.                            |
| `digitised-sources` | Mirador viewer and the signature-to-WAB mapping used by manuscripts, first editions, and AGA. |
| `contact`           | Form validation, submission outcomes, and SMTP delivery.                                      |

Features use the shared website elements in `src/components/`, layouts in `src/layouts/`, and
utilities in `src/lib/`. Import a feature implementation directly from its directory; keep shared UI
and content rendering independent of individual research features. The WAB catalogue and chronology
currently use shared elements directly in their routes.

Kopisten generation remains in `src/scripts/edition/`, `src/scripts/ant/`, and `src/scripts/xslt/`.
Its generated files retain their existing locations in `src/edition/`, `src/data/editions/`, and
`src/data/meta/`.

## Getting started

Requirements: Node.js 26.15.1 or later, pnpm (the version specified in `package.json`), and Docker
for generating Kopisten edition data.

```sh
pnpm install
cp .env.local.example .env.local
```

Configure `.env.local` with the required email and Typesense settings. The example includes defaults
for the local application URL and imprint service.

Generate the edition data, then start the development server:

```sh
pnpm edition:build
pnpm dev
```

The website runs at <http://localhost:3000>.

## Content

Content is managed with [`@acdh-oeaw/cms`](https://github.com/acdh-oeaw/cms), and is stored as JSON
in `content/`. The schema is in `src/cms/config.ts`.

Edit content at <http://localhost:3000/admin> in development, which saves changes to the filesystem,
or at <https://www.bruckner-online.at/admin>, which commits changes to the GitHub repository.

Pages with content from the CMS are rendered on request, and cached in memory
(`src/config/cache.config.ts`). Publishing removes the pages which show the changed content from the
cache, so changes are visible immediately. The Kopisten pages, and the imprint, are prerendered, so
a changed navigation is only visible there after the deployment, which every publish starts. The
Docker image includes all entries, and resized images, so the server only requests from GitHub what
changed after the build.

- The `path` of a page is its URL. Its id only identifies it in the CMS, and does not change.
- Some paths have a route in `src/pages/`, which renders the page with this id, e.g. `kontakt`. Do
  not change these paths, or delete these pages. The list is in `src/lib/content/has-route.ts`.
- Images and files are in `content/media`. Use an existing file from the media library instead of
  uploading it again.

Validate all content, including links and references:

```sh
pnpm content:check
```

### Setting up the deployed admin UI

The build needs no credentials. The deployed server needs a
[GitHub App](https://docs.github.com/en/apps/creating-github-apps), which is installed in the
content repository:

- Repository permission: "Contents: read and write".
- Callback URL: `<PUBLIC_APP_BASE_URL>/api/cms/auth/callback`.
- Webhook (optional): `<PUBLIC_APP_BASE_URL>/api/webhooks/github`, content type `application/json`,
  subscribed to "Push". Without it, content which is pushed to GitHub directly, instead of published
  in the admin UI, is only visible after the deployment.
- If the `main` branch is protected, the app must be allowed to bypass the rules, because publishing
  pushes to it directly.

The server needs these environment variables at runtime:

- `CMS_STORAGE`: `github`. Without it, the server shows the content of the Docker image, and nobody
  can sign in.
- `CMS_GITHUB_REPOSITORY`: `bruckner-online/bruckner-online-website`.
- `CMS_GITHUB_BRANCH` (optional): the branch with the published content, defaults to `main`.
- `CMS_GITHUB_APP_ID`, `CMS_GITHUB_APP_INSTALLATION_ID`, `CMS_GITHUB_APP_PRIVATE_KEY`. The private
  key is the content of the `.pem` file, including line breaks.
- `CMS_GITHUB_CLIENT_ID`, `CMS_GITHUB_CLIENT_SECRET`.
- `CMS_GITHUB_WEBHOOK_SECRET` (optional): only with the webhook.
- `CMS_SESSION_SECRET`: at least 32 random characters.

The deployment passes GitHub Actions secrets and variables to the server when their name has the
prefix `K8S_SECRET_`, e.g. `K8S_SECRET_CMS_STORAGE`. `CMS_STORAGE` and `CMS_GITHUB_REPOSITORY` must
be variables, not secrets: GitHub removes job outputs which contain the value of a secret, e.g. the
name of the Docker image.

Users with the "maintain" or "admin" role in the repository can publish. Users with the "write" role
can only save drafts.

## Kopisten edition data

With Docker running, generate or refresh the edition:

```sh
pnpm edition:build
```

The source revision, archive SHA-256, and artifact date are pinned in
`src/scripts/edition/source.json`. To update the source, resolve a full commit SHA, download its
archive, and update the checksum and date together. No mutable branch is used during generation.
Java, Ant, Saxon, and Python run inside Docker; no host installation is required.

Generation runs in a temporary workspace on the same filesystem. It validates XML, the nonempty
index and known ID collisions, every detail and facsimile snippet, all metadata pages and tables,
and the filename-to-ID mappings before replacing `src/edition/`, `src/data/editions/`, and
`src/data/meta/`. Existing output survives download, transform, or validation failures. Promotion
uses directory renames and rolls back on errors; readers should not run concurrently with promotion.
A build lock prevents concurrent generators. Fresh directories remove stale generated files.

The website contract stays unchanged: index fields are `id`, `filename`, `title`, and
`copyist_name`; detail HTML uses filenames, while runtime facsimile HTML uses IDs.
`src/edition/provenance.json` records the pinned source, input and generator checksums, tool
checksums, and all artifact checksums. The citation date is the pinned artifact date so regeneration
does not change with the wall clock. The production image retains provenance alongside its runtime
facsimiles.

Run failure-path checks with
`PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s src/scripts/edition`. To check
reproducibility, generate twice and compare `src/edition/provenance.json` (including all artifact
hashes). Generated directories remain gitignored.

The pinned upstream data shares three IDs across eleven records. `knownDuplicateIds` lists these
collisions by filename; validation accepts exactly these groups and rejects new collisions. Existing
routes and facsimile filenames are preserved. Resolving the collisions requires a separate source
and URL migration.

CI uses the same Docker builder for validation and deployment builds.

## Lexikon images

Lexikon articles reference images that the previous site served from `/bilder_ablo/`, outside the
Lexikon API. They are stored in an S3 bucket, with the paths below `/bilder_ablo/` as object keys
(e.g. `notenbeispiele/Example.png`), and served through the shared ACDH
[imgproxy](https://github.com/acdh-oeaw/imgproxy-helm) instance, which resizes them and serves WebP
to browsers that accept it. Article pages rewrite the image links to signed imgproxy URLs with a
`srcset` for the text or media column. This needs `IMGPROXY_BASE_URL`, `IMGPROXY_KEY`,
`IMGPROXY_SALT`, and `S3_BUCKET_NAME` at runtime; without them, links keep their old, unavailable
paths.

`compose.yaml` runs RustFS (S3 API on port 9000, web UI on 9001) and imgproxy (port 8080) locally,
configured like the shared instance. The local values in `.env.local.example` match these services.
Uploading the smoke test image also creates the bucket:

```sh
docker compose up -d --wait
pnpm images:upload tests/fixtures/images
pnpm test:smoke:images
```

To upload and check the full image set (about 700 MB), point the scripts at the image directory:

```sh
pnpm images:upload ~/path/to/ABLO
pnpm images:check ~/path/to/ABLO
```

`images:upload` uploads image files only, and requires NFC-normalized file names, since article
markup percent-encodes NFC names and imgproxy uses object keys as given. imgproxy rejects sources
above 50 megapixels, so larger images (some scans reach 100 megapixels) are downscaled to fit before
upload, keeping key and format. Later runs skip unchanged files. The script reads the `S3_*`
variables, and `images:check` and the smoke tests read the `IMGPROXY_*` variables and
`S3_BUCKET_NAME`, from the environment or `.env.local`. To target the production bucket and
imgproxy, set them in the environment, and run `images:check` after uploading.

## Bibliography search

The bibliography is indexed in Typesense from
`src/features/bibliography/data/bibliography_db_export_202506121637.json`. Configure these variables
in `.env.local`:

- `PUBLIC_TYPESENSE_HOST`
- `PUBLIC_TYPESENSE_PORT`
- `PUBLIC_TYPESENSE_PROTOCOL` (`http` or `https`)
- `PUBLIC_TYPESENSE_COLLECTION_NAME` (the search alias)
- `PUBLIC_TYPESENSE_SEARCH_API_KEY` (for frontend searches)
- `TYPESENSE_ADMIN_API_KEY` (for indexing)

Populate or refresh the index:

```sh
pnpm typesense:populate
```

The importer validates the configuration and source data, creates a unique collection, and switches
the search alias only after every document imports successfully. Existing collections are retained
for recovery.

### Migrating an existing collection

If `PUBLIC_TYPESENSE_COLLECTION_NAME` currently names a physical collection, choose a new alias
name, populate it, then rebuild and deploy the frontend with that name. Ensure the search key
permits searches through the new alias. The old collection remains available throughout migration.
Subsequent imports use the same alias name.

Remove obsolete collections manually after confirming that no alias or frontend uses them. If
publishing fails with a network error, inspect the alias before retrying: the switch may have
succeeded on the server.

## Production build

Generate the edition data and configure the environment before building:

```sh
pnpm build
pnpm start
```

## Validation

Run formatting, lint, type, and content checks:

```sh
pnpm format:check
pnpm lint:check
pnpm types:check
pnpm content:check
```

Unit tests use fixture responses and do not require external services:

```sh
pnpm test:unit
```

End-to-end tests run against the production build. Install the browser dependencies once, then build
and run the tests:

```sh
pnpm test:e2e:install
pnpm build
pnpm test:e2e
```

Playwright starts a dedicated production server with a test-only Lexikon API adapter, so index tests
exercise server rendering without depending on the live API. The adapter is not loaded by normal
production startup. Index tests also run with JavaScript disabled. Tests for other external services
intercept their requests in the browser: Typesense and IIIF receive mocked responses, and the WAB
catalogue is blocked to exercise its fallback.

If port 3000 is already in use, select another port for the test server:

```sh
PLAYWRIGHT_PORT=19437 pnpm test:e2e
```
