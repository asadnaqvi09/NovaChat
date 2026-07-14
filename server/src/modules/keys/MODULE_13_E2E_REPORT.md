# Module 13 — E2E Encryption Report (Roman Urdu)

> DeviceKeys (public only) + ciphertext message path + plaintext-dev feature flag — Signal-inspired, Expo Go friendly.
> Gap 4: direct-path harden, sender-key group scaffolding, threat-model honesty.

---

## 1. Maqsad

Server pe sirf **public** key material store ho. Client text encrypt karke `ciphertext` bheje. Threat model clear: server metadata dekh sakta hai; content nahi (jab E2E on + PLAINTEXT_DEV off). Ye full Signal Protocol nahi — showcase-honest NaCl / X3DH-style path.

---

## 2. Backend

### Model
- **DeviceKey** — `identityKey`, optional `signingKey` (verify SPK), `signedPreKey`, `oneTimePreKeys[]`, `registrationId`
- Private keys **kabhi** server pe nahi

### Feature flags
| Env | Default |
|-----|---------|
| `E2E_ENABLED=true` | Text send par `ciphertext` required |
| `PLAINTEXT_DEV=false` (with E2E) | `plaintextPreview` empty / `🔒 Encrypted message` list |
| `E2E_ENABLED` off | Plaintext path — normal demos |

Smoke: `npm run smoke:e2e`

---

## 3. Frontend

| Piece | Kaam |
|-------|------|
| `tweetnacl` | Curve25519 / secretbox — Expo Go OK |
| `keyManager` | Identity + signingKey + SPK verify; handshake re-send until session confirmed |
| `sessionCipher` | Direct encrypt/decrypt; group via sender-keys |
| `senderKeys` | Per-chat sender seed; wrap to members over pairwise sessions (`nc1.sk1.`) |
| Privacy settings | Threat-model copy when E2E on |

### Client flags
```
EXPO_PUBLIC_E2E_ENABLED=false
EXPO_PUBLIC_PLAINTEXT_DEV=true
```
Server `E2E_ENABLED` / `PLAINTEXT_DEV` ke sath sync rakho.

### Cipher prefixes
| Prefix | Meaning |
|--------|---------|
| `nc1.` | Direct pairwise envelope |
| `nc1.sk1.` | Group sender-key message (+ optional `dist` wraps) |
| `nc1.group_pending.` | Legacy placeholder — UI shows honest “keys not available” |

---

## 4. Integrity / honesty

- Decrypt fail → safe placeholder (no secret logging)
- SPK signature verified when `signingKey` present
- Handshake attached until peer session confirmed (first messages more reliable)
- Group: sender-key scaffolding — **not** full Signal sender-key rotation / membership rekey
- Do not claim “military-grade Signal complete”

---

## 5. Showcase test

1. Both apps: `EXPO_PUBLIC_E2E_ENABLED=true`, server `E2E_ENABLED=true` (`PLAINTEXT_DEV=false` for strict demo)
2. Login both → keys upload (bootstrap)
3. Direct chat → messages store as ciphertext; peer decrypts live text
4. Force bad ciphertext / wrong device → “Unable to decrypt message”
5. Group chat → `nc1.sk1.` + pairwise seed wrap; members with keys decrypt
6. Privacy → Encryption (showcase mode) copy

---

*NovaChat Module 13 — E2E Gap 4 harden complete.*
