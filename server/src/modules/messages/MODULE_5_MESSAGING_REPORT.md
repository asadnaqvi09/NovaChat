# Module 5 — Messaging core Report (Roman Urdu)

> Backend + frontend overview for **NovaChat Module 5**.

---

## 1. Maqsad

Text messaging ka core path: persist → ack → peer deliver → delivered/seen ticks. Optimistic UI + SQLite cache + outbox se offline sends queue. Reply/reactions/forward baad me (Module 6).

---

## 2. Backend

### Models
- **Message** — `chatId`, `senderId`, `clientMessageId` (unique triple), `type`, `plaintextPreview`, `ciphertext`, status helpers
- **MessageStatus** — per-recipient `sent` / `delivered` / `seen`

### REST
| Method | Path | Kaam |
|--------|------|------|
| `GET` | `/chats/:id/messages?before=&limit=` | History (oldest→newest in `data.messages`) |
| `POST` | `/chats/:id/messages` | REST fallback send (offline queue) |
| `POST` | `/messages/delivered` | `{ chatId, messageIds[] }` |
| `POST` | `/messages/seen` | `{ chatId, upToMessageId? }` |

### Sockets
- Connect pe active chat rooms join + `user:{userId}`
- `message:send` → persist → ack callback → `message:new` (chat room + member user rooms)
- `message:delivered` / `message:seen` → `message:status` relay
- `chat:join` / `chat:leave`

Smoke: `npm run smoke:messages`

---

## 3. Frontend

| Piece | File |
|-------|------|
| SQLite | `services/storage/sqlite.js` — `messages` + `outbox` tables |
| Repositories | `messageRepository.js`, `outbox.js` |
| Outbox drain | `services/messaging/outboxDrain.js` |
| Socket | `socketManager.js` + `SocketProvider.jsx` |
| RTK | `store/api/messagesApi.js` |
| Hook | `hooks/useChatMessages.js` — optimistic send, reconcile, receipts |
| UI | `ChatScreen.jsx`, `MessageBubble`, `ComposerBar`, `DeliveryTicks` |

Flow: type → optimistic bubble (`sending`) → outbox → socket (ya REST) → ack/`sent` → peer `delivered`/`seen` ticks.

---

## 4. User journey

1. Chat open → local SQLite + remote history hydrate  
2. Send → bubble turant + ticks clock → check → double-check  
3. Peer ko `message:new`; wo delivered/seen bhejta hai  
4. Offline send outbox me; reconnect pe drain  

---

## 5. Next module

**Module 6 — Messaging extras** — reply, reactions, star, forward ≤5, delete me/everyone. ✅ (see `MODULE_6_MESSAGING_EXTRAS_REPORT.md`)

---

*NovaChat Module 5 — Messaging core complete.*
