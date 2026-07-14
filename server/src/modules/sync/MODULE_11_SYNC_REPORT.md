# Module 11 — Sync + multi-device Report (Roman Urdu)

> Cross-device sync: append-only `SyncEvent` log, REST catch-up, live `sync:delta` — pin / archive / mute / star / profile prefs.

---

## 1. Maqsad

Same account ke do devices par membership prefs (pin / archive / mute), starred messages, aur profile / privacy toggles sync hon. Device A change kare → Device B REST `GET /v1/sync?since=` ya live socket `sync:delta` se bina manual refresh ke update ho. Events append-only; client idempotent apply (`lastSyncSeq`).

---

## 2. Backend

### Seq strategy
- **User.syncSeq** pe Mongo atomic `$inc` — har user ke liye monotonic `seq`
- Redis INCR use nahi kiya (smoke + Redis-less dev reliable rahe)
- `SyncEvent` compound unique index `{ userId: 1, seq: 1 }`

### Model
- **SyncEvent** — `{ userId, entityType, entityId, action, payload, seq }`
- entityType: `chat` | `message` | `user`

### REST (`/v1/sync`, auth)
| Method | Path | Kaam |
|--------|------|------|
| `GET` | `/?since=&limit=` | Events with `seq > since`, ordered; `nextCursor`, `latestSeq`, `hasMore` (default limit 100, max 200) |
| `GET` | `/seq` | Current user `latestSeq` |

### Emit points (same write path, safe wrapper)
| Action | Trigger |
|--------|---------|
| `chat.pin` / `chat.unpin` | chats pin/unpin |
| `chat.archive` / `chat.unarchive` | archive/unarchive |
| `chat.mute` / `chat.unmute` | mute/unmute |
| `message.star` / `message.unstar` | extras star |
| `user.profile.patch` | `PATCH /users/me` |

Pin/archive HTTP APIs pehle se the — Module 11 sirf SyncEvent + `sync:delta` add karta hai.

### Sockets
- Append ke baad `sync:delta` → room `user:{userId}` (sab devices)
- `sync.handler.js` — optional `sync:seq` ack (latestSeq); catch-up primarily REST

Smoke: `npm run smoke:sync` — do tokens (same phone), pin → B socket + REST, archive, star, `since` pagination.

---

## 3. Frontend

| Piece | File / kaam |
|-------|-------------|
| `syncApi` | RTK Query `GET /sync`, `GET /sync/seq`; `store/index.js` side-effect import |
| `syncStorage` | SecureStore `lastSyncSeq` |
| `applySyncEvents` | chat.* → invalidate Chats lists; message.star → STARRED + chat Messages; profile → User + auth patch |
| `useSyncBindings` | SocketProvider: connect / foreground catch-up; live `sync:delta` (gap → full catch-up) |
| socket | `SOCKET_EVENTS.SYNC_DELTA` + `subscribeSyncDelta` |

UX quiet — har delta pe toast nahi; cache invalidate se second session pin/archive reflect karta hai.

---

## 4. Next

**Module 12 — Calls** (WebRTC 1:1 voice → video → group mesh ≤8, `/calls` namespace).  
E2E / Push / FCM is module me nahi.

---

*NovaChat Module 11 — Sync + multi-device complete.*
