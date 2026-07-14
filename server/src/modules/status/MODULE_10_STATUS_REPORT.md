# Module 10 — Status Report (Roman Urdu)

> 24h status stories: text/image post, feed (My / Recent / Viewed), view tracking, expiry job.

---

## 1. Maqsad

WhatsApp-style status: contacts ke updates dikhao, apna text/photo status share karo (24h TTL), stories viewer se mark-viewed, owner ko viewed-by list. Privacy lists fields architecture-ready (`allowUserIds` / `excludeUserIds`).

---

## 2. Backend

### Models
- **StatusUpdate** — `type text|image`, text, backgroundColor, media*, privacy `contacts|everyone|nobody`, `expiresAt`, soft `deletedAt`, viewCount
- **StatusView** — unique `(statusId, viewerId)` + `viewedAt`

### REST (`/v1/status`, auth)
| Method | Path | Kaam |
|--------|------|------|
| `GET` | `/feed` | `myStatus` + `recent` + `viewed` buckets |
| `POST` | `/` | Create text/image (image needs mediaAttachmentId) |
| `GET` | `/user/:userId` | User ke active statuses (privacy-aware) |
| `POST` | `/:id/view` | Mark viewed (idempotent) |
| `GET` | `/:id/views` | Owner-only viewers list |
| `DELETE` | `/:id` | Soft-delete own status |

Image upload → existing `/v1/media/upload-url` + `/confirm` (no chatId), phir status create.

### Expiry
- Create pe BullMQ delayed job (`statusExpiry`) when Redis available
- Repeatable sweep every 5 min; Redis na ho to inline interval + request-time `expireDueStatuses()`

Smoke: `npm run smoke:status`

---

## 3. Frontend

| Piece | Kaam |
|-------|------|
| `statusApi` | Feed / create / view / delete / views |
| `StatusTabScreen` | Figma home-status: My Status + Recent / Viewed rings |
| `StatusCreateScreen` | Text + color chips + photo upload |
| `StatusViewerScreen` | Progress bars, tap nav, auto-advance, views toast |

---

## 4. Next

**Module 11 — Pin / archive / sync** (already partially in chats; syncEvents + multi-device) **ya** Calls — build order ke mutabiq Sync pehle, Calls baad mein.

---

*NovaChat Module 10 — Status complete.*
