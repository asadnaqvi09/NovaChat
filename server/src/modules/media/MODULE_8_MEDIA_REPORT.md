# Module 8 — Media & voice Report (Roman Urdu)

> Photo + voice notes: Cloudinary signed upload → MediaAttachment → chat message.

---

## 1. Maqsad

Chat me image aur voice note bhejna. Compress → signed Cloudinary upload (progress) → confirm → message send. Voice ≤ 3 min, waveform metadata, recording overlay. BullMQ media cleanup baad me.

---

## 2. Backend

### Model
- **MediaAttachment** — type `image|voice|video|doc`, publicId/secureUrl, dims, durationMs, waveform, status (`uploaded` → `attached`)

### REST (`/v1/media`)
| Method | Path | Kaam |
|--------|------|------|
| `POST` | `/upload-url` | `{ type, chatId? }` → Cloudinary signed params |
| `POST` | `/confirm` | Upload ke baad attachment create |
| `GET` | `/:id` | Uploader ya chat member access |

Missing Cloudinary → `503 CLOUDINARY_NOT_CONFIGURED`.

### Messaging
- `image` / `voice` send requires `metadata.mediaAttachmentId`
- Server claim → create message → attach; preview: 📷 / 🎤

Smoke: `npm run smoke:media`

---

## 3. Frontend

| Piece | Kaam |
|-------|------|
| `mediaApi` | upload-url + confirm |
| `imageCompressor` / `mediaUploader` (XHR progress) / `voiceRecorder` (expo-av) | Pipeline |
| Composer `+` | Pick → compress → upload → send |
| Mic | Recording overlay → cancel/send |
| `MessageBubble` | Image thumb + progress; voice play + waveform |
| `MediaViewerScreen` | Full-bleed photo |

---

## 4. Next

**Module 9 — Groups + admin** (create, members, promote/demote, admins-only, system msgs).

---

*NovaChat Module 8 — Media & voice complete.*
