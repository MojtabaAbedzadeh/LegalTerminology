# Phase 1 — security hardening (release candidate)

Do not deploy or merge until build and integration checks pass.

## Deployment prerequisites
- Configure two distinct cryptographically random secrets via `Jwt__SigningKey` and `AiSecurity__EncryptionKey`. Placeholder values are rejected. Preserve the existing valid vault secret, or re-enter provider keys after rotation; rotating JWT invalidates existing tokens.
- Audit existing administrator accounts, verify account ownership independently, and grant administrator access only through a trusted operator.
- Configure allowed CORS origins and trusted reverse proxy/IP handling for rate limiting.
- Rebuild the frontend before deployment; prebuilt wwwroot assets are not updated by this patch. Run dependency installation, type checking and the IIS build script.
- Manual subscription approval requires independent payment verification, exact catalog amount and a unique bank reference. Discounts and automated gateway verification are not implemented.
- ASP.NET controls AI credits. A failed provider call attempts an idempotent transactional refund; failed compensation is logged for reconciliation. Crash recovery and request-level idempotency are still pending. Express requires authentication, but server-authoritative quotas are not implemented there; do not expose that backend in production.
- Production configuration and database changes must be tested on a staging database. Never commit secrets.

## Acceptance checks
1. Registration creates an ordinary user; repeated login/registration is rate limited.
2. Missing, placeholder or shared keys prevent startup.
3. Production CORS and health output do not expose unintended origins or diagnostics.
4. Subscription orders use the trusted catalog; direct activation without gateway verification is disabled. Duplicate payment references cannot be approved.
5. A user without credits cannot invoke AI providers; concurrent requests cannot overspend the balance. Failed provider calls restore credits once under normal database operation. The legacy balance endpoint does not debit again.
6. All seven Express AI routes require authentication; authorized frontend requests carry the appropriate token.
7. Validate frontend and backend builds in CI and perform SQL Server integration tests, including concurrency and failure cases.

## Remaining work
- Validate runtime with SQL Server and real staging payment/AI providers.
- Secure case-workspace persistence and session storage.
- Finish automatic payment verification, quota controls for alternative backend, and durable refund recovery.
- Validate legal dataset relationships and content. Improve performance and modularity.
