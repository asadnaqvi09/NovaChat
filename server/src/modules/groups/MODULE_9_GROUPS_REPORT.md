# Module 9 — Groups + admin Report (Roman Urdu)

> Group chat create, members, roles, admins-only messaging, invite links, system messages.

---

## 1. Maqsad

WhatsApp-style group rooms: create → members add/kick/leave → promote/demote → group info toggles → invite link join. System messages timeline pe, aur `adminsOnlyMessaging` non-admin send block kare (REST + socket).

---

## 2. Backend

### Models (reuse + thin invite)
- **Chat** `type: 'group'` + embedded `group { name, description, icon*, adminsOnly*, createdBy }`
- **ChatMember** `role: admin|member`, soft-leave `leftAt` (re-join pe upsert)
- **GroupInviteLink** — `chatId`, unique `code`, `createdBy`, `expiresAt?`, `revokedAt?`, `maxUses?`, `useCount`

### REST (`/v1/groups`, sab pe `authMiddleware`)
| Method | Path | Kaam |
|--------|------|------|
| `POST` | `/` | Create (creator admin; ≥1 other member; max 50) |
| `GET` | `/:chatId` | Group + members + `myRole` + settings |
| `PATCH` | `/:chatId` | Name / desc / toggles (admin) |
| `POST` | `/:chatId/members` | Add (admin) + system msg |
| `DELETE` | `/:chatId/members/:userId` | Kick (admin; last admin protect) |
| `POST` | `/:chatId/leave` | Self soft-leave |
| `POST` | `/:chatId/members/:userId/promote\|demote` | Role change |
| `POST` | `/:chatId/icon` + `/icon/confirm` | Cloudinary signed icon |
| `POST` | `/:chatId/invite-link` | Create/rotate code |
| `POST` | `/join/:code` | Join via invite |

### System messages
`type: 'system'` + `metadata { systemKind, actorId, targetId? }` — create / add / remove / leave / promote / demote / rename / admins-only. Fan-out via `emitMessageNew`.

### Messaging enforcement
`messages.service.sendMessage` (+ socket): group + `adminsOnlyMessaging` → non-admin → `403 ADMINS_ONLY_MESSAGING`. System msgs server-only.

### Sockets
Emit: `group:member_added` / `group:member_removed` / `group:updated`; membership change pe chat room join/leave.

Smoke: `npm run smoke:groups`

---

## 3. Frontend

| Piece | Kaam |
|-------|------|
| `groupsApi` | RTK Query mutations/queries + Chats/Groups tags |
| `GroupCreateScreen` | Multi-select contacts → create → Chat |
| `GroupInfoScreen` | Members + Admin badge, mute, invite copy, toggles, leave |
| ContactPicker | **New group** row → GroupCreate |
| ChatScreen | Group header → GroupInfo; admins-only composer lock |
| MessageBubble | System msgs centered muted caption (no ticks) |
| socketManager | Group events → cache invalidate; removed → toast / leave chat |

---

## 4. Next

**Module 10 — Status** (24h stories, view tracking, expiry job).

---

*NovaChat Module 9 — Groups + admin complete.*
