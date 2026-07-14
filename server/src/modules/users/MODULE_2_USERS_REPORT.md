# Module 2 — Users / Profile Report (Roman Urdu)

> Backend + frontend overview for **NovaChat Module 2**.

---

## 1. Maqsad

User apni identity complete kare: profile (name/bio/color/photo), privacy flags, aur doosron ka public profile dekh sake. Module 1 session ke baad yeh pehla identity/polish layer hai.

---

## 2. Backend APIs (`/v1/users`)

| Method | Path | Kaam |
|--------|------|------|
| `GET` | `/me` | Apna full profile (`toMeJSON`) |
| `PATCH` | `/me` | displayName, aboutText, avatarColor, username, privacy flags |
| `POST` | `/me/avatar` | Cloudinary signed upload params |
| `POST` | `/me/avatar/confirm` | `publicId` + `secureUrl` save |
| `GET` | `/:id` | Public profile (privacy apply); self pe full fields |

Auth zaroori (Bearer). Envelope: `{ success, data, error }`.

### Privacy flags
- `lastSeenVisible`
- `profilePhotoVisible`
- `aboutVisible`
- `readReceiptsEnabled`

Public view me hidden fields null / strip ho jati hain.

### Cloudinary
Env: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.  
Missing → `503 CLOUDINARY_NOT_CONFIGURED` (clear fail, fake secrets nahi).

Smoke: `npm run smoke:users`

---

## 3. Frontend (JSX + NativeWind)

| Screen | File | Kaam |
|--------|------|------|
| Profile setup polish | `ProfileSetupScreen.jsx` | Color + optional photo pick → upload/confirm |
| Settings card | `SettingsScreen.jsx` | Avatar/name/bio → Edit Profile |
| Edit profile | `EditProfileScreen.jsx` | PATCH + avatar camera pipeline |
| Privacy | `PrivacySettingsScreen.jsx` | Toggles → PATCH flags |

RTK: `store/api/usersApi.js`  
Upload helper: `services/media/avatarUpload.js` (picker + compress + Cloudinary FormData)

---

## 4. User journey

1. Onboarding profile → name/bio/color (+ optional photo)  
2. Settings profile card → Edit Profile  
3. Camera badge → library pick → signed URL → Cloudinary → confirm  
4. Privacy toggles instantly sync  
5. `GET /users/:id` baqi modules contacts/chat ke liye ready  

---

## 5. Next module

**Module 3 — Contacts** (manual add + hash-sync, list matches, new chat entry).

---

*NovaChat Module 2 — Users / Profile complete.*
