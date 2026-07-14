# Module 1 — Auth Report (Roman Urdu)

> Yeh document **NovaChat Module 1 (Auth)** ka full overview hai — backend + frontend dono.  
> Location: `server/src/modules/auth/`

---

## 1. Module ka maqsad

Module 1 ka kaam user ko **phone OTP** se login karwana, **JWT session** banana, device sessions manage karna, aur pehli baar aaye user ko **profile setup** tak le jana. Bina is module ke baqi features (chats, presence, calls) identity ke baghair kaam nahi kar sakte.

---

## 2. Backend (Server) — kya implement hua

### 2.1 Models
| Model | Kaam |
|-------|------|
| `User` | Phone (E.164), displayName, avatarColor, aboutText, onboardingCompletedAt |
| `Device` | Har login device (platform, appVersion, deviceName, lastActiveAt, revokedAt) |
| `RefreshToken` | Hashed refresh token, expiry, revoke / rotation chain |

### 2.2 Auth API endpoints (`/v1/auth`)

| Method | Path | Auth? | Flow |
|--------|------|-------|------|
| `POST` | `/otp/request` | Nahi | Phone normalize → Redis me hashed OTP → Twilio ya dev channel |
| `POST` | `/otp/verify` | Nahi | OTP verify → user create/find → Device + token pair |
| `POST` | `/token/refresh` | Nahi (body me refresh) | Single-use rotate; reuse pe device revoke |
| `GET` | `/sessions` | Haan | Active devices list |
| `DELETE` | `/sessions/:deviceId` | Haan | Session revoke |
| `POST` | `/onboarding/profile` | Haan | displayName / bio / avatarColor + onboarding complete |

### 2.3 Services / files
- `otp.service.js` — OTP generate, hash (sha256 + salt), rate limit (phone + IP), Redis (prod) / memory fallback (dev)
- `jwt.service.js` — access + refresh issue, rotate, revoke
- `auth.service.js` — business orchestration (`requestOtp`, `verifyOtpAndCreateSession`, …)
- `auth.validation.js` — Joi schemas
- `auth.controller.js` + `auth.routes.js` — HTTP layer
- Middleware: `auth.middleware.js` (Bearer JWT)
- Socket: `socketAuth.js` — handshake pe `auth.token` verify

### 2.4 Security / config rules
- OTP plaintext Winston logs me nahi jati; logs me masked phone
- Access ~15m, refresh ~30d, refresh DB me hash se store
- Production me weak JWT secrets pe boot fail
- Twilio na ho to development me response me `devOtp` (testing ke liye)
- Envelope hamesha: `{ success, data, error }`

### 2.5 Smoke test
```bash
cd server && npm run smoke:auth
```
OTP → verify → profile → sessions → refresh → revoke — yeh path cover hota hai.

---

## 3. Frontend (Client) — kya implement hua

### 3.1 Flow (navigation)
```
Splash → PhoneEntry → OtpVerify → (tokens save)
       → needsProfileSetup? ProfileSetup : MainTabs
```
`RootNavigator` SecureStore se session restore karta hai, phir:
- `unauthenticated` → AuthStack
- `authenticated` + profile incomplete → ProfileSetup only
- `authenticated` + complete → MainStack

### 3.2 Screens (JSX + NativeWind)
| Screen | File | UI highlights |
|--------|------|----------------|
| Splash | `screens/auth/SplashScreen.jsx` | Logo pop, pulse rings, tagline |
| Phone | `PhoneEntryScreen.jsx` | Country sheet, phone field, Continue CTA |
| OTP | `OtpVerifyScreen.jsx` | 6 boxes, resend countdown, Verify / Wrong number |
| Profile | `ProfileSetupScreen.jsx` | Color chips, name /25, bio, Get Started |
| Sessions | `settings/SessionsScreen.jsx` | List + revoke |
| Settings | `settings/SettingsScreen.jsx` | Profile card + Logout |

### 3.3 State / storage / API
- `authSlice` — status, user, tokens, deviceId, needsProfileSetup
- `authApi` (RTK Query) — request/verify OTP, refresh, sessions, onboarding profile
- `baseApi` — 401 pe auto refresh + SecureStore update
- `secureStorage` — expo-secure-store me tokens + user JSON

### 3.4 UI stack (Module 1)
- Files **`.jsx`**
- Styling **NativeWind (`className`)** — StyleSheet avoid kiya (sirf animated / dynamic size jahan zaroori ho)
- Shared UI: `Button`, `Input`, `Avatar`, `EmptyState`, `ErrorState`
- Toasts errors / dev OTP ke liye

### 3.5 Local env
Client: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SOCKET_URL`  
Server: Mongo, Redis, JWT secrets, optional Twilio, `OTP_SALT`

---

## 4. End-to-end journey (user nazar se)

1. App khulti hai → Splash → Phone number enter  
2. Continue → server OTP bhejta hai (ya dev me code toast/API se)  
3. 6-digit verify → SecureStore + Redux me session  
4. Naya user → ProfileSetup → `POST /auth/onboarding/profile`  
5. Purana user (profile pehle se) → seedha Chats tab  
6. Settings → Sessions list / revoke; Logout current device revoke + clear local  

---

## 5. Dependencies (kyun pehle Auth)

- Har protected REST + Socket call ab JWT expect karti hai  
- Users / Contacts / Chats modules ko identity chahiye  
- Is liye Module 2 (Users/Profile polish + avatar upload) next hai  

---

## 6. Known limits (Module 1 scope)

- Avatar **camera upload** abhi stub (Module 2 Cloudinary)  
- Redis offline → development me memory OTP; production me 503  
- Push token device payload me abhi `null` (Notifications module baad me)  

---

## 7. Quick file map

**Server**
```
server/src/modules/auth/
  auth.routes.js | auth.controller.js | auth.service.js
  auth.validation.js | otp.service.js | jwt.service.js
  MODULE_1_AUTH_REPORT.md   ← yeh file
```

**Client (Module 1 UI)**
```
client/src/screens/auth/*.jsx
client/src/store/api/authApi.js
client/src/store/slices/authSlice.js
client/src/services/storage/secureStorage.js
client/src/app/navigation/RootNavigator.jsx | AuthStack.jsx
```

---

*NovaChat Module 1 — Auth complete. Aghla step: Module 2 Users / Profile.*
