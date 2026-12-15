# DropRoom

[Open DropRoom](https://droprm.vercel.app) · The original droproom-nu.vercel.app link also works. Both hostnames must stay registered on the Turnstile widget.

DropRoom is a temporary text, code and clipboard room for a lab computer, a phone or a group of classmates. Create a room, give someone its four-digit code, link or QR, and share without a personal account. The devices only need to reach the same public service.

**Privacy on shared computers** — Messages and clipboard content pass through the server and are stored temporarily in Redis. There is no end-to-end encryption. Anyone with a valid invitation and any required password can join and read retained history. Never share credentials. Use **Leave & Clear Session** on each computer. Owners can instead permanently close the room for everyone. The app cannot delete downloads, OS clipboard copies, screenshots, password-manager entries or other people's copies.

## Run locally

Use Node 22.14 or newer, npm, and Redis 7 listening on loopback. Run all commands from the repository root. The development defaults work without service accounts.

1. Install the locked dependencies and optionally copy the example files.

   ```sh
   npm ci
   cp server/.env.example server/.env
   cp web/.env.example web/.env.local
   ```

2. Start an isolated Redis instance without disk persistence, using either an installed server or Docker. Leave it running.

   ```sh
   redis-server --bind 127.0.0.1 --port 6379 --save "" --appendonly no
   # Alternative
   docker run --rm -p 127.0.0.1:6379:6379 redis:7-alpine redis-server --save "" --appendonly no
   ```

3. In another terminal run `npm run dev`. Open [localhost:3200](http://localhost:3200). The API runs at [localhost:4200/health](http://localhost:4200/health). Keep the exact hostname for origin checks. Use two separate browser contexts to try joining. A localhost QR points to the scanning device's own loopback address. Use the public HTTPS deployment for phones on other networks.

4. Use `npm run check` for type checks, `npm run build` to compile both workspaces, and `npm start` to serve the compiled app locally. Local defaults leave Turnstile disabled. The API refuses to boot with `NODE_ENV=production` without a secure Redis URL, HTTPS frontend origin and Turnstile secret.

## What you can do

- Create a room for 15 or 30 minutes, or 1, 3, 6 or 24 hours. The default is one hour. Pick a nickname or get one automatically. Add an optional room password and share it separately.
- Invite up to 20 people including yourself. Watch presence, join/leave notices, typing, connection state, unread counts and remaining time. Opt in to generic browser notifications using the bell.
- Send multiline text and emoji, follow HTTP(S) links, copy, reply, edit or delete your messages, pin up to ten items, search, filter and export available history as TXT or Markdown.
- Paste code in Code mode, optionally add a title or filename and override the detected language. Supported modes include C, C++, Java, Python, JavaScript, TypeScript, HTML, CSS, SQL, JSON, Bash and plain text. Copy, wrap, expand, view full screen or download. Treat received files as untrusted. DropRoom never executes snippets.
- Edit the shared clipboard and explicitly press **Update clipboard**. Clearing adds a blank revision. Restoring an earlier value adds a revision. A conflict leaves the draft intact and requires a choice before another save. Clipboard writes require an explicit copy action or shortcut. The app never reads the OS clipboard.
- The owner can lock the room, pause admissions, remove sessions, rotate the invitation, change remaining time, clear messages or close the room. Locking overrides admission settings. Existing sessions can reconnect while locked. Removing someone revokes that session. Rotate the invitation or lock the room to prevent another join with the old code.
- On narrow screens use the people and clipboard buttons in the top bar to open the side panels. Dark mode is the default. Only the theme is saved to local storage.

| Shortcut | Action |
| --- | --- |
| Enter on desktop | Send text |
| Shift + Enter | New line |
| Ctrl / ⌘ + Enter | Send text or code |
| Ctrl / ⌘ + Shift + K | Switch between text and code |
| Ctrl / ⌘ + Alt + C | Copy the latest message |
| Tab in code mode | Insert two spaces. Shift + Tab moves focus out |

## Architecture

```mermaid
flowchart LR
    A[Lab browser] -->|HTTPS| V[Next.js on Vercel]
    B[Phone browser] -->|HTTPS| V
    A <-->|REST and Socket.IO| R[Express on Render]
    B <-->|REST and Socket.IO| R
    R -->|TLS, Lua and TTLs| U[(Upstash Redis)]
    R -->|Siteverify| C[Cloudflare Turnstile]
    A -->|Challenge| C
    B -->|Challenge| C
```

The browser connects directly to the API. Socket.IO uses polling with a WebSocket upgrade and can continue polling when the upgrade is blocked. The Next.js App Router renders the shell. Tailwind, a local shadcn/ui Button using Radix Slot and CVA, Geist and Lucide provide the UI. The QR is generated locally. A lazily started worker loads Shiki and the requested grammar. The interface renders its tokens as React text. Highlighting falls back to plain text on an unsupported engine, unusually long line or worker timeout.

```text
shared/model.ts            Wire types, languages and durations
server/src/
  app.ts, index.ts         HTTP, Socket.IO, readiness and startup
  routes, controllers      REST endpoints and admission
  middleware, validators   CORS, headers, limits and Zod
  services                 Redis, room state, errors and cryptography
  sockets/hub.ts           Membership, authorization and broadcasts
web/
  app                      Landing page, room, layout and themes
  components               Entry, chat, snippets, clipboard and shared UI
  lib                      REST client, Socket.IO state and highlighting worker
  proxy.ts                 Nonce-based CSP and no-store responses
tests/                     Vitest and Playwright suites
render.yaml                Render Blueprint
web/vercel.json            Next.js deployment settings
```

### Storage and consistency

Each room has an independent UUID. An invitation index maps the short code to the UUID. A Redis hash stores metadata, hashed sessions, message IDs, separate message fields and the clipboard revision list. The index and hash share an absolute expiration, including when the owner changes the duration. No cleanup job is required for an idle or sleeping server. Closing deletes both keys. Independent, hashed rate counters expire after 30 or 60 seconds.

A Lua compare-and-set checks the prior version and invitation before committing. This protects creation, slot allocation, code rotation and clipboard writes. A single API instance serializes room changes and local broadcasts. The server checks the clipboard base version before each update. Resending a message UUID already retained for that author returns its original acknowledgement. Reconnecting reloads the latest 25 messages, pins, clipboard history and membership. Older messages are cursor-paginated. Search and export fetch remaining pages on demand.

## Configuration

Use only the two public values in the web project. Rebuild after changing either. Put backend secrets in Render's secret settings. Never put them in a browser bundle, logs or Git.

| File or service | Variable | Local default and meaning |
| --- | --- | --- |
| web | NEXT_PUBLIC_API_URL | http://localhost:4200, absolute API origin without a trailing slash |
| web | NEXT_PUBLIC_TURNSTILE_SITE_KEY | Empty locally, public site key in production |
| server | NODE_ENV | development locally, production on Render |
| server | PORT | 4200 locally, provided by Render |
| server | WEB_ORIGIN | http://localhost:3200, one exact frontend origin without path or trailing slash |
| server | REDIS_URL | redis://127.0.0.1:6379, use the Upstash rediss:// connection string in production |
| server | REDIS_PREFIX | drop: for namespacing |
| server | TURNSTILE_SECRET_KEY | Empty locally, required in production |
| server | TRUST_PROXY_HOPS | 0 locally, set to the verified number of trusted proxies on the request path |
| server | MAX_PARTICIPANTS / MAX_MESSAGES | 20 / 500 |
| server | MAX_TEXT / MAX_CODE | 5000 / 50000 UTF-16 code units. MAX_CODE also bounds clipboard entries |
| server | MAX_REVISIONS / MAX_MINUTES | 10 / 1440 |

Limits are positive integers with the listed defaults as ceilings. If you lower them, align the public form hints, counters and duration options in the web workspace. Keep MAX_CODE at least as large as MAX_TEXT. The UI uses the standard limits.

## REST API

JSON requests and responses. All routes except health, create and join require `Authorization: Bearer <token>`. Replace `:id` with the room UUID returned by admission. Errors have `{ok:false,status,error}`. The API uses 400 for validation, 401 for invalid sessions, 403 for denied access or challenges, 404/410 for missing rooms, 409 for conflicts or capacity, 413 for size, 423 for closed admissions, 429 for rate limits and 503 for unavailable dependencies.

| Method and path | Input and result |
| --- | --- |
| GET /health | Redis readiness, cached for up to 30 seconds |
| POST /rooms | Optional nickname, password, minutes and captcha. Returns 201 with id, code, token and me |
| POST /rooms/join | Required code plus optional nickname, password and captcha. Same session result |
| GET /rooms/:id | Room settings and participant identities |
| GET /rooms/:id/session | Verify the current session and return the participant |
| DELETE /rooms/:id/session | Revoke this session, disconnect its sockets, return 204 |
| GET /rooms/:id/messages?before=UUID | Up to 25 messages in chronological order, with optional before cursor for the next older page |
| PATCH /rooms/:id | Owner only. Any of locked, accepting, minutes, regenerate=true or clear=true. Returns updated room |
| DELETE /rooms/:id | Owner only. Erase room and disconnect everyone, return 204 |

Nicknames allow letters, numbers, spaces, periods, underscores and dashes up to 32 characters. Passwords are at most 128 characters. The captcha field is mandatory when configured. Time changes apply from now and cannot extend beyond the original maximum lifetime.

## Socket.IO API

Connect at the API origin with `auth: {id, token}` and an allowed Origin. Send `room:join` after every connection. Every client event takes an object and an acknowledgement callback. Success returns `{ok:true,value?}`. Failures use the REST error shape.

| Client event | Payload and behavior |
| --- | --- |
| room:join | {} returns room, online IDs, pins, clipboard, serverTime, messages and optional before |
| room:leave | {} revokes the session |
| room:lock / room:close | Owner submits {locked} or {} |
| participant:typing | {typing} broadcasts participant and typing flag |
| participant:remove | Owner submits {id} to revoke a participant |
| message:send | {id,body,reply?,language?,title?,filename?} with a new client UUID, optional original message UUID and language key from shared/model.ts |
| message:edit / message:delete | {id,body} or {id}, author only |
| message:pin | {id,pinned} available to room members |
| clipboard:update / clipboard:clear | {version,body} or {version}, starting at version 0 |

Server broadcasts use the corresponding message event with a Message or the deleted UUID. Clipboard events carry the new revision and maximum history size. Additional events are `room:state`, `presence:update` (online IDs), `notice`, `messages:clear`, `participant:remove` (revoked client), `room:expired` and `room:close`. Typing indicators time out locally. Only connected sockets receive live notices.

## Security and operational model

- Codes range from 0000 to 9999. Redis reserves each active code atomically. Use a password when privacy matters because short codes are easy to guess. Eight unknown codes per IP within a minute temporarily block further attempts. Session bearer tokens have 256 random bits. Redis holds SHA-256 token digests. The web client keeps the token, room UUID and participant identity in tab session storage. Messages, clipboard data and drafts remain in memory. Links carry only the invitation code in a URL fragment.
- Passwords use salted scrypt with N=32768, r=8, p=3 and a timing-safe comparison. Password hashing concurrency is bounded. See the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- Zod validates data. The API enforces author and owner permissions and checks session validity on events. HTTP and Socket.IO input is capped at 320,000 bytes. Messages use escaped text nodes and only HTTP(S) links become clickable. A nonce-based CSP, no-referrer, no-store, Helmet and restricted origins limit exposure.
- Admission is limited to 15 creations and 45 joins per IP per minute. Password attempts are additionally limited per code. Room APIs allow 600 requests per IP per minute. Socket limits cover 150 connections per room per minute and 90 actions per token per 30 seconds. Shared campus NAT can make IP limits noticeable.
- The server does not log submitted content. Avoid adding request-body logging or analytics. Review hosting logs and provider backup/retention settings separately. Application TTLs govern the live data, with no claim about provider backup erasure.
- Network loss keeps the session valid for reconnection. Closing a tab alone does not revoke the server token. Offline sessions occupy slots until explicitly removed or expired. Ownership stays with the creator. If they leave without closing the room, it remains available until expiry with no replacement owner.

## Deployment

1. Create an [Upstash Redis](https://upstash.com/pricing/redis) database near your API region. Use the TLS Redis connection URL from the database console, including the password. The server uses ioredis over TCP. Keep eviction disabled if available. Use a dedicated database or unique key prefix.
2. Reserve a stable production frontend hostname in [Vercel](https://vercel.com/docs/monorepos). Import the monorepo, select **web** as Root Directory, enable including files outside that root so the shared module and lockfile are available, and use the Next.js preset. The included configuration installs from the workspace root and runs the web build. Wait to use the site until both public variables are set.
3. Add the exact frontend hostname to a [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) managed widget. Put the public site key on Vercel and the secret only on Render. The API calls Siteverify on creation and joining and checks the returned hostname. Challenge tokens are short-lived and single-use.
4. In Render create a Blueprint from `render.yaml` at the repository root or create one Node web service manually. Use the root directory, build with `npm ci --include=dev && npm run build -w server`, run `npm start -w server`, set `NODE_ENV=production`, and use `/health`. Provide REDIS_URL, TURNSTILE_SECRET_KEY and the exact HTTPS WEB_ORIGIN. Render supplies PORT. Verify the trusted proxy count against the actual network route. The Blueprint assumes one hop. Keep a **single instance**.
5. Set NEXT_PUBLIC_API_URL to the Render HTTPS origin and NEXT_PUBLIC_TURNSTILE_SITE_KEY to the public key. Redeploy Vercel. Use HTTPS on both services. The Socket.IO client upgrades over WSS. If you change domains, update the widget hostname and WEB_ORIGIN too.
6. Smoke test the HTTPS health check, challenge rejection and success, create/join from Wi-Fi and mobile data, WebSocket upgrade and polling fallback, lock, clipboard conflict, reconnect, leave, and expiration. Check that an expired session cannot read history. Keep staging credentials, frontends and databases separate.

### Capacity and known limitations

[Render Free](https://render.com/docs/free) can sleep after 15 minutes without inbound traffic. Cold starts can delay admission and reconnects. The [Upstash free tier](https://upstash.com/pricing/redis) lists 250 MB and 500,000 monthly commands. A user action can require several commands. Large rooms, repeated history reads and busy typing indicators can exhaust free quotas. Check [Vercel Hobby limits and eligibility](https://vercel.com/docs/plans/hobby) before institutional use. Quotas and terms can change. Monitor usage and avoid automatic paid upgrades.

This design targets small temporary groups. Multiple API replicas require coordinated presence, revocation and broadcasts, a Socket.IO adapter and appropriate routing for polling. No offline send queue or permanent backup is provided. A disconnected client must reconnect to see changes. Unacknowledged drafts can be retried. Lost owner tokens cannot be recovered. Browser notifications, clipboard writes and QR access depend on a secure context and device support. Automatic language detection is heuristic.

## Tests

Run with default local limits, a disposable local Redis on port 6379 and no Turnstile credentials. Integration tests use a random key prefix. Browser tests use a running development app or start one automatically.

```sh
npm run check
npm test
npx playwright install chromium
npm run e2e
# Alternatively, use installed Google Chrome
CHROME_CHANNEL=chrome npm run e2e
npm run build
npm audit --omit=dev
```

Set PLAYWRIGHT_BASE_URL to target an already running local build with its own matching API origin. Vitest exercises validation, language detection, password checks, admission races, session revocation, message permissions, deduplication, paging, concurrent revisions, rate limiting and actual Redis expiry. Playwright drives independent desktop and mobile browser contexts through invitation, messaging, hostile text rendering, code download, conflict resolution, reconnect and room management.
