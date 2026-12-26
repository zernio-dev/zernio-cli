# Zernio CLI

Schedule posts, work the inbox, run ads, read metrics, manage automations and embed white-label creator campaigns across every Zernio platform from the terminal. The CLI uses [Zernio API v2](https://docs.zernio.com) by default and prints JSON. See [Add creator campaigns to your product](https://docs.zernio.com/guides/creator-campaigns-in-your-product) for building multi-tenant creator campaigns.

Built for developers and AI agents (the package ships a `SKILL.md`).

## Install

```bash
npm install -g @zernio/cli
```

## Quick start

Run the first two commands, then replace `<accountId>` with the `id` of a connected X account (`platform: twitter`) from the `data` array in `accounts:list`.

```bash
zernio auth:login
zernio accounts:list --pretty
zernio posts:create \
  --content "Hello from the CLI" \
  --platforms '[{"platform":"twitter","accountId":"<accountId>"}]' \
  --isDraft
```

The example saves a draft. To schedule, replace `--isDraft` with `--scheduledFor` and a future ISO timestamp. A past timestamp publishes immediately.

## Authentication

- `zernio auth:login` opens the browser, creates an API key for this device and saves it to `~/.zernio/config.json` (`--device-name` sets the key label).
- `zernio auth:set --key "<key>"` saves an existing key. Use `--v2-url` for a custom v2 base URL or `--url` for v1.
- `zernio auth:check` shows key details, the user and the team.

## Commands

Each CLI release includes a fixed set of API v2 operations. Commands are named `<group>:<action>`: `posts:list`, `posts:retry <postId>`, `conversations:send-message`, `metrics:get-account`, `ads:list-accounts`. `zernio --help` lists them all and `zernio <command> --help` shows the flags and HTTP route for each API operation.

- Pass path parameters as positional arguments and use flags for query and body fields. String arrays take comma-separated values, objects take JSON, and `--body '<json>'` sends a whole body.
- `--all` follows `pagination.nextCursor` on list commands; `--cursor` and `--limit` page by hand.
- `--wait` prints the finished job when a command such as `posts:retry` returns a job.
- `--idempotency-key` lets you reuse the same key when retrying a supported write.
- `media:upload-file <file>` uploads a local file in one step and prints its public `url`.

For v2 API errors, the CLI writes JSON to stderr and exits with code 1. Check `code`, `retryable`, `requestId` and any `issues`.

## Upgrading from 0.x

1.0.0 moves the CLI to API v2, so most command names and flags change (for example `inbox:send` is `conversations:send-message`, `analytics:posts` is `metrics:get-post`, `sequences:*` and `comment-automations:*` are `automations:*`, and `posts:create` takes `--content` and `--platforms`).

- `zernio v1 <command>` runs any 0.x command with its old flags. The list in `zernio v1 --help` reflects this CLI release. Check the [live v2 spec](https://zernio.com/openapi-v2.json) before assuming an operation requires v1.
- `media:upload <file>` is now `media:upload-file <file>` (`media:upload` is the v2 operation that starts an upload).
- Old top-level names that no longer exist still run their v1 command and print a warning on stderr with the new name. They stop working when the v1 API shuts down; v1 is supported until March 7, 2027.
- Requests send `User-Agent: zernio-cli/<version> zernio-node/<version>`.

## Configuration

`~/.zernio/config.json`, overridden by environment variables:

| Env var | Description |
|---------|-------------|
| `ZERNIO_API_KEY` | API key (required) |
| `ZERNIO_API_V2_URL` | Custom API v2 base (default `https://api.zernio.com/v2`) |
| `ZERNIO_API_URL` | Custom API v1 base for legacy commands and `auth:login` (default `https://zernio.com/api`) |

`LATE_API_KEY`, `LATE_API_URL` and `~/.late/config.json` still work as fallbacks.

## Development

`npm run gen` regenerates `src/commands/operations.gen.ts` from the live v2 spec and the installed `@zernio/node` `v2` client, and `src/v1/legacy.gen.ts` (each v1 command and its v2 replacement). Run it after an SDK bump. The v1 commands in `src/v1/` are frozen.

## License

MIT
