# Working on ebrahimalzaabi.com

Read the [project philosophy](README.md#philosophy) for the goals behind the site. Run commands from the repository root unless a step changes directories.

- [Repository map](#repository-map)
- [Local development](#local-development)
- [Search index](#search-index)
- [Admin panel](#admin-panel) and [dry run mode](#dry-run-mode)
- [Cloudflare Workers](#cloudflare-workers) and [admin key rotation](#admin-key-rotation)
- [Scheduled workflows](#scheduled-workflows) and [question worker health check](#question-worker-health-check)
- [Deployment](#deployment)

## Repository map

| Task | Start here |
| --- | --- |
| Change Arabic content, fatawa, or recorded lessons | `content/`, including `content/fatawa/` and `content/الصوتيات/` |
| Change the homepage or section order | [layouts/index.html](layouts/index.html) and [layouts/partials/](layouts/partials/) |
| Change page styles or browser interactions | [assets/css/](assets/css/) and [static/js/](static/js/) |
| Change navigation or development and production worker URLs | [hugo.toml](hugo.toml). The [question form](content/fatawa/_index.md) sets its own URL. |
| Manage fatawa, notifications, or the search index | [scripts/](scripts/) |
| Change a worker or scheduled job | [workers/](workers/) or [.github/workflows/](.github/workflows/) |

Hugo builds the Arabic, right-to-left site from the content and layouts. The repository includes Ananke in `themes/ananke/`. Edit the source files and let Hugo regenerate `public/`. For visual changes, check the affected pages at mobile and desktop widths, including Arabic line breaks and right-to-left navigation.

### Architecture

```mermaid
flowchart TD
    Push[Push to main] -->|Hugo build| Pages[Cloudflare Pages]
    Visitor[Reader] --> Pages
    Visitor -->|Audio and PDFs| Archive[Archive.org]
    Visitor -->|Search in browser| Index[Lunr index on Pages]
    Visitor -->|Homepage widgets| Readers[X and YouTube workers]
    Readers -->|Read| Cache[TWEET_CACHE and YOUTUBE_CACHE]
    Sources[Nitter RSS and YouTube] --> Refresh[Hourly GitHub Actions]
    Refresh -->|Write| Cache
    Visitor -->|Question form| Questions[send-question worker]
    Questions --> Turnstile[Cloudflare Turnstile]
    Questions --> Pending[FATWA_QUESTIONS]
    Questions --> Mail[Resend]
    Health[Daily GitHub Action] -->|Health check| Questions
    Admin[Local admin panel] -->|Manage pending questions| Questions
    Questions -->|Private recipients by fatwa ID| Contacts[FATWA_EMAILS]
    Admin -->|Answer notifications| Mail
    Admin -->|Edit fatawa| Content[Local Hugo content]
    Dashboard[Analytics dashboard] --> Proxy[analytics-proxy worker]
    Proxy --> GA[Google Analytics 4 Data API]
```

## Local development

### Preview the site

Install Git, [Hugo Extended](https://gohugo.io/installation/) and [Node.js](https://nodejs.org/) with npm. If you already have a checkout, start with `npm install` in its root.

```bash
git clone https://github.com/ebrahimalzaabi-seed/ebrahimalzaabi.com.git
cd ebrahimalzaabi.com
npm install
hugo server
```

Open [localhost:1313](http://localhost:1313). You can work on static pages and search without Cloudflare credentials. The homepage feeds need the X and YouTube workers below.

**The question form submits to production even during local development.** Read [dry run mode](#dry-run-mode) before testing it.

### Start the workers

In a second terminal, install the four workers from their individual lockfiles.

```bash
npm run workers:install
```

X and YouTube use Wrangler's remote development mode to read the Cloudflare KV caches. If you need to sign in or renew an expired session, use the Wrangler installation in the YouTube worker directory with an account that can access the project's workers and KV namespaces.

```bash
cd workers/youtube-videos
npx wrangler login
cd ../..
```

Run `npm run workers` to start all four servers. For the homepage alone, run the X and YouTube commands in separate terminals. Each worker's `package.json` defines its port and mode.

| Worker | Port | Mode | Individual command |
| --- | --- | --- | --- |
| X | 8787 | Remote | `npm run worker:tweet` |
| Analytics | 8788 | Local | `npm run worker:analytics` |
| YouTube | 8789 | Remote | `npm run worker:youtube` |
| Questions | 8790 | Local | `npm run worker:question` |

For local analytics or direct question worker tests, put the [worker secrets](#cloudflare-workers) in `workers/analytics-proxy/.dev.vars` or `workers/send-question/.dev.vars` respectively. Git ignores both files. Starting port 8790 does not redirect the site's form.

## Search index

[Search](static/js/search.js) runs in the browser using Lunr.js. It strips Arabic diacritics from indexed text and queries so readers can search with or without them.

Hugo does not refresh the local index when content changes. After adding, editing, or deleting content, select **إعادة بناء الفهرس** in the [admin panel](#admin-panel) or run the following command.

```bash
npm run build-index
```

Git tracks the generated `static/js/lunr/PagesIndex.json`. Include its changes in the content commit so fresh clones have current results. Cloudflare Pages rebuilds the index on each deployment.

## Admin panel

The [admin server](scripts/admin-server.js) listens on `127.0.0.1:3111`. Fatawa edits affect the local checkout. Pending question management uses the **production** worker and answer notifications use Resend.

Create the Git-ignored `scripts/.env` only when using the admin panel. Obtain existing credentials from a maintainer through a secure channel.

```env
ADMIN_API_KEY=
NOTIFY_EMAIL_PRIMARY=
NOTIFY_EMAIL_DEV=
RESEND_API_KEY=
```

- `ADMIN_API_KEY` must match the question worker's key. A missing or blank key prevents startup.
- `NOTIFY_EMAIL_PRIMARY` and `NOTIFY_EMAIL_DEV` are required at startup. Use the sheikh's and developer's addresses respectively.
- `RESEND_API_KEY` is required to send answer notifications. Manage keys in the [Resend dashboard](https://resend.com/api-keys).

Run `npm run admin` and open [localhost:3111](http://localhost:3111). Use the panel to create, edit, or delete fatawa, manage pending questions, notify questioners, and rebuild search.

### Private recipient addresses

Keep questioners' email addresses out of Markdown, including front matter. The question worker stores them in a separate `FATWA_EMAILS` KV namespace keyed by the full filename without `.md`. Keep this binding separate from `FATWA_QUESTIONS`, which holds the original pending submissions.

The panel loads the recipient on demand for editing and notifications. When importing a pending question, it keeps the original if the address is blank or saving fails. Check the recipient before sending. A failed lookup is different from a fatwa with no saved address.

The [fatwa CLI](scripts/fatwa-cli.js) and the panel share this storage. Listing fatawa omits email addresses. With `ADMIN_API_KEY` configured, `get` can return a private address, so keep the output out of shared logs. On update, omitting `--email` preserves the recipient and passing `--email ""` removes it. Deleting a fatwa also deletes its private record. These operations affect production KV even in a local checkout.

Run `node --test tests/fatwa-email.test.js` to check privacy and failure handling without contacting production.

### Optional YouTube transcripts

For transcript extraction in the admin panel, install [Python 3](https://www.python.org/) and [youtube-transcript-api](https://github.com/jdepoix/youtube-transcript-api) in the project's virtual environment.

```bash
python3 -m venv scripts/.venv
scripts/.venv/bin/pip install youtube-transcript-api
```

## Dry run mode

**Dry runs still send real emails to the questioner.** Use an address you control when testing.

| Email | Dry run off | Dry run on |
| --- | --- | --- |
| New question notification | Sheikh, with developer on BCC | Developer only |
| Submission confirmation | Questioner | Questioner |
| Answer notification | Questioner, with sheikh and developer on BCC | Questioner, with developer on BCC |

- The question form enables dry run automatically only when the hostname is `localhost`. Using `127.0.0.1` leaves it off. Both modes submit to the production worker, which stores the question and contact details in Cloudflare KV after sending the emails.
- The admin panel's **Dry Run** checkbox in the answer notification dialog is checked by default. Verify the recipient address before sending, even when the box is checked.

## Cloudflare Workers

### Questions

[workers/send-question/](workers/send-question/) handles submissions from `/fatawa/`. It validates [Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile), sends notifications and confirmations through Resend from `notifications.ebrahimalzaabi.com`, then stores pending questions in `FATWA_QUESTIONS`.

| Worker secret | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Send emails and check the sending domain |
| `TURNSTILE_SECRET_KEY` | Validate the form's CAPTCHA |
| `ADMIN_API_KEY` | Authorize pending questions, private recipient access, and the health check |
| `NOTIFY_EMAIL_PRIMARY` | Sheikh's address, matching `scripts/.env` |
| `NOTIFY_EMAIL_DEV` | Developer's address, matching `scripts/.env` |

### Admin key rotation

For a new deployment or rotation, generate one random 32-byte key encoded as hex and store it in a password manager. Never commit the key.

1. From `workers/send-question/`, run `npx wrangler secret put ADMIN_API_KEY` and enter the key at the prompt.
2. Set the repository's GitHub Actions secret `FATWA_ADMIN_API_KEY` to the same value for the [health check](#question-worker-health-check).
3. Update `ADMIN_API_KEY` in each admin's ignored `scripts/.env` file and restart the admin panel with `npm run admin` from the repository root.

### Homepage feeds

Both workers serve JSON from Cloudflare KV. They require KV bindings and no worker secrets. [Scheduled workflows](#scheduled-workflows) fetch the source data.

| Worker | Source | KV namespace | Key |
| --- | --- | --- | --- |
| [workers/embeded-tweet/](workers/embeded-tweet/) | [@ebrahimuae1](https://x.com/ebrahimuae1) | `TWEET_CACHE` | `tweets_v3` |
| [workers/youtube-videos/](workers/youtube-videos/) | [@ebrahim_alzaabi](https://www.youtube.com/@ebrahim_alzaabi) | `YOUTUBE_CACHE` | `youtube_videos` |

### Analytics

[workers/analytics-proxy/](workers/analytics-proxy/) uses a Google Cloud service account and JWT authentication to query the Google Analytics 4 Data API. The [worker's cache lifetime](workers/analytics-proxy/src/index.js) is three hours.

Set `GA4_PROPERTY_ID` to the numeric property ID, `GCP_CLIENT_EMAIL` to the service account email, and `GCP_PRIVATE_KEY` to the PEM private key.

## Scheduled workflows

Use the repository's **Actions** tab to inspect runs or trigger a workflow manually. The npm commands below use the authenticated GitHub CLI (`gh`) and start remote jobs.

### Question worker health check

[health-check.yml](.github/workflows/health-check.yml) is scheduled daily at **06:00 UTC (10:00 UAE time)**. It calls the production worker's authenticated `GET /health` endpoint using the repository secret `FATWA_ADMIN_API_KEY`, which must match the worker's `ADMIN_API_KEY`.

The [worker](workers/send-question/src/health.js) checks the Resend domain's verification and sending status and tests the Turnstile secret with a dummy token. It checks access to `FATWA_QUESTIONS` and `FATWA_EMAILS` independently by listing an unused key prefix in each namespace. It reads no stored values, writes no records, and sends no email.

To run it manually, select **Health Check - Send Question** in Actions or run the following commands.

```bash
npm run health:check
gh run list -w health-check.yml -L 1
```

The workflow requires HTTP 200, a JSON status of `healthy`, and a passing result for each expected check. The first failure opens a GitHub issue labeled `health-check`. The workflow adds a dated entry and a run link when the failure changes. Identical failures leave the issue untouched. The first successful check records recovery and closes the issue automatically. Manually filed issues are left alone.

For HTTP 401 or 403, check access and confirm the [admin key settings](#admin-key-rotation) match. For a storage failure, check the named binding in [wrangler.toml](workers/send-question/wrangler.toml). After fixing the cause, rerun the workflow to confirm recovery.

### X and YouTube refresh

Both workflows use Wrangler to write to the [homepage caches](#homepage-feeds). They require repository secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` with Workers KV write access.

| Workflow | Scheduled time | Manual trigger |
| --- | --- | --- |
| [refresh-tweets.yml](.github/workflows/refresh-tweets.yml) | Hourly at minute 00 | `npm run tweets:refresh` |
| [refresh-youtube.yml](.github/workflows/refresh-youtube.yml) | Hourly at minute 30 | `npm run youtube:refresh` |

- **X** — The workflow tries multiple Nitter RSS feeds. Inline Python extracts the profile, optional pinned post, and recent posts. A manual run can supply `tweets_json` to bypass the feed fetch.
- **YouTube** — [scripts/refresh-youtube.py](scripts/refresh-youtube.py) reads up to six videos from the public RSS feed, falling back to the channel's videos page. It records the video ID, title, URL, thumbnail, views, and publication time. If both sources fail, the previous cache stays in place.

[keepalive.yml](.github/workflows/keepalive.yml) is scheduled on Mondays at 05:00 UTC. It requests that GitHub enable all four scheduled workflows, including itself.

## Deployment

### Site

Cloudflare Pages watches `main` and builds the site on every push. Site deployment is independent of the scheduled GitHub Actions.

| Pages setting | Value |
| --- | --- |
| Build command | `npm install && npm run build-index && hugo --gc --minify` |
| Output directory | `public` |
| Environment | `HUGO_VERSION=0.147.1`, `HUGO_ENVIRONMENT=production`, `TZ=Asia/Dubai` |

After installing dependencies, run `npm run build-index && hugo --gc --minify` to check the production build locally. Inspect changes to the tracked index before committing.

Production addresses are [ebrahimalzaabi.com](https://ebrahimalzaabi.com/) and [ebrahimalzaabi-com.pages.dev](https://ebrahimalzaabi-com.pages.dev/). Cloudflare Registrar manages the custom domain, recorded as paid through March 2032.

### Workers

Deploy each worker separately. After `npm run workers:install`, change into the target directory listed under [Cloudflare Workers](#cloudflare-workers). Use `npx wrangler secret list` to check configured names and `npx wrangler secret put <NAME>` to set a secret at the prompt. Run `npx wrangler deploy` from that same directory to publish code changes.

### Handoff

The project account is **ebrahimalzaabi.seed@gmail.com**. During handoff, verify access to GitHub, Cloudflare, Google Analytics, Google Cloud, Resend, and Archive.org. Transfer credentials through a secure channel. Keep secret values, personal contact details from questions, and local environment files out of commits and logs.
