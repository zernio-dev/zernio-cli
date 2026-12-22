---
name: zernio
description: Schedule posts, read and answer the inbox, run ads, read metrics, manage automations and run white-label creator campaigns across every Zernio platform from the CLI (Zernio API v2)
version: 1.0.0
homepage: https://docs.zernio.com
tags: [social-media, scheduling, inbox, ads, analytics, instagram, tiktok, twitter, linkedin, facebook, threads, youtube, bluesky, pinterest, snapchat, telegram, whatsapp]
metadata:
  env:
    - ZERNIO_API_KEY (required) - Your Zernio API key from https://zernio.com/dashboard/api-keys
    - ZERNIO_API_V2_URL (optional) - Custom API v2 base, defaults to https://api.zernio.com/v2
    - ZERNIO_API_URL (optional) - Custom API v1 base for the v1 commands, defaults to https://zernio.com/api
---

# Zernio CLI (API v2)

Every command calls the Zernio API v2 and prints JSON. Commands are named `<group>:<action>` after the v2 operations (`posts:list`, `conversations:send-message`, `metrics:get-post`). Run `zernio --help` for the full list and `zernio <command> --help` for its flags; the last help line is the HTTP route.

## Setup

```bash
npm install -g @zernio/cli
zernio auth:login            # browser login, saves a key to ~/.zernio/config.json
zernio auth:set --key "sk_..."   # or save a key by hand
zernio auth:check            # who am I, which team and key scope
```

Or set `ZERNIO_API_KEY` in the environment.

## Core workflow

```bash
zernio profiles:list
zernio accounts:list                      # connected accounts and their ids
zernio media:upload-file ./video.mp4      # prints the public url
zernio posts:create \
  --content "Hello world" \
  --platforms '[{"platform":"twitter","accountId":"<accountId>"}]' \
  --scheduledFor "2026-12-20T10:00:00Z"
zernio posts:list --status scheduled
zernio metrics:get-post --postId <postId>
```

Publish now with `--publishNow`, save a draft with `--isDraft`. Attach media with `--mediaItems '[{"type":"video","url":"<url>"}]'`.

## Flags and input

- Path parameters are positionals: `zernio posts:get <postId>`.
- Query and body fields are flags with the field name (`--accountId`, `--scheduledFor`). Arrays of strings take comma-separated values; objects and arrays of objects take JSON.
- `--body '<json>'` sends a whole request body; field flags override its keys.
- `--idempotency-key <key>` on writes: a retry with the same key returns the first result. The SDK sends one automatically when you omit it.

## Pagination

List commands return `{ "data": [...], "pagination": { "nextCursor", "hasMore" } }`. Pass `--cursor <nextCursor>` for the next page, `--limit` for the page size (up to 100), or `--all` to follow every page and print `{ "data": [...] }`.

## Jobs

Slow writes answer with a job (`{"id":"job_...","status":"queued"}`). Add `--wait` to wait for it and print the finished job, or poll with `zernio jobs:get <jobId>`.

## Errors

Errors go to stderr as JSON and exit with code 1:

```json
{"error":true,"message":"Invalid postId format","status":400,"code":"invalid_field_value","type":"invalid_request_error","retryable":false,"param":"postId","issues":[...],"requestId":"...","docUrl":"https://docs.zernio.com/errors/invalid_field_value"}
```

Branch on `code`, retry only when `retryable` is true, and quote `requestId` to support.

## Common commands

| Task | Command |
|---|---|
| Account health | `zernio accounts:list-health` |
| Validate a post | `zernio posts:validate --body '<post json>'` |
| Retry a failed post | `zernio posts:retry <postId>` |
| Edit a published post | `zernio posts:edit <postId> --body '<json>'` |
| Inbox conversations | `zernio conversations:list --accountId <id>` |
| Messages of a conversation | `zernio conversations:list-messages <conversationId>` |
| Send a DM | `zernio conversations:send-message --conversationId <id> --message "Hi"` |
| Comments on posts | `zernio comments:list-commented-posts --accountId <id>` |
| Reply to a comment | `zernio comments:reply <commentId> --text "Thanks"` |
| Reviews | `zernio reviews:list --accountId <id>` |
| Account metrics | `zernio metrics:get-account --accountId <id> --fromDate 2026-12-01 --toDate 2026-12-07` |
| Ad accounts | `zernio ads:list-accounts` |
| Managed ad businesses (onboarding & status) | `zernio ads:list-managed-businesses` / `zernio ads:create-managed-business` |
| Managed ad accounts (open, status & budget) | `zernio ads:list-managed-accounts` / `zernio ads:open-managed-account` / `zernio ads:get-managed-budget` |
| Creator campaigns | `zernio creators:list-campaigns` |
| Automations (sequences, comment-to-DM, workflows) | `zernio automations:list` |
| Contacts | `zernio contacts:list` |
| Broadcasts | `zernio broadcasts:list` |
| Webhooks | `zernio webhooks:list` |
| Usage | `zernio usage-and-billing:get-usage` |

## v1 commands

Routes that are not in v2 yet run under `zernio v1 <command>` (see `zernio v1 --help`), with the 0.x names and flags. The old top-level names (`inbox:send`, `analytics:posts`, `sequences:list`...) still run their v1 command and print a warning on stderr with the v2 name; they stop working when the v1 API shuts down. The v1 API is supported until March 7, 2027.

## Tips for AI agents

- Start with `zernio accounts:list` to get account ids, and `zernio accounts:list-health` before posting.
- Use `--all` only when you need every row; otherwise page with `--cursor`.
- Schedule at least a few minutes ahead; use `--wait` when the next step needs the result of a job.
- Read the error `code` and `issues[].path` to fix a request instead of retrying it.
