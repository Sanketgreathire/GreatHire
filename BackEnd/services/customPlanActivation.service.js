
import mongoose from "mongoose";
import { CustomPlanRequest } from "../models/customPlanRequest.model.js";
import { CustomPlanSubscription } from "../models/customPlanSubscription.model.js";
import { Company } from "../models/company.model.js";

const addMonths = (date, months) => {
  const result = new Date(date);
  const originalDay = result.getDate();

  result.setDate(1);
  result.setMonth(result.getMonth() + months);

  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0
  ).getDate();

  result.setDate(Math.min(originalDay, lastDay));

  return result;
};

export const activateCustomPlanIfEligible = async (
  requestId,
  adminId = null
) => {
  const session = await mongoose.startSession();

  try {
    let activationResult = null;

    await session.withTransaction(async () => {
      const request = await CustomPlanRequest.findById(
        requestId
      ).session(session);

      if (!request) {
        throw new Error("Custom Plan Request not found.");
      }

      // Both approval and verified payment are mandatory.
      if (
        request.approval?.status !== "Approved" ||
        request.payment?.status !== "Paid"
      ) {
        activationResult = {
          activated: false,
          message:
            "Waiting for Admin approval and verified payment.",
        };

        return;
      }

      // Prevent duplicate activation.
      if (request.activation?.status === "Active") {
        activationResult = {
          activated: true,
          alreadyActive: true,
          message: "Custom Plan is already active.",
        };

        return;
      }

      if (
        request.negotiation?.status !== "Agreed" ||
        request.invoice?.status !== "Generated"
      ) {
        throw new Error(
          "Negotiation and invoice must be completed first."
        );
      }

      const duration = Number(
        request.activation?.durationInMonths
      );

      if (!Number.isInteger(duration) || duration < 1) {
        throw new Error(
          "Valid subscription duration is required."
        );
      }

      const company = await Company.findById(
        request.company
      ).session(session);

      if (!company) {
        throw new Error("Company not found.");
      }

      // Prevent overlapping Custom Plan subscriptions.
      const activeCustomPlan = await CustomPlanSubscription.findOne({
        company: company._id,
        status: "Active",
        expiryDate: { $gt: new Date() },
      }).session(session);

      if (activeCustomPlan) {
        throw new Error(
          "Company already has an active Custom Plan. Wait until it expires before activating another Custom Plan."
        );
      }

      // Check for an existing subscription.
      const existingSubscription =
        await CustomPlanSubscription.findOne({
          customPlanRequest: request._id,
        }).session(session);

      if (existingSubscription) {
        throw new Error(
          "Subscription already exists for this request."
        );
      }

      const plan = request.requestedPlan;
      const now = new Date();
      const expiryDate = addMonths(now, duration);

      // Save existing Company settings before activation.
      const previousCompanyState = {
        plan: company.plan || "FREE",

        creditedForJobs: company.creditedForJobs ?? 0,
        creditedForCandidates:
          company.creditedForCandidates ?? 0,

        maxJobPosts: company.maxJobPosts ?? null,

        customCreditsForJobs:
          company.customCreditsForJobs ?? null,

        customCreditsForCandidates:
          company.customCreditsForCandidates ?? null,

        customMaxJobPosts:
          company.customMaxJobPosts ?? null,

        aiSourcingCredits:
          company.aiSourcingCredits ?? 0,

        teamUserLimit: company.teamUserLimit ?? null,

        hasSubscription: company.hasSubscription ?? false,

        freePlanExpiry: company.freePlanExpiry ?? null,

        // Backup existing job posting counters.
        planJobsPostedThisMonth:
          company.planJobsPostedThisMonth ?? 0,

        planMonthStart:
          company.planMonthStart ?? null,

        freeJobsPosted:
          company.freeJobsPosted ?? 0,

        paidPlanFreeJobsPosted:
          company.paidPlanFreeJobsPosted ?? 0,

        paidPlanFreeJobsRenewal:
          company.paidPlanFreeJobsRenewal ?? null,
      };

      // Resolve the approving Admin ID.
      const activatedBy =
        adminId ||
        request.approval?.admin ||
        request.payment?.verifiedBy ||
        null;

      // Create Custom Plan subscription.
      const [subscription] =
        await CustomPlanSubscription.create(
          [
            {
              customPlanRequest: request._id,
              company: company._id,
              recruiter: request.recruiter,

              planName: plan.planName,

              creditedForJobs: plan.jobCredits,
              creditedForCandidates: plan.candidateCredits,

              maxJobPosts: plan.maxJobPosts,
              aiSourcingCredits: plan.aiSourcingCredits,
              teamUserLimit: plan.teamUserLimit,

              features: plan.features || [],

              price: request.invoice.baseAmount,
              gstAmount: request.invoice.gstAmount,
              totalPaid: request.invoice.totalAmount,

              paymentMethod: request.payment.method,
              paymentId:
                request.payment.razorpayPaymentId || null,
              utrNumber: request.payment.utrNumber || null,

              durationInMonths: duration,
              expiryDate,

              previousCompanyState,

              status: "Active",
              activatedBy,
              activatedAt: now,
            },
          ],
          { session }
        );

      // Apply Custom Plan entitlements.
      company.creditedForJobs = plan.jobCredits;
      company.creditedForCandidates = plan.candidateCredits;

      company.maxJobPosts = plan.maxJobPosts;

      company.aiSourcingCredits = plan.aiSourcingCredits;
      company.teamUserLimit = plan.teamUserLimit;

      // Temporarily disable Admin overrides.
      // Previous values are safely stored in the subscription.
      company.customCreditsForJobs = null;
      company.customCreditsForCandidates = null;
      company.customMaxJobPosts = null;

      // Keep the existing Company plan enum unchanged.
      company.hasSubscription = true;
      company.freePlanExpiry = null;

      await company.save({ session });

      // Update the Custom Plan request.
      request.activation.status = "Active";
      request.activation.subscriptionId = subscription._id;
      request.activation.activatedAt = now;
      request.activation.expiryDate = expiryDate;

      await request.save({ session });

      activationResult = {
        activated: true,
        subscriptionId: subscription._id,
        expiryDate,
        message: "Custom Plan activated successfully.",
      };
    });

    return activationResult;
  } finally {
    await session.endSession();
  }
};
