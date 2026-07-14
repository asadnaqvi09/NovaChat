# NovaChat — Engineering Context (Source of Truth)

> **For Cursor / AI agents:** Read **this file first**. Do **not** re-parse `docs/NovaChat_PRD_Blueprint.pdf` unless a functional detail is missing here.
>
> - The PDF (and original PRD) is the **functional specification**.
> - **This README** is the **implementation standard** — including stack overrides below.
> - When PRD stack choices conflict with this file, **this file wins**.

---

## 1. What We Are Building

**NovaChat** is a WhatsApp-like, mobile-first, real-time messaging app:

- **Guiding principle:** *Fast, private, and reliable, without friction.*
- **V1 goal:** Credible one-to-one + group messaging, status stories, presence, offline-first sync, WebRTC calling, and Signal-inspired E2E encryption — portfolio-grade and production-shaped.
- **Non-goals for V1:** Monetization, ads, public channels/communities, bot platform, full desktop/web clients (data model should still leave room for them).

**Tagline / vision:** Give every person a fast, beautiful, and private place to talk — on any device, even with a bad connection.

### Three pillars

1. **Speed** — Optimistic UI, local-first SQLite, Socket.IO tuned for sub-200ms perceived latency.
2. **Trust** — E2E encryption, minimal server plaintext, explicit privacy controls.
3. **Craft** — Motion, spacing, typography, and micro-interactions are first-class (not late polish).

---

## 2. Implementation Stack (OVERRIDES PRD)

| Layer | **Use this** | Do **not** use (PRD leftovers) |
|-------|----------------|--------------------------------|
| Language | **JavaScript** (`.js` / `.jsx`) everywhere | TypeScript, Prisma types, shared TS packages |
| Mobile | **Expo + React Native** + **React Navigation** + **NativeWind (Tailwind)** (Expo Go OK for early UI; **EAS/dev build** required for WebRTC & some native modules) | Managed-only assumptions that block native call UI |
| Client state / API | **Redux Toolkit (RTK)** + **RTK Query** | Zustand, TanStack Query / React Query |
| Offline local DB | **SQLite** (`expo-sqlite`) | — |
| Secure small KV | **expo-secure-store** (+ optional MMKV via native build) | — |
| Backend | **Node.js** + **Express.js** | — |
| Realtime | **Socket.IO** (+ `@socket.io/redis-adapter`) | — |
| Primary DB | **MongoDB** via **Mongoose** | PostgreSQL, Prisma, raw SQL |
| Cache / ephemeral | **Redis** (OTP, presence, rate limits, socket adapter) | — |
| Jobs | **BullMQ** (status expiry, push dispatch, media cleanup) | — |
| Media | **Cloudinary** (+ **fluent-ffmpeg** / FFmpeg on server where needed) | — |
| Push | **Expo Notifications** (Expo push tokens) + optional **FCM** via Firebase Admin for native device tokens | Assuming Expo Go-only without `EXPO_PUBLIC_EAS_PROJECT_ID` |
| Calling | **WebRTC** (`react-native-webrtc`) + coturn — **needs custom/dev build** | Assuming Expo Go alone is enough for calls |
| Validation | **Joi** (preferred) at API boundaries | — |
| Logging (backend) | **Winston** | Pino, ad-hoc `console.log` in prod paths |
| Testing | Jest, RNTL, Detox, Artillery/k6 | — |

### Stack change rationale (for implementers)

- **JS instead of TS** — Keep velocity and one language across RN + Express; use clear folder contracts and runtime validation (Joi/Zod) instead of compile-time types.
- **MongoDB + Mongoose instead of Postgres + Prisma** — Document model fits chat aggregates (members embedded or referenced, message metadata, flexible `metadata`); indexes replace SQL constraints; uniqueness via compound indexes.
- **RTK + RTK Query instead of Zustand + React Query** — Single Redux store for UI/session + RTK Query cache for REST; sockets and SQLite remain the source of truth for live chat data; RTK slices for auth, presence UI, call UI, composer, and feature flags.

---

## 3. Design Reference (Figma Make — VERIFIED)

**Primary UI kit (visual + layout ground truth):**  
[NovaChat Mobile UI Kit — Figma Make](https://www.figma.com/make/86HKwlhvIOtzUtPTTlubjM/Design-NovaChat-Mobile-UI-Kit?code-node-id=0-9&p=f&t=bWezR3SitD3vxVnH-0&fullscreen=1)

| Meta | Value |
|------|--------|
| File key | `86HKwlhvIOtzUtPTTlubjM` |
| MCP access | ✅ **Readable** (edit access confirmed) |
| Frame | **iPhone 15 Pro** — **393 × 852** |
| Font | **Inter** (weights 400 / 500 / 600 / 700 / 800) |
| Icons | **Lucide** (stroke ~1.8–2.5) |
| Kit structure | Interactive gallery: sidebar of 16 screens × light/dark × 4 UI states |

> **For agents:** This Figma Make file is a **web React + inline-style reference**, not production RN code. Re-implement screens in **React Native** with `StyleSheet` / theme tokens. Do **not** copy Tailwind/shadcn scaffold or Vite web chrome into the mobile app. Match layouts, copy, tokens, and states below.

### 3.1 How to share Figma edit access (if MCP fails again)

1. Open the Make file as **owner** → **Share**.
2. Invite the Cursor Figma MCP account email (MCP `whoami`; e.g. `nasad8569@gmail.com`) with **Can edit**.
3. Re-auth Figma MCP in Cursor if needed, then re-pull design context.

### 3.2 Screen catalog (16 screens — implement 1:1)

Grouped as in the Make kit (`App.tsx` screen map):

| # | Screen ID | Group | RN route / notes |
|---|-----------|--------|------------------|
| 1 | `splash` | Onboarding | Brand logo pop + pulse rings + tagline **“Stay connected, beautifully.”** |
| 2 | `phone-entry` | Onboarding | Country sheet + phone field; CTA **Continue →**; Terms/Privacy footer |
| 3 | `otp` | Onboarding | Shield icon; **6 digit boxes**; resend countdown; Verify + “Wrong number?” |
| 4 | `profile-setup` | Onboarding | Avatar + camera badge; color chips; Display Name (**/25**); optional Bio; **Get Started** |
| 5 | `home-chats` | Home | Title + search/overflow; pinned chats; FAB new chat; bottom tabs |
| 6 | `home-status` | Home | My Status + Recent / Viewed rings |
| 7 | `home-calls` | Home | Call history list (missed in red) |
| 8 | `chat` | Messaging | Header online/typing; bubbles; reply quote; reactions; composer mic↔send |
| 9 | `voice-recording` | Messaging | Waveform overlay, slide-to-cancel |
| 10 | `media-viewer` | Messaging | Full-bleed black; share / save / delete |
| 11 | `group-info` | Calls & Groups | Icon, members + Admin tags, mute/invite/leave |
| 12 | `incoming-call` | Calls & Groups | Blurred bg; decline (red) / accept (green) + pulse rings |
| 13 | `video-call` | Calls & Groups | Remote full-bleed + local PIP; mute / flip / video / end |
| 14 | `group-call` | Calls & Groups | Adaptive grid; active-speaker green glow |
| 15 | `settings` | System | Profile card; Account / Privacy / Notifications / Storage / Sessions / Help / Logout |
| 16 | `search` | System | Modal; sectioned Chats / Contacts / Messages |

**Every screen must support four UI variants** (from kit):  
`normal` | `skeleton` (shimmer) | `empty` | `error` (+ **Try Again**).

### 3.3 Design tokens (from Make `shared.tsx` — `N`)

Use these exact hex values in `client/src/theme/`:

```js
// Light
bg: '#FFFFFF'
surface: '#F5F6F8'
surface2: '#ECEEF2'
border: 'rgba(0,0,0,0.08)'
text: '#0B0D10'
textSecondary: '#6B7280'
textTertiary: '#9CA3AF'
bubbleOther: '#F0F2F5'

// Dark
bg: '#0B0D10'
surface: '#16191E'
surface2: '#1C2029'
border: 'rgba(255,255,255,0.08)'
text: '#F9FAFB'
textSecondary: '#9CA3AF'
textTertiary: '#6B7280'
bubbleOther: '#1E2330'

// Brand / status
green: '#22C55E'
greenDark: '#16A34A'
gradient: ['#16A34A', '#22C55E'] // 135deg
gradientPressed: ['#15803D', '#16A34A']
red: '#EF4444'
orange: '#F97316'
blue: '#3B82F6'
```

**Brand wordmark pattern:** `Nova` in primary text + `Chat` in green (`#16A34A` / `#22C55E`).

**Typography (approx from kit):** display/onboarding headlines ~28–32 / 800; screen titles ~24 / 700; chat names ~17 / 600; body ~15–16 / 400–500; captions ~11–13; micro badges ~10–11.

**Spacing / geometry**
- Base-4 scale: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48.
- Screen horizontal padding often **24** (onboarding) or **16–20** (lists).
- Primary CTA: height **56**, radius **16**, full-width green gradient.
- Inputs: height **56**, radius **16**; focused = green border + soft green glow ring.
- Message bubbles: max width ~**260** on 393 frame (~66%); radii **18 / 18 / 4 / 18** (sent) or **18 / 18 / 18 / 4** (received).
- Touch targets: **44×44** minimum (back, search, overflow).
- FAB / round send: ~40–56 diameter with soft green shadow.
- Avatar sizes in kit: **36** (header), **48** (list), **104** (profile setup); online dot = green, ~25% of size.
- Bottom tab bar height ~**82** (includes home-indicator padding).
- Phone chrome in mocks: Dynamic Island + home indicator — **do not** hardcode fake chrome in production RN; use safe-area insets instead.

### 3.4 Shared components to rebuild in RN

Mirror these from Make → `client/src/components/`:

| Make primitive | RN responsibility |
|----------------|-------------------|
| `PhoneFrame` / `StatusBar` | Safe area + optional status styling only |
| `Avatar` | Initials + deterministic color; optional status/story ring |
| `GreenButton` | Primary CTA |
| `MessageBubble` | Reply quote, ticks (`Check` / `CheckCheck`), reactions |
| `ComposerBar` | Attach / input / emoji / camera / mic↔send morph |
| `BottomNav` | Chats · Status · Calls |
| `HomeHeader` / `BackHeader` | Title + actions |
| `UnreadBadge` | Gradient pill, `99+` |
| `SettingsRow` | Icon chip + label + chevron; destructive red |
| `EmptyState` / `ErrorState` | Centered illustration + CTA |
| `SkeletonLine` / `SkeletonCircle` | Shimmer (~1.6s) |

**Motion (from kit CSS):** `nova-shimmer`, `nova-pulse`, `nova-pop`, `nova-ring` — rebuild with Reanimated; respect Reduce Motion.

### 3.5 Sample / mock content (for UI polish)

Kit fixtures (reuse names for demos): Sarah Chen, Marcus Johnson, Aisha Patel, Team Nova 🚀, etc. Conversations show pinned chats, muted rows, group last-message prefixes (`Marcus: …`). Keep realistic copy — no lorem ipsum.

### 3.6 Agent implementation rule

When building or restyling UI:

1. Pull latest Make source via Figma MCP if layout is ambiguous.
2. Prefer tokens in **§3.3** over inventing new greys/purples.
3. Ship all four states (`normal` / `skeleton` / `empty` / `error`) for list and chat surfaces.
4. Match onboarding copy and CTA labels from §3.2 unless product copy changes.

---

## 4. Repo Layout (Target)

```
NovaChat/
├── README.md                 ← YOU ARE HERE (agent context)
├── docs/
│   └── NovaChat_PRD_Blueprint.pdf   ← functional reference only
├── client/                   ← Expo + React Native (JavaScript) + NativeWind
│   ├── App.js / global.css / babel.config.js / metro.config.js / tailwind.config.js
│   └── src/
│       ├── app/              # providers, navigation
│       ├── screens/          # auth, home, chat, group, status, calls, settings, search
│       ├── components/       # ui, chat, calls
│       ├── hooks/
│       ├── services/         # api, socket, crypto, media, storage, push
│       ├── store/            # Redux + RTK Query
│       ├── theme/            # colors, spacing, typography (+ Tailwind theme)
│       ├── localization/
│       ├── constants/
│       └── utils/
└── server/                   ← Express + Socket.IO (JavaScript)
    └── src/
        ├── server.js
        ├── config/
        ├── modules/          # auth, users, contacts, chats, messages, groups, …
        ├── sockets/
        ├── models/           # Mongoose schemas
        ├── jobs/             # BullMQ workers
        ├── middleware/
        └── utils/
```

Monorepo optional later; V1 may be simple `client/` + `server/` without a shared TypeScript package. Share JSON contracts / OpenAPI if needed.

---

## 5. Feature Checklist (V1)

Implement these capabilities (names map 1:1 to product scope):

| Feature | Notes |
|---------|--------|
| WhatsApp-like login | Phone + OTP; no password in V1 |
| One-to-one messaging | Real-time text; delivery states |
| Direct reply | Quote `replyToMessageId` |
| Message reactions | One emoji per user per message |
| Forward messages | Cap **5** chats per forward |
| Starred messages | Per-user; private |
| Photo sharing | Compress → upload (Cloudinary) → send |
| Voice notes | Hold-to-record, waveform, ≤ 3 min |
| Online / offline | Redis presence |
| Last seen | Persist on disconnect; privacy toggle |
| Typing indicator | Debounced; server TTL ~5s |
| Status uploads | Text/media; 24h TTL |
| View status | Stories-style viewer + viewed-by |
| Group chat | Multi-member rooms |
| Group admin controls | Promote/demote, kick, admins-only mode |
| Pinned chats | Max **3** pins per user |
| Archived chats | Per-user hide from main list |
| Voice calling | WebRTC 1:1 |
| Video calling | WebRTC 1:1 + adaptive quality |
| Group calling | Mesh ≤ **8** participants (SFU later) |
| Advanced E2E encryption | X3DH + Double Ratchet concepts; use audited lib |
| Multiple devices | Concurrent sessions per account |
| Cross-device sync | `syncSeq` deltas + live `sync:delta` |

**Architecture-ready (schema/API in V1, thin UI):** contact hash sync, invite links, join-request approval, favorites, fuller pin-in-chat, status privacy lists, video/docs message types.

---

## 6. Personas & Key Journeys (Condensed)

**Personas:** Priya (student, voice notes + groups), Ahmed (1:1 + calls), Ibrahim family (simple UI + group video), Sarah (star/search/archive), Atlas team (admin + mute).

**Must implement these flows:**

1. **Onboarding** — Splash → phone → OTP → profile (if new) → Chats empty state.
2. **First message** — New chat → compose → optimistic sending → sent → delivered → seen.
3. **Group + media** — Create group → multi-image send with progress/retry.
4. **Call** — Outgoing/incoming → SDP/ICE → connected timer → call history.
5. **Second device** — Same phone OTP → new device session → history + prefs sync.

---

## 7. Functional Requirements (Testable)

### Auth
- FR-1 OTP login only (V1).
- FR-2 Rate-limit OTP per number + IP.
- FR-3 JWT access (~15 min) + rotating refresh (~30 days, single-use).
- FR-4 Multiple concurrent device sessions.
- FR-5 List/revoke sessions in Settings.

### Messaging
- FR-6 Real-time delivery; server queue + push when offline.
- FR-7 States: `sent` / `delivered` / `seen` per recipient.
- FR-8 Reply, forward, delete-for-me, delete-for-everyone (window ~1h).
- FR-9 Reactions with realtime updates.
- FR-10 Per-user starring.

### Groups / Media / Status / Presence / Calls / Sync / Push / E2E
- FR-11–14 Groups + admin + admins-only + invite links (ready).
- FR-15–17 Images + voice notes + upload progress/retry.
- FR-18–19 Status 24h + view tracking.
- FR-20 Online, last-seen, typing, recording indicators (scoped to chat peers).
- FR-21–23 Voice/video + group calls + call history.
- FR-24 Sync pin/archive/star/read across devices.
- FR-25 FCM/APNs deep-link notifications.
- FR-26 E2E so server cannot read message bodies.

### Non-functionals (targets)
- P95 message latency &lt; 300ms (two online clients).
- Cold start &lt; 2s mid-tier.
- No loss: persist before `message:ack`.
- Socket.IO state externalized via Redis adapter.
- Offline: compose + browse cache; sync on reconnect.

---

## 8. Domain Model (MongoDB / Mongoose)

Use **`_id: ObjectId`** (or UUID strings if preferred for merge — pick one and stay consistent; ObjectId default is fine). Mirror PRD tables as collections/documents.

### Collections overview

```
users
devices
refreshTokens
contacts
chats                 # type: 'direct' | 'group'
                      # group fields embedded OR separate Group doc ref'd by chatId
chatMembers           # or embed members[] on chat for small groups (see tradeoffs)
messages
messageStatuses       # or embed Map per message for small fanout
messageReactions
starredMessages
mediaAttachments      # or embed on message
statusUpdates
statusViews
calls
callParticipants
groupInviteLinks
deviceKeys            # public pre-key material only
syncEvents            # append-only sync log per user
```

### Recommended shapes (illustrative)

**User**

```js
{
  phoneNumber: String, unique, // E.164
  displayName: String,
  username: String, // unique, sparse — future
  avatarMediaKey: String,
  aboutText: { type: String, default: 'Hey there! I am using NovaChat.' },
  lastSeenAt: Date,
  lastSeenVisible: { type: Boolean, default: true },
  isOnline: { type: Boolean, default: false }, // mirrored from Redis on disconnect
  createdAt, updatedAt
}
```

**Device** — `userId`, `platform` (`ios`|`android`), `pushToken`, `appVersion`, `lastActiveAt`.

**RefreshToken** — `deviceId`, `tokenHash` (unique), `expiresAt`, `revokedAt`.

**Contact** — `ownerId`, `contactUserId`, `rawPhoneHash`, `localName`, `isFavorite`; unique `(ownerId, rawPhoneHash)`.

**Chat**

```js
{
  type: 'direct' | 'group',
  lastMessageAt: Date,
  // if group:
  group: {
    name, description, iconMediaKey,
    adminsOnlyMessaging: Boolean,
    adminsOnlyEditInfo: Boolean,
    createdBy: ObjectId
  }
}
```

**ChatMember** (prefer **separate collection** for indexing pin/archive/unread)

```js
{
  chatId, userId,
  role: 'admin' | 'member',
  unreadCount: Number,
  pinnedAt, archivedAt, mutedUntil,
  lastReadMessageId,
  joinedAt, leftAt
}
// indexes: { userId: 1, leftAt: 1 }, { chatId: 1, userId: 1 } unique
```

**Message**

```js
{
  chatId, senderId,
  clientMessageId: String, // UUID from client — idempotency
  type: 'text' | 'image' | 'voice' | 'video' | 'doc' | 'system',
  ciphertext: Buffer | String, // production: ciphertext only
  plaintextPreview: String,    // DEV ONLY — never in prod
  replyToMessageId,
  forwardedFromMessageId,
  metadata: Mixed, // waveform[], dims, etc.
  deletedAt, deletedForEveryone: Boolean,
  createdAt
}
// unique: { chatId, senderId, clientMessageId }
// index: { chatId: 1, createdAt: -1 }
```

**MessageStatus** — `{ messageId, userId, state: 'sent'|'delivered'|'seen', updatedAt }` unique pair.

**Reaction** — `{ messageId, userId, emoji }` unique `(messageId, userId)`.

**StarredMessage** — `{ userId, messageId, starredAt }` unique pair.

**StatusUpdate** — text/media/backgroundColor, `privacy`, `expiresAt = createdAt + 24h`.

**Call** — `chatId`, `initiatorId`, `type` voice|video, `scope` direct|group, `status`, `startedAt`, `endedAt`.

**DeviceKeys** — public identity / signed pre-key / OTPs only (never private keys).

**SyncEvent** — `{ userId, entityType, entityId, action, payload, seq }` with compound index `{ userId: 1, seq: 1 }` (use monotonic `seq` Number or ObjectId order carefully).

### Index & integrity notes (Mongo)

- Enforce uniqueness with **compound unique indexes** (replaces SQL UNIQUE).
- Soft-delete leaves via `leftAt` / `deletedAt`; filter in queries.
- Denormalize `unreadCount` and `lastMessageAt` carefully (update in service transactions / ordered ops).
- Prefer **service-layer transactions** (`session.withTransaction`) when updating message + statuses + unread together.

---

## 9. REST API Contracts

**Base:** `/v1`  
**Auth:** `Authorization: Bearer <accessToken>` except `/auth/otp/*`  
**Envelope:**

```json
{ "success": true, "data": {}, "error": null }
{ "success": false, "data": null, "error": { "message": "...", "code": "..." } }
```

### Auth
- `POST /auth/otp/request` `{ phone }`
- `POST /auth/otp/verify` `{ phone, otp, device }`
- `POST /auth/token/refresh` `{ refreshToken }`
- `GET /auth/sessions` · `DELETE /auth/sessions/:deviceId`

### Users
- `GET|PATCH /users/me`
- `POST /users/me/avatar` · `POST /users/me/avatar/confirm`
- `GET /users/:id`

### Contacts
- `POST /contacts/sync` `{ hashedNumbers[] }`
- `GET /contacts` · `POST /contacts` (manual / demo)

### Chats & messages
- `GET /chats?filter=active|archived`
- `POST /chats` `{ type: 'direct', userId }`
- `PATCH /chats/:id/pin|unpin|archive|unarchive|mute`
- `GET /chats/:id/messages?before=&limit=`
- `POST /chats/:id/messages` (REST fallback for offline queue)
- `DELETE /messages/:id?scope=me|everyone`
- `POST|DELETE /messages/:id/reactions`
- `POST|DELETE /messages/:id/star` · `GET /messages/starred`
- `POST /messages/:id/forward` `{ toChatIds }` max 5

### Groups / Status / Media / Calls / Settings / Search
- Groups: create, patch, members add/remove, promote/demote, leave, invite-link, join
- Status: CRUD-ish feed, view, views list
- Media: `POST /media/upload-url` (Cloudinary signature / upload params)
- Calls: `POST /calls`, history, patch status
- Settings: privacy + notifications patches
- `GET /search?q=` — **names/contacts/groups only**; message content search is **client-local** (E2E)

OTP: Redis `sha256(otp + salt)`, 5 min TTL, max ~3 req / 10 min / number, ~10 / hour / IP.

---

## 10. Socket.IO Architecture

### Namespaces
- `/` — messaging, presence, sync
- `/calls` — WebRTC signaling only (isolate load)

### Rooms
- `chat:{chatId}` — messages, typing, reactions, receipts
- `user:{userId}` — multi-device ring, sync, profile
- `call:{callId}` — under `/calls`

### Handshake
`io(url, { auth: { token: accessToken }, transports: ['websocket'] })`  
Middleware verifies JWT → `socket.data.userId` / `deviceId` → join user room + all active chat rooms.

### Event catalog

| Event | Dir | Purpose |
|-------|-----|---------|
| `message:send` | C→S | New message (+ ack callback) |
| `message:ack` | S→C | Persist confirm to sender |
| `message:new` | S→C | Deliver to peers |
| `message:delivered` / `message:seen` | C→S | Receipts |
| `message:status` | S→C | Relay state |
| `message:deleted` | S→C | Delete-for-everyone |
| `reaction:update` / `reaction:remove` | C↔S | Reactions |
| `typing:start` / `typing:stop` | C↔S | Typing (TTL 5s) |
| `voice:recording:start/stop` | C↔S | Recording indicator |
| `presence:update` | S→C | Online/offline/lastSeen |
| `group:member_added/removed` | S→C | Membership |
| `group:updated` | S→C | Group meta |
| `sync:delta` | S→C | Cross-device |
| `call:incoming/offer/answer/candidate/accept/end` | `/calls` | WebRTC |

**Heartbeat:** Engine.IO ping ~25s. Client reconnect: exp backoff 1s→30s + jitter.  
**Presence:** Redis device-count; online if count &gt; 0; ~10s grace on reconnect.

---

## 11. WebRTC Calling

1. `POST /calls` → status `ringing` → `call:incoming` to callee devices.
2. First accept wins; cancel others.
3. Offer / answer / ICE via `/calls` room.
4. STUN (dev: Google public; prod: coturn) + TURN with short-lived HMAC credentials (`STUN_URLS` / `TURN_URLS` / `TURN_SECRET` / `TURN_TTL_SECONDS`).
5. Audio: Opus + AEC/NS/AGC. Video: ≤720p/30; simulcast for groups.
6. ICE restart on disconnect &gt; ~3s; end after ~15s hard failure.
7. Group V1 = **full mesh ≤ 8**; document SFU (mediasoup/LiveKit) migration for V2.
8. **Client media:** `react-native-webrtc` on **EAS development / preview** or `expo run:android` only — not Expo Go. See `server/src/modules/calls/MODULE_12_CALLS_REPORT.md`.

---

## 12. Offline-First & Sync

- **SQLite** is read-path for chat UI; network is sync only.
- **Outbox** table for offline mutations; drain when socket authenticated.
- Idempotent sends via `clientMessageId` (+ unique index).
- Reconnect: `GET /sync?since={lastSyncSeq}` + live `sync:delta`.
- Conflict policy: append-only messages; last-writer-wins on user-owned fields (pin/archive); group info LWW by server `updatedAt`.
- Media transfers: separate queue so big uploads don’t block text outbox.
- Media disk cache: LRU (default ~2GB).

---

## 13. E2E Encryption (Conceptual)

- Per-device identity keys + signed pre-key + one-time pre-keys; server stores **public** material only.
- X3DH-style first contact → Double Ratchet per session.
- Message/media: client encrypt → server stores ciphertext / opaque blobs.
- Groups: sender-key distribution over pairwise sessions; rotate on membership change.
- Threat model honesty: server still sees metadata (who/when/size/membership/receipts), **not** content.
- Prefer wrapping a vetted library (e.g. libsignal-compatible) over homemade crypto.

---

## 14. Navigation & Screens

```
RootNavigator
├── AuthStack: Splash → PhoneEntry → OtpVerify → ProfileSetup
└── MainStack
    ├── HomeTabs: Chats | Status | Calls
    ├── ChatScreen, ContactPicker, GroupCreate, GroupInfo
    ├── MediaViewer, StatusViewer, StatusCreate, Search
    ├── Settings (Privacy, Sessions, Notifications, Storage)
    ├── ArchivedChats, StarredMessages
    └── CallStack: Incoming | Outgoing | Active | GroupCallGrid
```

Deep links: `novachat://chat/:chatId`, `call/:callId`, `status/:userId`, `profile/:userId`.

**UI/UX rules:** two-tap for core actions; optimistic everything; never blank (skeletons/empty/error); thumb-zone CTAs; one accent color family.

Screen specs (implement against design system + Figma): Splash, Phone, OTP, Profile, Chats list (+ FAB), Status tab, Calls tab, Chat (bubbles, ticks, composer mic morph), Voice overlay, Media viewer, Group info, Call UIs, Settings, Search, Archived/Starred.

---

## 15. Client Architecture (RTK)

```
store/
├── index.js                 # configureStore
├── hooks.js                 # useAppDispatch / useAppSelector
├── slices/
│   ├── authSlice.js         # tokens, user, session status
│   ├── uiSlice.js           # sheets, theme, composer UI
│   ├── presenceSlice.js     # typing/online maps for UI
│   └── callSlice.js         # call UI / session glue
└── api/
    ├── baseApi.js           # createApi + baseQuery with refresh
    ├── authApi.js
    ├── chatsApi.js
    ├── messagesApi.js
    ├── groupsApi.js
    ├── statusApi.js
    ├── mediaApi.js
    └── syncApi.js
```

**Rules of thumb**
- RTK Query = REST caching/mutations (profile, chat list hydration, history pagination bootstrap).
- Redux slices = ephemeral UI + auth bootstrap.
- **Live messages / presence / reactions** = Socket middleware or listeners that update SQLite + optional Redux for “live strip” only — do not treat RTK Query as the sole chat log.
- After socket `message:new`, invalidate/refetch sparingly; prefer local SQLite upsert + chat list denormalized preview update.

---

## 16. Server Module Pattern

Each module: `routes.js` → `controller.js` → `service.js` → `model.js` (Mongoose).  
Sockets: `handlers/*.js` call the same services (single write path).  
Jobs (BullMQ): `statusExpiry`, `pushDispatch`, `mediaCleanup`.

**Security baselines**
- Helmet, CORS allow-list, Joi/Zod validation, rate limits (Redis), request size limits.
- Parameterized Mongoose queries; never interpolate user input into operators blindly (`$` injection hygiene).
- Tokens hashed at rest; rotation + reuse detection → revoke sessions.
- Forward fan-out ≤ 5; burst throttles on `message:send`.

---

## 17. Security, Testing, Deployment (Brief)

- TLS everywhere; secrets via env / secret manager; no secrets in logs.
- JWT: development may use placeholders (console warn); **production refuses** insecure/short secrets. `/health` exposes `jwtPlaceholders` without leaking secret values.
- Socket.IO Redis adapter is optional — enabled when Redis is reachable, otherwise in-memory (fine for single-instance demos).
- Hardening smoke: `cd server && npm run smoke:hardening` (helmet, `X-Request-Id`, rate-limit headers, JWT policy, health flags).
- Showcase device checklist: [`docs/SHOWCASE_QA.md`](docs/SHOWCASE_QA.md). Full Detox E2E is optional; prefer smokes + two-device manual pass.
- Deploy: Docker Compose (Mongo, Redis, API), staging mirror, prod LB + sticky/Redis adapter for multi-instance Socket.IO, BullMQ workers, FCM configured, monitoring (**Winston** → aggregator).

---

## 18. Build Order (Recommended Sprints)

Use this order so Cursor chats can pick a slice without boiling the ocean:

1. **Skeleton** — monorepo folders, Express health, Mongoose connect, RN app shell + theme tokens + navigation.
2. **Auth** — OTP (Redis), JWT/refresh, secure storage, RootNavigator gating, RTK auth + RTK Query auth endpoints.
3. **Users / contacts** — profile setup, manual contacts (demo), create direct chat.
4. **Messaging core** — Socket rooms, send/ack/new, SQLite + optimistic UI, delivery/seen.
5. **Chat UX extras** — reply, reactions, star, forward, delete.
6. **Media & voice** — Cloudinary upload, image compress, voice notes + FFmpeg if needed.
7. **Groups & admin** — create, roles, mute, admins-only.
8. **Presence & typing** — Redis presence + indicators.
9. **Status** — post/view/expire job.
10. **Pin / archive / sync** — syncEvents + multi-device.
11. **Calls** — 1:1 voice → video → group mesh.
12. **E2E** — keys + encrypt/decrypt path (can feature-flag for earlier plaintext-dev mode).
13. **Push / polish / hardening** — FCM, rate limits, tests, observability.

---

## 19. Coding Standards (MANDATORY for all Cursor-generated code)

Every agent generating or editing NovaChat code **must** follow these rules. Treat them as hard requirements, not suggestions.

### 19.1 Code quality

- Write **clean, optimized, readable** JavaScript — no dead code, no unexplained magic numbers, no giant god-files.
- Prefer **small focused modules** (one clear responsibility per file/function).
- Use **descriptive, user-intent function names**: `sendDirectMessage`, `markMessageDelivered`, `requestOtp`, `joinChatRoom` — not `doStuff`, `handle1`, `temp`, `fn`.
- Use consistent naming: `camelCase` for vars/functions, `PascalCase` for components/models, `UPPER_SNAKE` for env constants.
- Avoid deep nesting; early-return on errors; keep React components presentational where possible.
- Optimize hot paths (chat list, message render, socket handlers): no unnecessary re-renders, avoid N+1 DB queries, index Mongo queries used in messaging.

### 19.2 Error handling

- Wrap **every** async path (controllers, services, socket handlers, jobs, media/crypto) in proper `try/catch`.
- Never swallow errors silently — log with context, then return a safe user-facing message.
- API errors always use the envelope: `{ success: false, data: null, error: { message, code } }` with correct HTTP status.
- Socket handlers: acknowledge failures via ack callback; do not leave clients hanging.
- Client: surface recoverable errors with toast/inline UI; offer **retry** for send/upload failures; never crash the whole screen on a single failed request.

### 19.3 UX functionality (client)

- **Optimistic UI** for send/react/star/pin where safe; reconcile on ack; rollback + clear indicator on failure.
- Loading → skeleton (not bare spinner for lists); empty → illustration + CTA; offline → queue + visible “waiting for network”.
- Delivery ticks, typing dots, last-seen, mute/pin/archive affordances must feel WhatsApp-familiar and obvious.
- Accessibility: labels on icon-only buttons, ≥44pt targets, respect Reduce Motion.
- Match Figma / design tokens; polish micro-interactions that communicate state (send, react pop, sheet spring).

### 19.4 Backend logging — Winston only

- Use **Winston** for all server logging (HTTP, socket, jobs, auth, media). Do **not** use `console.log` for production paths or Pino.
- Configure levels: `error` / `warn` / `info` / `http` / `debug`; JSON format in production, readable in development.
- Log **structured** fields: `requestId`, `userId`, `chatId`, `event`, `durationMs` — never log OTP plaintext, tokens, ciphertext keys, or refresh tokens.
- Centralize logger in e.g. `server/src/utils/logger.js` and import everywhere.

### 19.5 Agent Rules (Do / Don’t)

**Do**
- Prefer **this README** for architecture and stack.
- Implement in **JavaScript**, **Mongoose**, **RTK + RTK Query**, **Winston**.
- Match UI to **Figma Make** + design tokens.
- Keep response envelope `{ success, data, error }`.
- Ship clean names, solid error handling, and complete UX states on every screen/feature.

**Don’t**
- Re-introduce TypeScript, Prisma, PostgreSQL, Zustand, or Pino “because the PRD said so.”
- Block chat list rendering on network when SQLite has cache.
- Store plaintext message bodies in Mongo in production mode.
- Leave `TODO` stubs for error paths or empty catch blocks.
- Implement SFU / channels / payments in V1 unless explicitly asked.

---

## 20. Original PRD Location

| Asset | Path / URL |
|-------|------------|
| Functional PRD + original stack | [`docs/NovaChat_PRD_Blueprint.pdf`](docs/NovaChat_PRD_Blueprint.pdf) |
| Design kit | [Figma Make — NovaChat Mobile UI Kit](https://www.figma.com/make/86HKwlhvIOtzUtPTTlubjM/Design-NovaChat-Mobile-UI-Kit?code-node-id=0-9&p=f&t=bWezR3SitD3vxVnH-0&fullscreen=1) |

PRD version referenced: **1.0** (49 pages). This README absorbs Sections 1–27 into an agent-ready, **stack-corrected** blueprint.

---

*NovaChat — Fast, private, and reliable, without friction.*
