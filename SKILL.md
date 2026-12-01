---
name: zernio
description: Schedule and publish social posts, run inbox and campaigns (broadcasts, sequences, comment-to-DM automations), and read analytics through the Zernio CLI.
homepage: https://docs.zernio.com
metadata:
  env:
    - ZERNIO_API_KEY (required) - API key from https://zernio.com/settings/api
    - ZERNIO_API_URL (optional) - Defaults to https://zernio.com/api
---

# Zernio CLI

Every command prints JSON; add `--pretty` to indent it. A failure returns `{"error": true, "message": "..."}`, plus `status` on an HTTP error; a `401` also carries `hint`, which names the next command to run.

## Setup

```bash
npm install -g @zernio/cli
zernio auth:login              # browser flow; writes the key
zernio auth:set --key "sk_..." # or paste a key; --url targets a custom API
zernio auth:check
```

`ZERNIO_API_KEY` in the environment replaces `auth:set`.

## Publish loop

1. `zernio accounts:list` — collect the account IDs. Writes take IDs, never handles.
2. `zernio posts:create --accounts <id1>,<id2> --text "..."` — add `--scheduledAt "<ISO 8601>"` to schedule instead of publishing now.
3. `zernio posts:get <postId>` — `published` confirms the post is live, whether you published immediately or scheduled it. `scheduled` confirms scheduling only when you asked to schedule.

An immediate publish that reports `scheduled` is queued for a retry: report it as pending, not published. `publishing` means poll again; `partial` means some platforms published and others failed, and `platforms[]` says which; `failed` means nothing published; `cancelled` means no platform currently holds the post, including one that published and was unpublished.

`zernio accounts:health` reports rate limits and expired tokens; check it when a publish fails.

## Profiles and accounts

```bash
zernio profiles:list
zernio profiles:create --name "My Brand"
zernio profiles:get <profileId>
zernio profiles:update <profileId> --name "New Name"
zernio profiles:delete <profileId>   # fails while accounts are connected

zernio accounts:list --profileId <id> --platform instagram
zernio accounts:get <accountId>
zernio accounts:health
```

Platform coverage follows the connected accounts: `accounts:list` is the source of truth.

## Posts

```bash
zernio posts:create --text "Hello!" --accounts <id1>,<id2>
zernio posts:create --text "Scheduled post" --accounts <id> --scheduledAt "2026-12-15T14:00:00Z"
zernio posts:create --text "Draft idea" --accounts <id> --draft
zernio posts:create --text "Check this out" --accounts <id> --media "https://example.com/image.jpg"
zernio posts:create --text "Description" --accounts <id> --title "My Video Title"   # YouTube, Reddit

zernio posts:list --status scheduled --page 1 --limit 20
zernio posts:list --profileId <id> --from "2026-01-01" --to "2026-01-31"
zernio posts:get <postId>
zernio posts:retry <postId>
zernio posts:delete <postId>
```

`--accounts` and `--media` take comma-separated values. `--scheduledAt` takes ISO 8601; add `--timezone` (e.g. `America/New_York`) when the time is local. Schedule at least 5 minutes ahead for reliable delivery.

## Media

```bash
zernio media:upload ./photo.jpg   # returns the URL to pass to --media
```

Upload each file, then pass the URLs comma-separated to `--media`.

## Inbox

Every inbox command needs `--accountId`.

```bash
zernio inbox:conversations --platform instagram
zernio inbox:conversations --accountId <id> --status active
zernio inbox:messages <conversationId> --accountId <id>
zernio inbox:send <conversationId> --accountId <id> --message "Thanks for reaching out!"

zernio inbox:comments --platform instagram --since "2026-01-01"
zernio inbox:post-comments <postId> --accountId <id>
zernio inbox:reply <postId> --accountId <id> --message "Thank you!"
zernio inbox:reply <postId> --accountId <id> --message "Great point" --commentId <commentId>

zernio inbox:reviews --minRating 1 --maxRating 3 --hasReply false
zernio inbox:review-reply <reviewId> --accountId <id> --message "Thanks for your feedback!"
```

Without `--commentId`, `inbox:reply` answers the post; with it, that comment. `inbox:send` also takes `--attachment-url`, `--attachment-type`, and button arrays (`--buttons`, `--quick-replies`).

## Contacts

```bash
zernio contacts:list --profileId <id>
zernio contacts:list --search "john" --tag vip --platform instagram
zernio contacts:create --profileId <id> --accountId <id> --platform instagram --platformIdentifier <userId> --name "John Doe" --tags "vip,lead"
zernio contacts:get <contactId>
zernio contacts:update <contactId> --name "Jane Doe" --tags "vip,customer"
zernio contacts:delete <contactId>
zernio contacts:channels <contactId>
zernio contacts:set-field <contactId> <slug> --value "some value"
zernio contacts:clear-field <contactId> <slug>
zernio contacts:bulk-create --profileId <id> --accountId <id> --platform instagram --file ./contacts.json   # up to 1000
```

## Broadcasts

```bash
zernio broadcasts:list --profileId <id> --status draft
zernio broadcasts:create --profileId <id> --accountId <id> --platform instagram --name "Summer Sale" --message "Check out our summer deals!"
zernio broadcasts:create --profileId <id> --accountId <id> --platform whatsapp --name "Order Update" --templateName "order_confirmation" --templateLanguage "en"
zernio broadcasts:add-recipients <broadcastId> --contactIds <id1>,<id2>,<id3>
zernio broadcasts:add-recipients <broadcastId> --useSegment
zernio broadcasts:send <broadcastId>
zernio broadcasts:schedule <broadcastId> --scheduledAt "2026-12-15T10:00:00Z"
zernio broadcasts:get <broadcastId>
zernio broadcasts:recipients <broadcastId> --status delivered
zernio broadcasts:cancel <broadcastId>
```

WhatsApp broadcasts need `--templateName`; other platforms take `--message`. Broadcasts and sequences run on the inbox platforms: Instagram, Facebook, Telegram, X, WhatsApp, Bluesky and Reddit.

## Sequences

Steps live in a JSON file, forwarded as-is:

```json
[
  {"order": 1, "delayMinutes": 0, "message": {"text": "Welcome! Thanks for connecting."}},
  {"order": 2, "delayMinutes": 1440, "message": {"text": "Here are some tips to get started..."}},
  {"order": 3, "delayMinutes": 4320, "message": {"text": "Check out our latest content!"}}
]
```

Every step needs `order` and `delayMinutes`; the text goes inside `message.text`. WhatsApp steps take `template` instead of `message`.

```bash
zernio sequences:list --profileId <id> --status active
zernio sequences:create --profileId <id> --accountId <id> --platform instagram --name "Welcome Series" --stepsFile ./steps.json
zernio sequences:activate <sequenceId>
zernio sequences:pause <sequenceId>
zernio sequences:enroll <sequenceId> --contactIds <id1>,<id2>
zernio sequences:enrollments <sequenceId> --status active
zernio sequences:unenroll <sequenceId> <contactId>
```

Resolve contact IDs with `contacts:list` before enrolling or adding recipients.

## Comment-to-DM automations

Instagram and Facebook only.

```bash
zernio comment-automations:list --profileId <id>
zernio comment-automations:create --profileId <id> --accountId <id> --platformPostId <igPostId> --name "Lead Magnet" --keywords "info,details,link" --dmMessage "Here's the link you asked for: https://example.com" --commentReply "Check your DMs!"
zernio comment-automations:create --profileId <id> --accountId <id> --platformPostId <igPostId> --name "Engagement Boost" --dmMessage "Thanks for engaging!"
zernio comment-automations:update <automationId> --isActive false
zernio comment-automations:logs <automationId> --status sent
zernio comment-automations:delete <automationId>
```

Omit `--keywords` to trigger on every comment.

## Analytics

Requires the analytics add-on; without it the API answers `402`.

```bash
zernio analytics:posts --profileId <id>
zernio analytics:posts --postId <postId>
zernio analytics:posts --platform instagram --sortBy engagement
zernio analytics:daily --accountId <id> --from "2026-01-01" --to "2026-01-31"
zernio analytics:best-time --accountId <id>
```

## Errors

- `401` invalid, revoked or missing key
- `402` needs a paid add-on
- `403` plan limit or insufficient permissions
- `404` resource not found
- `429` rate limited; the account is in cooldown
