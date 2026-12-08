# Verified event posting: coordinated review

> **Historical development record.** These notes describe an earlier candidate or planning milestone. For the shipped scope and completed release evidence, see [final release verification](FINAL_RELEASE_VERIFICATION.md) and the [final specifications](../SPECIFICATIONS.md).

This proposal changes the M2 anonymous-posting behavior. Guests still browse; an authorized verified SCU account is required to create a shared event. Daven's #124 supplies the independent database policy. This branch deliberately does not apply or duplicate that SQL.

## Activation order
1. Confirm hosted read access and authorized staging project, approved active-session SQL, test identities and email delivery/redirect configuration.
2. Independently review this app branch and #124, including whether SCU subdomains should be allowed and whether event ownership is in scope. Exercise the combined changes in a disposable stack with real Auth tokens and PostgREST.
3. Deploy reviewed server/client together with SIDEQUEST_POST_AUTH_REQUIRED=true, SIDEQUEST_AUTH_EMAIL_ENABLED=true, SIDEQUEST_ACCOUNTS_ENABLED=true, SIDEQUEST_PUBLIC_GROUP_LOGIN=true, SIDEQUEST_AUTH_ALLOW_SIGNUP=false. Keep public signup off. Coordinate the #124 SQL restriction with Daven before opening guest access: while old INSERT permission remains, the direct database API still permits anonymous inserts. A read-only maintenance interval may be needed to avoid either bypass or temporary posting failure.
4. Verify guests can read but cannot post via UI, Node API or direct PostgREST; an authorized SCU student can post once and another browser sees it; revoked/outside/unconfirmed/expired tokens fail at both boundaries. The existing rate limiter and validation remain. Shared editing remains disabled. Ownership (created_by), retry idempotency and migration rollback are separate work.
5. Record exact deployed SHA and observed outcomes. Do not enable on hosted data based only on mocked tests.

The existing session is held in tab memory. Public reads keep using the publishable key; only verified POST writes carry the user's bearer token. A failed verification or missing auth gateway cannot fall back to an anonymous insert. The visible login gate is a convenience, not a security boundary. Real hosted email and authenticated writes are not established by this branch.
