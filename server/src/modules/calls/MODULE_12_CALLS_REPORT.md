# Module 12 — Calls Report (Roman Urdu)

> WebRTC signaling: 1:1 voice/video, group mesh ≤8, `/calls` namespace, call history + ICE servers.
> Gap 1 media: `react-native-webrtc` via EAS / Expo dev client (Expo Go = signaling-only fallback).

---

## 1. Maqsad

WhatsApp-style calling: chat se voice/video start, callee devices pe ring (`call:incoming`), pehli accept jeet-ti hai, SDP/ICE `/calls` namespace pe relay, call history tab. Group V1 = **full mesh ≤ 8**. Actual media (`react-native-webrtc`) EAS/custom dev build pe — Expo Go me signaling + UI live, media note dikhta hai.

---

## 2. Backend

### Models
- **Call** — `chatId`, `initiatorId`, `type voice|video`, `scope direct|group`, `status ringing|connected|ended|missed|declined`, timestamps + `endReason`
- **CallParticipant** — unique `(callId, userId)`, role, status, `deviceId`, join/leave

### REST (`/v1/calls`, auth)
| Method | Path | Kaam |
|--------|------|------|
| `POST` | `/` | Start call → `call:incoming` to peers |
| `GET` | `/history` | Per-user history (+ direction) |
| `GET` | `/:id` | Call detail + participants |
| `PATCH` | `/:id` | `{ action: accept\|decline\|end }` |
| `GET` | `/ice-servers` | STUN (+ optional TURN HMAC if `TURN_*` env) |

### Socket namespace `/calls`
| Event | Dir | Kaam |
|-------|-----|------|
| `call:incoming` | S→C | Ring |
| `call:join` | C→S | Join `call:{id}` room |
| `call:accept` / `decline` / `end` | C↔S | Lifecycle |
| `call:offer` / `answer` / `candidate` | C↔S | SDP/ICE relay (mesh: `targetUserId`) |

Ring timeout ~45s → `missed`. Seq: first accept on direct cancels other ringing devices.

Smoke: `npm run smoke:calls`

### ICE / TURN env (server `.env`)
| Var | Demo | Notes |
|-----|------|-------|
| `STUN_URLS` | omit | Comma URLs; empty → `stun:stun.l.google.com:19302` |
| `TURN_URLS` | omit OK | e.g. `turn:your-coturn:3478` (comma-separated) |
| `TURN_SECRET` | omit OK | coturn static-auth-secret for time-limited HMAC creds |
| `TURN_TTL_SECONDS` | `86400` | Credential lifetime |

Same-LAN / light demo: Google STUN only. Cellular / strict NAT: run coturn and set `TURN_URLS` + `TURN_SECRET`.

---

## 3. Frontend

| Piece | Kaam |
|-------|------|
| `callsApi` | REST create / history / patch / ICE |
| `callsSocket` | Dedicated `/calls` connection |
| `useCallBindings` + `navigationRef` | Incoming → IncomingCall modal; accept/end state |
| `webrtcSession` + `useWebrtcCall` | 1:1 PC, getUserMedia, offer/answer/ICE, mute/camera/speaker |
| `webrtcPeerLink` + `webrtcMeshSession` + `useWebrtcGroupCall` | Group mesh ≤8: one PC per remote, shared local stream; offer if `localUserId < remoteUserId` |
| Screens | Incoming / Outgoing / Active (1:1 media) / GroupCall (grid + remote streams) + Calls tab |
| Chat header | Phone + Video → create call → OutgoingCall |
| `webrtcAvailability` | Optional `react-native-webrtc` probe |
| `stopAllCallMedia` | Tears down 1:1 + mesh on end |

### EAS / dev client (required for media)
```bash
cd client
# Point devices at your machine LAN IP, not localhost:
# EXPO_PUBLIC_API_URL=http://192.168.x.x:5000/v1
# EXPO_PUBLIC_SOCKET_URL=http://192.168.x.x:5000

npx eas-cli login
npx eas-cli build --profile development --platform android
# Install the APK on both Android devices, then:
npm run start:dev
```

Local native build (USB / emulator):
```bash
cd client
npx expo prebuild --platform android
npx expo run:android
```

Expo Go: call UI + signaling work; ActiveCall shows honest “needs EAS / custom dev build” banner — mute/video UI still present but tracks are absent.

---

## 4. Group mesh (Gap 2)

- Sync peer links for participants with `status === 'accepted'` only (ringing waiters excluded).
- New joiner: `call:accept` updates `activeCall` → `syncPeers` adds links; early SDP buffered in `peerSignals`.
- Deterministic offerer avoids glare (lexicographic user id).
- Cap: 7 remote PCs (8 total). No SFU.

## 5. Next

**Gap 3 — Push notifications E2E.**

---

*NovaChat Module 12 — Calls + Gap 1/2 media.*
