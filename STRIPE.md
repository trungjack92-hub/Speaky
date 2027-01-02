# Speaky web checkout

One-time purchases in AUD. Starter costs A$4.90 for 10 credits, Standard costs A$9.50 for 20 and Plus costs A$19 for 45. No recurring charge. The native iOS app does not sell these packages.

## Activation

Use a persistent Railway data volume with backups. Keep Stripe keys in Railway service variables only. Set SPEAKY_PAYMENT_RETURN_ORIGIN=https://speaky.up.railway.app. In the Stripe account receiving funds, add an HTTPS webhook endpoint at https://speaky.up.railway.app/api/membership/stripe-webhook for checkout.session.completed and checkout.session.async_payment_succeeded. Use a separate endpoint signing secret for each mode.

1. Start with SPEAKY_STRIPE_LIVE_ENABLED=0. Set SPEAKY_STRIPE_TEST_ENABLED=1, SPEAKY_STRIPE_TEST_SECRET_KEY and SPEAKY_STRIPE_TEST_WEBHOOK_SECRET from the same sandbox. Redeploy. Buy Starter in a test member account with a Stripe sandbox card, verify exactly ten test credits, no change to spendable credits and HTTP 200 in webhook deliveries. Resend the event and check for an unchanged balance.
2. Confirm merchant activation, settlement details, prices, tax treatment and refund terms. Use a live restricted key with Checkout Sessions read/write and required inline price permissions. Configure SPEAKY_STRIPE_LIVE_SECRET_KEY and SPEAKY_STRIPE_LIVE_WEBHOOK_SECRET in Railway. Set SPEAKY_STRIPE_TEST_ENABLED=0 and SPEAKY_STRIPE_LIVE_ENABLED=1 together. Redeploy. Finish pending sandbox sessions before switching. Live mode takes precedence and incomplete settings disable payments.
3. To stop sales set SPEAKY_CHECKOUT_PAUSED=1. Keep credentials and webhook active for outstanding orders. Monitor failed deliveries and reconcile paid sessions before removing keys.

## Operations

Order IDs appear in Stripe metadata as speaky_order and in premium_orders.id. Match the session, currency, amount and owner before any manual action. For missed notifications resend the original event in Stripe. Never add credits from a success URL or screenshot. Cash refunds and disputes require manual review in Stripe and a corresponding adjustment for unused credits in Admin control. Record the order ID with the adjustment. No automatic cash refunds or dispute reversal.
