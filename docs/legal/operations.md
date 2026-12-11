# Agreement operations

The database migration creates an empty, private agreement catalog. The supplied consent is a draft and lives in source control. No migration loads it or marks it approved. Both client interfaces look for current mandatory agreements before account activation. PostgreSQL applies an independent activation check. Existing active clients are prompted for a new revision in the web and mobile interfaces. The revision gate for already-active clients does not change existing direct API entitlements.

Only a restricted database operator can publish. An approved version is a new immutable row with its type, increasing revision, effective timestamp, full text, plain-language summary and signed-off legal and owner approval references. The index selects the highest effective revision per type. Keep signed-off references in restricted document storage and record their identifiers. Never include personal legal correspondence or employee credentials in SQL.

## Release a reviewed version

1. Collect the approved exact UTF-8 text, confirmed title and plain-language summary. Confirm which document types are mandatory and check the linked Privacy Policy.
2. Rehearse against a separate synthetic database. Schedule a future effective timestamp with time zone and ensure both client releases are available before it.
3. Insert the new row through a privileged database session or approved administrator change process. Use bound parameters for content and approval references. Leave the generated publication timestamp and document hash to the insert trigger.
4. Verify the stored SHA-256 against the approved file using a local checksum. Verify the effective revision and explicit initial unchecked state. Activate a synthetic invitation, verify downloaded bytes and reaccept after a second material version. Confirm optional flags stayed unchanged.
5. If an effective document needs correction, publish a reviewed superseding revision. Preserve the earlier version and receipts. Review the launch and rollback policy with counsel before turning on mandatory terms.

Direct database operations are the current publishing control. A dedicated administrative publisher UI, notifications for material changes and a policy for post-cancellation access to receipts remain pending. Receipts are accessible from Profile settings for active clients. The download contains accepted text, version, effective and acceptance timestamps, and the SHA-256 for the underlying document.
