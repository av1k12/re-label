-- A cart checkout session spans several orders, so several orders share one
-- stripeCheckoutSessionId (the cart stamps the same session id on every
-- order in the session). The unique index from the init migration would make
-- that update fail, so drop it. stripePaymentIntentId stays unique: only the
-- first order in a cart session records the shared payment intent.
DROP INDEX "Order_stripeCheckoutSessionId_key";
