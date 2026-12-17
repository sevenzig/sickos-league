## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-09

## Requirement

Profile and team logo uploads must be rejected unless file content matches an allowed image format independent of the client `Content-Type`.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| Multipart `file` | bytes | ≤1MB; detected type ∈ { JPEG, PNG, WebP, GIF } | Wrong magic → **400**; no write |
| Allowed formats | set | Same four as today | SVG, HEIC rejected |
| Routes | | `POST /api/photos`, `POST /api/photos/team/:teamId` | — |

**Detection:** Use file signature sniffing (e.g. `file-type` package or minimal manual magics). Extension on disk = detected type, not `file.mimetype`.

## Outputs

| Output | Normal | Error |
|---|---|---|
| Disk file | `profile.{ext}` / `logo.{ext}` with ext from detection | No partial writes |
| JSON | `{ url: ... }` unchanged shape | 400 `Unsupported or invalid image` |
| `Content-Type` on static serve | Express static default by extension | — |

## Invariants

- Authz: `requireUser`; team route `canEditTeam` unchanged.
- 1MB limit unchanged.
- `PHOTOS_DIR` layout unchanged.

## Boundaries

- No virus scanning, no image re-encoding pipeline.
- No change to public static URL scheme (SEC-14).

## Acceptance Criteria

- **AC1:** Given PNG bytes with `Content-Type: image/jpeg`, when upload, then stored as `.png` or 400 if bytes invalid. *Check:* test fixture.*
- **AC2:** Given HTML/script bytes labeled image/jpeg, when upload, then **400** and no file under user dir. *Check:* test.*
- **AC3:** Given valid JPEG ≤1MB, when upload, then 200 and readable image. *Check:* test.*
- **AC4:** Team logo path same rules. *Check:* test.*
- **AC5:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **Polyglot images** — rare; acceptable residual risk for fantasy avatars.
- **Dependency** — if adding `file-type`, include in SEC-04 audit pass.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| Photo upload | Authed user | Authz + size + **content** type | User-supplied bytes served publicly |

Attackers must not host arbitrary HTML/JS under `/photos/`.

## Efficiency Note

Sniff first KB of buffer in memory; already loaded by multer memory storage.

## Approval
status: approved