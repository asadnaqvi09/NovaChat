# Module 4 — Chats (direct) Report (Roman Urdu)

> Backend + frontend overview for **NovaChat Module 4**.

---

## 1. Maqsad

Direct (1:1) chat threads banana / list karna, per-user **pin / archive / mute**, aur Chats tab + Contact picker se real entry. Messaging bubbles Module 5 me aayengi — yahan chat shell + membership ready hai.

---

## 2. Backend APIs (`/v1/chats`)

| Method | Path | Kaam |
|--------|------|------|
| `GET` | `/chats?filter=active\|archived` | User ki chat list (membership-aware) |
| `POST` | `/chats` | `{ type: 'direct', userId }` — create ya existing return (idempotent) |
| `GET` | `/chats/:id` | Single chat + peer + membership |
| `PATCH` | `/chats/:id/pin` · `/unpin` | Pin (max **3**) / unpin |
| `PATCH` | `/chats/:id/archive` · `/unarchive` | Archive / restore |
| `PATCH` | `/chats/:id/mute` · `/unmute` | Mute (`durationHours` / `mutedUntil`) / unmute |

Auth zaroori. Envelope: `{ success, data, error }`.

### Models
- **Chat** — `type`, `directKey` (unique sorted userIds), `lastMessageAt`, preview fields, optional `group` stub
- **ChatMember** — `chatId`, `userId`, `role`, `unreadCount`, `pinnedAt`, `archivedAt`, `mutedUntil`, `leftAt`

### Errors
- `CANNOT_CHAT_SELF`, `CHAT_NOT_FOUND`, `PIN_LIMIT_REACHED`, `USER_NOT_FOUND`

Smoke: `npm run smoke:chats`

---

## 3. Frontend (JSX + NativeWind)

| Piece | File | Kaam |
|-------|------|------|
| RTK | `store/api/chatsApi.js` | list / get / create / pin / archive / mute |
| Chats tab | `ChatsTabScreen.jsx` | Real list, skeleton/empty/error, FAB, long-press actions, Archived row |
| List row | `ChatListItem.jsx` | Avatar, preview, time, pin/mute icons, unread badge |
| Contact → chat | `ContactPickerScreen.jsx` | Select → `createDirectChat` → Chat screen |
| Chat shell | `ChatScreen.jsx` | Header + empty “Say hello” (messages Module 5) |
| Archived | `ArchivedChatsScreen.jsx` | Archived list + unarchive |

---

## 4. User journey

1. FAB / Contact picker → contact select  
2. Server direct chat create (ya existing)  
3. Chat screen open (empty composer shell)  
4. Chats tab me list: pin / mute / archive long-press se  
5. Archived row → Archived screen → unarchive  

---

## 5. Next module

**Module 5 — Messaging core** — Message model, REST fallback, Socket send/ack/new, delivery/seen, optimistic bubbles + SQLite/outbox start. ✅ (see `MODULE_5_MESSAGING_REPORT.md`)

---

*NovaChat Module 4 — Chats (direct) complete.*
