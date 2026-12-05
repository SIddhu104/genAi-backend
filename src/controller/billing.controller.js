import mongoose from "mongoose";
import Plan from "../models/plan.model.js";
import Payment from "../models/payment.model.js";
import userModel from "../models/user.model.js";
import CreditTransaction from "../models/creditTransaction.model.js";
import { getStripeClient } from "../services/stripe.service.js";

export const createCheckoutSession = async (req, res) => {
  try {
    const { planId } = req.body || {};
    if (!mongoose.isValidObjectId(planId)) return res.status(400).json({ message: "Choose a valid credit plan." });
    const [plan, user] = await Promise.all([
      Plan.findOne({ _id: planId, active: true }),
      userModel.findById(req.user.id).select("email isActive"),
    ]);
    if (!plan) return res.status(404).json({ message: "This credit plan is unavailable." });
    if (!user?.isActive) return res.status(403).json({ message: "Your account cannot purchase credits." });

    const stripe = getStripeClient();
    const frontend = (process.env.FRONTEND_URL || "https://gen-ai-two-steel.vercel.app").replace(/\/$/, "");
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: user.email,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: plan.currency,
          unit_amount: plan.priceMinor,
          product_data: {
            name: plan.name,
            description: `${plan.credits} Interview Studio credits`,
          },
        },
      }],
      metadata: {
        userId: String(user._id),
        planId: String(plan._id),
        planName: plan.name,
        credits: String(plan.credits),
        features: JSON.stringify(plan.features || []),
      },
      success_url: `${frontend}/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontend}/billing?checkout=cancelled`,
    });
    return res.status(201).json({ success: true, url: session.url });
  } catch (error) {
    if (error.code === "STRIPE_NOT_CONFIGURED" || error.code === "STRIPE_TEST_KEY_REQUIRED") {
      return res.status(503).json({ success: false, message: "Credit checkout is not enabled yet. Configure Stripe test keys and webhook secret on the backend." });
    }
    console.error("Stripe checkout creation failed:", error.message);
    return res.status(502).json({ success: false, message: "Could not start Stripe checkout." });
  }
};

export const stripeWebhook = async (req, res) => {
  const signature = req.headers["stripe-signature"];
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({ success: false, message: "Stripe webhook is not configured." });
  }
  let event;
  try {
    const stripe = getStripeClient();
    event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error.message);
    return res.status(400).json({ success: false, message: "Invalid Stripe webhook signature." });
  }

  if (event.type !== "checkout.session.completed") return res.status(200).json({ received: true });
  const checkout = event.data.object;
  if (checkout.payment_status !== "paid") return res.status(200).json({ received: true });
  const userId = checkout.metadata?.userId;
  const planId = checkout.metadata?.planId;
  const credits = Number(checkout.metadata?.credits);
  let features;
  try {
    features = JSON.parse(checkout.metadata?.features || "[]");
  } catch {
    features = null;
  }
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(planId) ||
      !Number.isInteger(credits) || credits < 1 || !checkout.id ||
      !Array.isArray(features) || features.some(key => !["interview_report", "resume_creation", "mock_interview", "mock_evaluation"].includes(key))) {
    console.error("Stripe checkout event has invalid credit metadata.", { eventId: event.id });
    return res.status(400).json({ success: false, message: "Invalid checkout metadata." });
  }

  const existing = await Payment.exists({ stripeSessionId: checkout.id });
  if (existing) return res.status(200).json({ received: true });

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const alreadyApplied = await Payment.exists({ stripeSessionId: checkout.id }).session(session);
      if (alreadyApplied) return;
      const user = await userModel.findByIdAndUpdate(
        userId,
        {
          $inc: { credits },
          $addToSet: {
            featureAccess: {
              $each: [...new Set(["interview_report", "mock_interview", "mock_evaluation", ...features])],
            },
          },
        },
        { new: true, session },
      ).select("credits");
      if (!user) throw new Error("Purchased credits could not be assigned: user no longer exists.");
      await Payment.create([{
        user: userId,
        plan: planId,
        planName: String(checkout.metadata?.planName || "").slice(0, 80),
        stripeSessionId: checkout.id,
        amountMinor: checkout.amount_total,
        currency: checkout.currency,
        credits,
      }], { session });
      await CreditTransaction.create([{
        user: userId,
        amount: credits,
        balanceAfter: user.credits,
        type: "purchase",
        description: "Stripe credit purchase",
        reference: `stripe:${checkout.id}`,
      }], { session });
    });
  } catch (error) {
    if (error.code !== 11000) {
      console.error("Stripe payment fulfillment failed:", error.message);
      return res.status(500).json({ success: false, message: "Payment fulfillment failed; Stripe will retry the event." });
    }
  } finally {
    await session.endSession();
  }
  return res.status(200).json({ received: true });
};

export const getPaymentHistory = async (req, res) => {
  const payments = await Payment.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(50)
    .select("amountMinor currency credits status createdAt").lean();
  return res.status(200).json({ success: true, payments });
};
