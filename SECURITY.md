# Security policy

This repository contains the editorial CMS and its isolated storefront integration. The active review build is for local evaluation. Production authorization requires an Engineering review and hosted acceptance.

## Report a concern privately

Contact the repository owner or the Ademato Engineering review owner through an established private channel. If **Report a vulnerability** is available on the repository, use that private form. Keep sensitive details out of public issues, pull request comments and screenshots.

Include the affected revision, environment, staff role, expected behavior, observed impact and time with time zone. Send only redacted evidence from an authorized test environment. Exclude passwords, session cookies, bearer tokens, database URLs, customer records and unpublished material.

For suspected exposure of credentials or private content, contact the release owner immediately. Restrict access to affected services, preserve relevant evidence privately and pause rollout until the scope is understood.

## Controls to preserve

| Boundary | Required behavior |
| --- | --- |
| Staff access | Administrators manage accounts. Editors control publication. Contributors work on their own eligible drafts. Server checks enforce ownership and publication permissions independently of the interface. |
| Preview and delivery | Staff previews require authorization. The storefront receives published content through a server credential. Exclusion from indexing is separate from authentication. |
| Uploads | Validate file content, dimensions and size. Keep originals and derivatives private. Check usage and retained revisions before replacement or deletion. |
| Revalidation | Use a dedicated callback secret distinct from the read credential. Limit cache changes to recognized editorial dependencies. Keep Cloudflare credentials on the CMS server. |
| Operations | Use independent database, storage, accounts and credentials per environment. Preserve audit history and test restoration of matching database and upload backups. |

## Handling credentials

- Start from [.env.example](.env.example). Generate private values per installation. Keep the Payload secret stable during normal restarts. Store hosted credentials in the approved secret store and restrict administrative access.
- Never commit local environment files, generated reader settings, account setup output, uploads, database copies or unredacted logs. Use private terminals for bootstrap and password recovery.
- For an exposed credential, coordinate replacement and revocation with the service owner. Update each consumer, verify the intended service still works and confirm the previous value is retired. Review activity and access logs for the affected interval. Document the decision without recording the secret.

## Verification and release

Follow the [test plan](docs/testing.md) and [staging handover](docs/staging-handover.md). Run tests that change accounts or content only with disposable fixtures. Confirm HTTPS, cookie and response headers, access restrictions, backup recovery, worker health and targeted invalidation on the approved deployment.

Review package advisories against the locked dependency tree and the affected runtime. Record remediation or a documented risk decision with an owner. Repeat the relevant regression tests before closure. Production approval remains a separate decision.

Reference guidance includes the [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html), [OWASP HTTP Headers Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) and [npm audit documentation](https://docs.npmjs.com/cli/v11/commands/npm-audit/).
