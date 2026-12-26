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

Use API v2 commands for new work. They print JSON. Commands are named `<group>:<action>` after the v2 operations (`posts:list`, `conversations:send-message`, `metrics:get-post`). Run `zernio --help` for the full list and `zernio <command> --help` for its flags. For API operations, the last help line shows the HTTP route.

## Setup

```bash
npm install -g @zernio/cli
zernio auth:login            # browser login, saves a key to ~/.zernio/config.json
zernio auth:check            # who am I, which team and key scope
```

Instead of browser login, set `ZERNIO_API_KEY` in the environment or save an existing key with `zernio auth:set --key "<key>"`.

## Core workflow

Run the first two commands, then replace `<accountId>` with the `id` of a connected X account (`platform: twitter`) from the `data` array in `accounts:list`.

```bash
zernio profiles:list
zernio accounts:list                      # connected accounts and their ids
zernio posts:create \
  --content "Hello world" \
  --platforms '[{"platform":"twitter","accountId":"<accountId>"}]' \
  --isDraft
zernio posts:list --status draft
```

The example saves a draft. Replace `--isDraft` with `--scheduledFor` and a future ISO timestamp to schedule, or `--publishNow` to publish immediately.

To attach a video, run `zernio media:upload-file ./video.mp4` first. Use its `url` in `--mediaItems '[{"type":"video","url":"<url>"}]'` on `posts:create`.

For metrics, use `zernio posts:list --status published`, then pass a published post’s `id` to `zernio metrics:get-post --postId "<postId>"`.

## Flags and input

- Pass path parameters after the command, as in `zernio posts:get "<postId>"`.
- Query and body fields are flags with the field name (`--accountId`, `--scheduledFor`). Arrays of strings take comma-separated values; objects and arrays of objects take JSON.
- `--body '<json>'` sends a whole request body. Field flags override its keys.
- For writes that accept `--idempotency-key`, the SDK generates a new key each time. To retry safely across CLI runs, pass the same key on the first attempt and each retry.

## Pagination

Paginated lists return a `data` array and a `pagination` object with `nextCursor` and `hasMore`. Pass `--cursor "<nextCursor>"` for the next page, `--limit` for the page size (up to 100), or `--all` to follow every page and print `{ "data": [...] }`.

## Jobs

Some writes, such as `posts:retry`, return a job. Add `--wait` to print the finished job, or pass its `id` to `zernio jobs:get "<jobId>"`.

## Errors

For v2 API errors, the CLI writes JSON to stderr and exits with code 1.

```json
{"error":true,"message":"Invalid postId format","status":400,"code":"invalid_field_value","type":"invalid_request_error","retryable":false,"param":"postId","issues":[{"path":"postId","code":"invalid_field_value","message":"Invalid postId format"}],"requestId":"example","docUrl":"https://docs.zernio.com/errors/invalid_field_value"}
```

Branch on `code`, retry only when `retryable` is true, and quote `requestId` to support.

## Common commands

Replace each placeholder, including the angle brackets. Use the `id` from the corresponding list. For a reply, use the comment’s `id` from `comments:list-post`.

| Task | Command |
|---|---|
| Account health | `zernio accounts:list-health` |
| Validate a post | `zernio posts:validate --body '{"content":"Hello","platforms":[{"platform":"twitter","accountId":"<accountId>"}]}'` |
| Retry a failed post | `zernio posts:retry "<postId>"` |
| Edit a published LinkedIn post | `zernio posts:edit "<postId>" --platform linkedin --content "Updated text"` |
| Inbox conversations | `zernio conversations:list --accountId "<accountId>"` |
| Messages of a conversation | `zernio conversations:list-messages "<conversationId>"` |
| Send a DM | `zernio conversations:send-message --conversationId "<conversationId>" --message "Hi"` |
| Comments on posts | `zernio comments:list-commented-posts --accountId "<accountId>"` |
| List comments on a post | `zernio comments:list-post --accountId "<accountId>" --postId "<postId>"` |
| Reply to a comment | `zernio comments:reply "<commentId>" --text "Thanks"` |
| Reviews | `zernio reviews:list --accountId "<accountId>"` |
| Account metrics | `zernio metrics:get-account --accountId "<accountId>" --fromDate 2026-12-01 --toDate 2026-12-07` |
| Ad accounts | `zernio ads:list-accounts` |
| Creator campaigns | `zernio creators:list-campaigns` |
| Automations (sequences, comment-to-DM, workflows) | `zernio automations:list --kind sequence` (or `--kind comment` or `--kind workflow`) |
| Contacts | `zernio contacts:list` |
| Broadcasts | `zernio broadcasts:list` |
| Webhooks | `zernio webhooks:list` |
| Usage | `zernio usage-and-billing:get-usage` |

## v1 commands

Run existing 0.x commands with `zernio v1 <command>` and their original flags. The list in `zernio v1 --help` reflects the installed release. If the installed CLI lacks a command, look up the operation in the [live v2 spec](https://zernio.com/openapi-v2.json) and use `https://api.zernio.com/v2` over HTTP when available. The old top-level names (`inbox:send`, `analytics:posts`, `sequences:list`...) still run their v1 command and print a warning on stderr with the v2 name. These aliases stop working when v1 shuts down. The v1 API is supported until March 7, 2027.

## Tips for AI agents

- Start with `zernio accounts:list` to get account ids, and `zernio accounts:list-health` before posting.
- Use `--all` only when you need every row; otherwise page with `--cursor`.
- Schedule at least a few minutes ahead; use `--wait` when the next step needs the result of a job.
- Read the error `code` and `issues[].path` to fix a request instead of retrying it.
