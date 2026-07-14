# Module 3 — Contacts Report (Roman Urdu)

> Backend + frontend overview for **NovaChat Module 3**.

---

## 1. Maqsad

User apne NovaChat contacts manage kare: manual add by phone, address-book **hash sync** (privacy-ready), match list, aur Chats FAB se **New chat / Contact picker** entry. Module 4 (direct chats) se pehle yeh discovery layer hai.

---

## 2. Backend APIs (`/v1/contacts`)

| Method | Path | Auth? | Kaam |
|--------|------|-------|------|
| `GET` | `/contacts` | Haan | Owner ke matched contacts (+ optional `?favoritesOnly=true`) |
| `POST` | `/contacts` | Haan | Manual / demo add — `phone` **ya** `contactUserId` |
| `POST` | `/contacts/sync` | Haan | `{ hashedNumbers[] }` → registered users se match + upsert |

Envelope: `{ success, data, error }`.

### Contact model
- `ownerId`, `contactUserId`, `rawPhoneHash`, `localName`, `isFavorite`
- Unique: `(ownerId, rawPhoneHash)`

### User.phoneHash
- E.164 ka `sha256` hex — address-book hash sync ke liye index
- `pre('validate')` pe auto-set jab `phoneNumber` set/change ho

### Important errors
- `CANNOT_ADD_SELF` — khud ko contact nahi bana sakte
- `CONTACT_NOT_ON_NOVACHAT` — number pe koi user nahi
- `VALIDATION_ERROR` — Joi boundary

Smoke: `npm run smoke:contacts`

---

## 3. Frontend (JSX + NativeWind)

| Screen / piece | File | Kaam |
|----------------|------|------|
| Chats FAB | `ChatsTabScreen.jsx` | `+` → `ContactPicker` |
| Contact picker | `ContactPickerScreen.jsx` | List / empty / skeleton / error+retry; add modal; device sync |
| RTK API | `store/api/contactsApi.js` | `listContacts`, `createContact`, `syncContacts` |

Hash: client pe `expo-crypto` SHA-256 (`utils/hashPhone.js`) — raw numbers sync body me nahi jati.

Select contact abhi **thin**: toast — *Direct chats arrive in Module 4* (chat create next module).

---

## 4. User journey

1. Chats tab → FAB (+)  
2. Contact list dekhe / empty state se Add  
3. Phone + optional local name → `POST /contacts`  
4. Ya sync icon → device contacts permission → hash → `POST /contacts/sync`  
5. Row tap → Module 4 tak toast (chat create baad me)

---

## 5. Next module

**Module 4 — Chats (direct)** — create/get list, pin/archive/mute, Chat + ChatMember, Chats tab wiring. ✅ (see `MODULE_4_CHATS_REPORT.md` under chats)

---

*NovaChat Module 3 — Contacts complete.*
