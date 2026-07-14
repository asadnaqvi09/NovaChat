# Module 7 — Presence & typing Report (Roman Urdu)

> Online / offline, last-seen, typing / recording indicators — Redis-backed, socket-driven.

---

## 1. Maqsad

WhatsApp-style live presence: peer online dikhe, disconnect pe last-seen save ho (privacy flag ke sath), chat me typing / recording indicators realtime chalain. Redis device/socket count se multi-device sahi rahe; Redis na ho to dev me memory fallback.

---

## 2. Backend

### Service
- `modules/presence/presence.service.js` — socket connect/disconnect, typing TTL (~5s), recording TTL, peer broadcast
- `presence.constants.js` — grace (~10s, env `PRESENCE_GRACE_MS`), Redis key helpers

### Behaviour
| Event | Direction | Kaam |
|-------|-----------|------|
| connect | internal | SET me socket add; pehli device → `User.isOnline=true` + `presence:update` |
| disconnect | internal | socket remove; 0 devices + grace → `lastSeenAt` + offline broadcast |
| `presence:get` | C→S | Target user presence (privacy-aware `lastSeenAt`) |
| `typing:start` / `typing:stop` | C↔S | Membership check → chat room fan-out (self exclude) |
| `voice:recording:start/stop` | C↔S | Same pattern for recording indicator |

Privacy: `lastSeenVisible=false` ho to payload me `lastSeenAt=null`.

Smoke: `npm run smoke:presence`

---

## 3. Frontend

| Piece | File |
|-------|------|
| Slice | `presenceSlice` — onlineUsers, typingByChatId, recordingByChatId |
| Bindings | `usePresenceBindings` in `SocketProvider` |
| Hooks | `usePresence`, `useChatTypingState`, `useTyping` (debounce + refresh) |
| UI | Chat header Online / last seen / typing dots; list row “typing…”; Avatar green dot |
| Composer | `onTypingChange` → start/stop typing emit |

Flow: socket connect → presence broadcast → Redux map; type → debounce emit → peer header “typing” + animated dots.

---

## 4. Next

**Module 8 — Media & voice** (Cloudinary media messages, voice recorder overlay, upload progress).

---

*NovaChat Module 7 — Presence & typing complete.*
