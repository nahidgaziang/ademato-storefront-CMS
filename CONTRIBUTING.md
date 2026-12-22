# Contributing to Ademato Editorial

Use this repository for the CMS and its isolated storefront integration. The original storefront is an input to the local snapshot. Keep changes to templates, adapters and review routes under [integration](integration).

## Start a change

1. Confirm the current branch, remote and source revision. Work on a feature branch and keep the change focused on a single reviewable outcome.
2. Follow the [setup instructions](README.md#local-setup). Use a dedicated database and upload directory. Keep credentials, generated review snapshots, local tools and test artifacts outside version control.
3. Read the [architecture](docs/architecture.md) and [security policy](SECURITY.md). Identify affected content, access rules, reader routes and cache dependencies before changing the implementation.

## Match verification to the change

| Change | Required review |
| --- | --- |
| Editorial model or permissions | Check server access for all three roles, draft isolation, publication and retained versions. Update generated types and migrations where necessary. |
| Schema | Run `npm run generate` and `npm run payload -- migrate:create descriptive_name` as applicable. Inspect generated SQL, test migration and document recovery. Never use automatic schema changes on a shared database. |
| Staff interface or content workflow | Verify keyboard access, narrow layouts, saved preview and the affected steps in the [staff guide](docs/staff-guide.md). |
| Storefront, images or SEO | Rebuild a matching isolated snapshot. Check published and withdrawn states, responsive media, metadata, redirects, cache tags and sitemap changes. |
| Dependencies | Include the intended lockfile change. Review advisories, compatibility, build output and tests. Explain any new infrastructure or recurring cost. |
| Documentation | Check referenced paths, headings, commands, current UI labels and example configuration against the source. Remove private data from examples. |

Follow the [verification plan](docs/testing.md). Record failures and skipped coverage explicitly. Keep production services out of local testing.

## Prepare the review

- Inspect `git diff --cached` and `git diff --cached --check`. Stage only intended files. Check the push destination and obtain the repository owner's authorization before publishing a branch.
- Summarize the user-visible change, affected areas and test results. Include redacted before and after images for visual changes and migration or rollback instructions for persistent changes.
- Identify outstanding decisions, assigned owners and deployment impact. Link the [Engineering checklist](docs/engineering-review.md) for release candidates.
- Keep sensitive findings in the [private reporting process](SECURITY.md#report-a-concern-privately). Keep staging and production approvals separate from code review.
