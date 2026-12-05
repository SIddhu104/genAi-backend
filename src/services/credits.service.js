import mongoose from "mongoose";
import userModel from "../models/user.model.js";
import CreditTransaction from "../models/creditTransaction.model.js";
import FeaturePricing from "../models/featurePricing.model.js";
import crypto from "node:crypto";

export const DEFAULT_FEATURE_COSTS = {
  interview_report: { label: "Interview preparation report", credits: 5 },
  resume_creation: { label: "AI resume creation", credits: 5 },
  mock_interview: { label: "AI mock interview (questions and evaluation)", credits: 20 },
};
const FREE_FEATURE_ACCESS = ["interview_report", "mock_interview"];
const insufficientCreditsError = message => {
  const error = new Error(message);
  error.code = "INSUFFICIENT_CREDITS";
  return error;
};

export const getFeatureCost = async (key, userId) => {
  const defaults = DEFAULT_FEATURE_COSTS[key];
  if (!defaults) throw new Error("Unknown credit feature.");
  const setting = await FeaturePricing.findOne({ key }).lean();
  if (setting?.enabled === false) {
    const error = new Error("This AI feature is currently disabled.");
    error.code = "FEATURE_DISABLED";
    throw error;
  }
  const user = await userModel.findById(userId).select("featureAccess credits role").lean();
  if (!user) throw new Error("User account no longer exists.");
  if ((user.credits || 0) <= 0) {
    throw insufficientCreditsError("You are out of credits. Choose a plan to continue.");
  }
  const allowedFeatures = Array.isArray(user.featureAccess) ? user.featureAccess : FREE_FEATURE_ACCESS;
  if (user.role !== "admin" && !allowedFeatures.includes(key)) {
    const error = new Error("Your current plan does not include this feature. Purchase a plan that unlocks it.");
    error.code = "FEATURE_NOT_INCLUDED";
    throw error;
  }
  return setting?.credits ?? defaults.credits;
};

export const spendCredits = async ({ userId, amount, feature, description }) => {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error("Credit cost must be a non-negative integer.");
  }
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      if (amount === 0) {
        const user = await userModel.findOne({
          _id: userId,
          isActive: true,
          credits: { $gt: 0 },
        }).session(session).select("credits");
        if (!user) {
          throw insufficientCreditsError("You are out of credits. Choose a plan to continue.");
        }
        result = user.credits;
        return;
      }

      const user = await userModel.findOneAndUpdate(
        { _id: userId, isActive: true, credits: { $gte: amount } },
        { $inc: { credits: -amount } },
        { new: true, session },
      ).select("credits");
      if (!user) {
        throw insufficientCreditsError("You do not have enough credits for this feature. Choose a plan to continue.");
      }
      await CreditTransaction.create([{
        user: userId,
        amount: -amount,
        balanceAfter: user.credits,
        type: "usage",
        feature,
        description,
      }], { session });
      result = user.credits;
    });
  } finally {
    await session.endSession();
  }
  return result;
};

export const refundCredits = async ({ userId, amount, feature, description, reference }) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const user = await userModel.findByIdAndUpdate(
        userId,
        { $inc: { credits: amount } },
        { new: true, session },
      ).select("credits");
      if (!user) throw new Error("Could not refund credits because the account no longer exists.");
      await CreditTransaction.create([{
        user: userId,
        amount,
        balanceAfter: user.credits,
        type: "refund",
        feature,
        description,
        reference,
      }], { session });
    });
  } finally {
    await session.endSession();
  }
};

export const runWithCredits = async ({ userId, key, description }, operation) => {
  const amount = await getFeatureCost(key, userId);
  const balanceAfterSpend = await spendCredits({
    userId,
    amount,
    feature: key,
    description: description || DEFAULT_FEATURE_COSTS[key].label,
  });
  try {
    const result = await operation();
    return { result, creditsUsed: amount, balanceAfterSpend };
  } catch (error) {
    if (amount > 0) {
      try {
        await refundCredits({
          userId,
          amount,
          feature: key,
          description: `Automatic refund: ${description || DEFAULT_FEATURE_COSTS[key].label}`,
          reference: `refund:${crypto.randomUUID()}`,
        });
      } catch (refundError) {
        console.error("Could not refund failed feature credits:", refundError.message);
      }
    }
    throw error;
  }
};
