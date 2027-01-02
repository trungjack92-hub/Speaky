# Unified Membership V2.0 - Railway Web

Requires Membership & AI Credits V1.0 applied to the uploaded V6.6 Web source.
Deploy the matching Render patch first. No new dependencies. No production money.

## OAuth setup
Both Render and Railway: SPEAKY_SOCIAL_BRIDGE_SECRET = same independent randomly
generated 64 lowercase hex characters (openssl rand -hex 32).
Railway only:
- SPEAKY_SOCIAL_ORIGIN=https://speaky.up.railway.app
- SPEAKY_GOOGLE_CLIENT_ID and SPEAKY_GOOGLE_CLIENT_SECRET (Google Web OAuth client)
- SPEAKY_FACEBOOK_CLIENT_ID and SPEAKY_FACEBOOK_CLIENT_SECRET (Meta app)
- SPEAKY_FACEBOOK_GRAPH_VERSION=v27.0 (verify supported version in your app dashboard)

Both provider redirect URIs must exactly match:
https://speaky.up.railway.app/api/chat/social/callback
Configure providers one at a time, use test accounts and provider developer/test
mode until verified. Google requires a configured consent screen. Facebook needs
the appropriate login product and permissions, and any review/business verification
the dashboard requires before public launch. Provider credentials belong in
Railway variables, never commit or share them.

Login uses short-lived single-use state stored in process memory and a Secure
HttpOnly SameSite=Lax cookie; Google also uses PKCE. Use one Web worker during the
pilot (process restart loses pending sign-in safely). Provider tokens are exchanged
server-side; no refresh tokens are stored. The bridge accepts verified provider
identity only from the trusted Railway server. A new social account has an
internal synthetic email and random inaccessible password hash. Existing emails
are never automatically merged: sign into the original account, then open
Membership and click Link Google/Facebook. Linking keeps the exact original
profile ID, CP, name, history and credit balance. Facebook may omit email; use
explicit linking to avoid another account. No automatic account merge or
unlink/delete UI in this patch. Neither social login nor provider email grants
Web administrator access. A linked existing Render admin retains its existing
Render permissions. Existing email/password registration remains available.

## Optional unified iOS credit enforcement
Deploy and test both patches before setting SPEAKY_IOS_CREDITS_ENABLED=1 on
Railway and Render. Set SPEAKY_IOS_CREDIT_BRIDGE_SECRET to a second independent
shared 64 lowercase hex secret on both. Render only:
SPEAKY_IOS_CREDIT_ORIGIN=https://speaky.up.railway.app
Web ledger remains source of truth, using the same stable profile ID as existing
Web. Admin bypass stays on Render for configured admin accounts. Existing quotas
remain. Render iOS API GET /membership returns usable balance or admin unlimited;
YouTube lesson costs ceil(duration/60), Say It Right/explain cost 1; timeline
requires usable balance without deduction. Existing saved lesson/community data
is unaffected. The existing iOS client may not show the balance yet; a native
client update is needed for social buttons, checkout UX and balance display. Users
with social-only accounts cannot sign in on the current native email/password UI.
Disable the flag on Render to return to legacy quotas if staging fails.
A network interruption or hard crash after debit may require reconciliation;
cash refunds are manual. Test credits stay isolated. See STRIPE.md for live web checkout.
