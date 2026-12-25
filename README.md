# Warframe Coda / Tenet Rotation Data

This repository contains auto-generated static files for Warframe Coda and
Tenet current rotations. It is a non-official fan project.

## Files

- `index.html`: static page.
- `api/vendor/coda.json`: Coda rotation.
- `api/vendor/tenet.json`: Tenet rotation.

## Data

Each rotation document contains:

- `expiry_id`: deterministic expiry identifier (`<scope>:<expires_at_ms>`).
- `expires_at`, `expires_at_ms`: expiration time.
- `expiry`: expiry metadata and generation-time status.
- `expiry_validation`: generation-time checks and status.
- `items`: user-facing item name, element and value.

Expiry tokens remain tied to their rotation timestamp. Because static files
cannot change their own status over time, data consumers must use
`expires_at_ms` to check live validity. The page performs this check in the
browser.

Example expiry identifiers:

- `coda:1798243200000`
- `tenet:1798502400000`
