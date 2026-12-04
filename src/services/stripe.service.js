import Stripe from "stripe";

export const getStripeClient = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    const error = new Error("Stripe checkout is not configured.");
    error.code = "STRIPE_NOT_CONFIGURED";
    throw error;
  }
  if (process.env.STRIPE_MODE !== "live" && !key.startsWith("sk_test_")) {
    const error = new Error("Stripe is restricted to test keys unless STRIPE_MODE is explicitly set to live.");
    error.code = "STRIPE_TEST_KEY_REQUIRED";
    throw error;
  }
  return new Stripe(key);
};
