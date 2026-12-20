# Local-first browser app with no server

Superseded by [0005](0005-postgres-storage.md).

v1 is a single-user browser app that stores everything in IndexedDB, with JSON export/import for backup and moving between devices. There are no accounts and no server. An Owner-Builder works on one kitchen alone, so a backend would add hosting, auth and cost for no v1 benefit.

## Consequences

- No cloud backup unless the Owner-Builder exports; one device at a time.
- Sharing with Subcontractors or a partner is out of scope until a server is added; printing covers the job-site need in the meantime.
