# Module 6 — Messaging extras Report (Roman Urdu)

> Reply, reactions, star, forward (≤5), delete me/everyone.

---

## 1. Maqsad

Messaging core ke upar WhatsApp-style extras: quote reply, emoji reactions (1 per user), personal stars, forward (max 5 chats), delete-for-me / delete-for-everyone (~1h window).

---

## 2. Backend

### Models
- **MessageReaction** — unique `(messageId, userId)` + emoji
- **StarredMessage** — unique `(userId, messageId)`
- **Message.deletedForUserIds** — delete-for-me

### REST (`/v1/messages`)
| Method | Path | Kaam |
|--------|------|------|
| `POST\|DELETE` | `/:id/reactions` | Add/remove reaction |
| `POST\|DELETE` | `/:id/star` | Star / unstar |
| `GET` | `/starred` | Starred list |
| `POST` | `/:id/forward` | `{ toChatIds }` max 5 |
| `DELETE` | `/:id?scope=me\|everyone` | Soft delete |

Reply: `POST /chats/:id/messages` me `replyToMessageId` (Module 5 path + validation).

### Sockets
- `reaction:update` / `reaction:remove`
- `message:deleted` (everyone)

Smoke: `npm run smoke:messages-extras`

---

## 3. Frontend

- Long-press sheet: reactions, Reply, Star, Forward, Delete
- Composer reply quote strip
- Reaction pills on bubbles
- Forward picker (max 5)
- Starred screen from chat header star icon

---

## 4. Next

**Module 7 — Presence & typing** (Redis presence, last-seen, typing sockets/UI).

---

*NovaChat Module 6 — Messaging extras complete.*
