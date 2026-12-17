title: Validate uploaded images by content not client MIME
status: shipped
task: tasks/20251216-sec-photo-upload-validation
kind: audit-finding
source: audit 20251216-security
severity: medium
risk-paths: server/src/photos.ts
created: 2026-12-16

## Why

Profile and team logo uploads map `file.mimetype` to an extension and write bytes to disk served as static files. A client can label non-image content as `image/jpeg` and host it under `/photos/`.

## What done looks like

- Server checks file magic bytes (or uses a small image library) before accept; extension follows detected format.
- Rejected uploads return 400 without writing disk.
- Existing 1MB limit unchanged.

## Open questions

- Allow GIF/WebP only if product still needs them; otherwise narrow allowed formats.

## Notes

Evidence: `EXT_BY_MIME[file.mimetype]` only in `photosRouter.post`.