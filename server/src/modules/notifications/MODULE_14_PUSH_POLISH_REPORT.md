# Module 14 — Push / polish Report (Roman Urdu)

> FCM / Expo push, Redis-backed rate limits, requestId observability, Artillery + Detox scaffolding.
> Gap 3: token register on login, clear on logout/revoke, deep links, env wiring.

---

## 1. Maqsad

Offline peers ko message / call ke liye push mile (deep-link `novachat://…`). Missing Firebase pe graceful skip (`FIREBASE_NOT_CONFIGURED`), Expo tokens Expo Push API se. Rate limits harden; Winston logs me `requestId` + `userId`. Detox / Artillery production load ke liye scaffold.

---

## 2. Backend

### FCM / push
| Piece | Kaam |
|-------|------|
| `config/firebase.js` | firebase-admin init jab `FIREBASE_*` set |
| `notifications.service` | token register, prefs, enqueue (BullMQ) / inline fallback, Expo + FCM send |
| `pushDispatch.worker` | `dispatch-push` jobs |
| Hooks | message send → offline + unmuted members; `createCall` → offline callees |
| `revokeSession` | clears `pushToken` on device |

### REST
| Method | Path | Kaam |
|--------|------|------|
| `POST` | `/v1/notifications/token` | Device `pushToken` save |
| `DELETE` | `/v1/notifications/token` | Clear token |
| `GET/PATCH` | `/v1/notifications/preferences` | message / call / preview toggles |
| `GET/PATCH` | `/v1/settings/notifications` | Same prefs (settings mirror) |
| `GET` | `/v1/notifications/health` | firebase + expo status |

### Prefs (User)
`messagePushEnabled`, `callPushEnabled`, `showMessagePreview` (defaults true). Mute chat (`mutedUntil`) + online presence (~10s grace) → push skip.

### Env (server `.env`)
Map from Firebase service account JSON:

| Env | JSON field |
|-----|------------|
| `FIREBASE_PROJECT_ID` | `project_id` |
| `FIREBASE_CLIENT_EMAIL` | `client_email` |
| `FIREBASE_PRIVATE_KEY` | `private_key` (keep `\n` escaped in `.env`) |

Firebase Admin is only required for **native FCM device tokens**. Expo push tokens still send via Expo Push API without Admin.

Smoke: `npm run smoke:push`

---

## 3. Frontend

| Piece | Kaam |
|-------|------|
| `pushRegistration` | Permissions, Expo/device token, POST/DELETE token |
| `notificationHandler` | Tap → `navigationRef` (chat / IncomingCall / status) when ready |
| `usePushBootstrap` | Auth ke baad register; re-register on AppState `active` |
| `NotificationsSettingsScreen` | Toggles + re-register when enabling |
| Logout / revoke | Token clear best-effort |

### Env (client)
```
EXPO_PUBLIC_EAS_PROJECT_ID=<uuid from eas init / expo.dev>
EXPO_PUBLIC_API_URL=http://<LAN-IP>:5000/v1
EXPO_PUBLIC_SOCKET_URL=http://<LAN-IP>:5000
```

`app.config.js` injects `extra.eas.projectId` from `EXPO_PUBLIC_EAS_PROJECT_ID`.

### Expo Go vs EAS (demo)

| Path | Works? |
|------|--------|
| **Expo Go + Expo push token** | Best light demo for 2 Androids — messages/calls when peer force-stopped / offline |
| **EAS / dev client + Expo push token** | Preferred with WebRTC builds (Gap 1/2); same Expo push path |
| Native FCM device token + Firebase Admin | Works if Admin configured; used when Expo token fetch falls back to device token |

Demo tip: kill/force-stop receiver app (or wait ~10s after background) so presence marks offline, then send message / place call.

---

## 4. Ops notes

- Firebase missing → FCM tokens skip, Expo path still attempted
- BullMQ down → push inline dispatch
- Token kinds: `ExponentPushToken[…]` and `ExpoPushToken[…]`

---

## 5. Next

Gaps 1–4 media/push/e2e harden landed. Remaining showcase gaps: Storage Settings, Media Save, stub cleanup, QA.

---

*NovaChat Module 14 — Push Gap 3 complete.*
