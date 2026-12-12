# Ademato Editorial

Standalone CMS for evaluating the Journal workflow. It runs on Next.js, Payload and PostgreSQL. Publishing changes the article state inside this CMS. There is no connection to the public storefront, inventory or production infrastructure.

## Local setup

Use Node.js 24.24.0, npm and a dedicated PostgreSQL database. PostgreSQL 17 is the tested version. Give the CMS role permission to create tables in its own database. Do not use a database superuser.

1. Run `npm ci`.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL` to the PostgreSQL connection string and `PAYLOAD_SECRET` to a private random value. Generate a secret with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Keep the same secret across restarts. Keep `CMS_ORIGIN` at `http://localhost:3001` for local use.
3. Run `npm run migrate` to apply the checked-in schema. Automatic schema changes are disabled.
4. Run `npm run create-admin` in a private terminal. Enter an email and store the generated password in a password manager. Run this command only on an empty user table. Browser registration is disabled.
5. Run `npm run dev` and open [the dashboard](http://localhost:3001/admin). For a compiled local build, use `npm run build` and `npm start`.

## Staff workflow

| Role | Access |
| --- | --- |
| Administrator | Manage staff accounts, reset passwords, and manage all articles. |
| Editor | Review and edit articles, publish, withdraw, delete and view revisions. |
| Contributor | Create and edit their own unpublished drafts. |

Use **New article** to write an article. Save an incomplete draft at any time. Before publishing, supply a title, unique lowercase slug, excerpt and article body. Saving another draft preserves the published version. The editor keeps up to 50 revisions per article.

Automatic password reset email is disabled during evaluation. Keep an administrator account accessible. Keep the service on loopback until a secure deployment and recovery process have been reviewed.

## Verification

Run `npm run typecheck` and `npm run build`. After changing the schema or registered components, run `npm run generate`. For a schema change, also run `npm run payload -- migrate:create descriptive_name`, review the SQL and test it against a disposable database.

For the HTTP tests, start a separate local instance using a migrated test database and its own administrator. Set these environment variables in the test terminal before running `npm test`.

- `CMS_TEST_ORIGIN` must be a loopback HTTP address with an explicit port.
- `CMS_TEST_ADMIN_EMAIL` and `CMS_TEST_ADMIN_PASSWORD` must belong to that test instance.

The tests create temporary staff accounts and an article. They check anonymous access, role isolation, publishing, revision history and withdrawal, then remove the temporary records. Never use an operational database for tests.
