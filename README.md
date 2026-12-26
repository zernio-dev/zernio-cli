# Zernio CLI

Schedule posts, work the inbox, run ads, read metrics, manage automations and embed white-label creator campaigns across every Zernio platform from the terminal. Every command calls the [Zernio API v2](https://docs.zernio.com) and prints JSON. See [Add creator campaigns to your product](https://docs.zernio.com/guides/creator-campaigns-in-your-product) for building multi-tenant creator campaigns.

Built for developers and AI agents (the package ships a `SKILL.md`).

## Install

```bash
npm install -g @zernio/cli
```

## Quick start

```bash
zernio auth:login                       # or: zernio auth:set --key "sk_..."
zernio accounts:list --pretty
zernio posts:create \
  --content "Hello from the CLI" \
  --platforms '[{"platform":"twitter","accountId":"<accountId>"}]' \
  --isDraft
```

The example saves a draft. To schedule, replace `--isDraft` with `--scheduledFor` and a future ISO timestamp. A past timestamp publishes immediately.

## Authentication

- `zernio auth:login` opens the browser, creates an API key for this device and saves it to `~/.zernio/config.json` (`--device-name` sets the key label).
- `zernio auth:set --key <key> [--url <base>]` saves a key by hand.
- `zernio auth:check` prints the key, user and team the key belongs to.

## Commands

The CLI ships a snapshot of API v2 operations. Commands are named `<group>:<action>`: `posts:list`, `posts:retry <postId>`, `conversations:send-message`, `metrics:get-account`, `ads:list-accounts`. `zernio --help` lists them all and `zernio <command> --help` shows the flags and the HTTP route.

- Path parameters are positionals; query and body fields are flags named after the field. String arrays take comma-separated values, objects take JSON, and `--body '<json>'` sends a whole body.
- `--all` follows `pagination.nextCursor` on list commands; `--cursor` and `--limit` page by hand.
- `--wait` waits for the job that a slow write answers with (202) and prints the finished job.
- `--idempotency-key` makes a retried write return the first result.
- `media:upload-file <file>` uploads a local file in one step and prints its public `url`.

Errors go to stderr as JSON with the v2 `code`, `retryable`, `issues` and `requestId`, and the exit code is 1.

## Upgrading from 0.x

1.0.0 moves the CLI to API v2, so most command names and flags change (for example `inbox:send` is `conversations:send-message`, `analytics:posts` is `metrics:get-post`, `sequences:*` and `comment-automations:*` are `automations:*`, and `posts:create` takes `--content` and `--platforms`).

- `zernio v1 <command>` runs any 0.x command with its old flags. The legacy list reflects this CLI release. Check the [live v2 spec](https://zernio.com/openapi-v2.json) before assuming an operation requires v1.
- `media:upload <file>` is now `media:upload-file <file>` (`media:upload` is the v2 operation that starts an upload).
- Old top-level names that no longer exist still run their v1 command and print a warning on stderr with the new name. They stop working when the v1 API shuts down; v1 is supported until March 7, 2027.
- Requests send `User-Agent: zernio-cli/<version> zernio-node/<version>`.

## Configuration

`~/.zernio/config.json`, overridden by environment variables:

| Env var | Description |
|---------|-------------|
| `ZERNIO_API_KEY` | API key (required) |
| `ZERNIO_API_V2_URL` | Custom API v2 base (default `https://api.zernio.com/v2`) |
| `ZERNIO_API_URL` | Custom API v1 base for `zernio v1` commands and `auth:login` (default `https://zernio.com/api`) |

`LATE_API_KEY`, `LATE_API_URL` and `~/.late/config.json` still work as fallbacks.

## Development

`npm run gen` regenerates `src/commands/operations.gen.ts` from the live v2 spec and the installed `@zernio/node` `v2` client, and `src/v1/legacy.gen.ts` (each v1 command and its v2 replacement). Run it after an SDK bump. The v1 commands in `src/v1/` are frozen.

## License

MIT
