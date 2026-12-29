# Attachments stored in Postgres, outside the Project document

An Attachment's bytes don't belong in the Project document (ADR-0005), which is sent whole on every save. They go in a second table of the same database, one row per Attachment, belonging to its Project's row. We chose this over a volume on the droplet because deleting a Project then deletes its Attachments with it, the nightly `pg_dumpall` already covers them, and the droplet needs no new setup.

## Consequences

- Backups grow by the size of every Attachment, times the 30 kept. To hold that down, the browser shrinks photos before uploading them, and the full-size original is not kept.
- A file is limited to 10 MB, since the server's container has 128 MB of memory and a file passes through it whole.
- Export asks whether to include a Project's Attachments. They go inside the same JSON file as text, so there is still one format to Import, at about a third more than their size.
- Duplicating a Project copies its Attachments, so nothing done to one reaches the other.
