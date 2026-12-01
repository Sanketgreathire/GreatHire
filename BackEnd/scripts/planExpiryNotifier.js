
import cron from "node-cron";
import { JobSubscription } from "../models/jobSubscription.model.js";
import { CandidateSubscription } from "../models/candidateSubscription.model.js";
import { CustomPlanSubscription } from "../models/customPlanSubscription.model.js";
import { Company } from "../models/company.model.js";
import Notification from "../models/notification.model.js";
import notificationService from "../utils/notificationService.js";

// Notification date ranges
const LOOKAHEAD_DAYS = 35;
const LOOKBACK_DAYS = 35;

const msPerDay = 24 * 60 * 60 * 1000;

const daysBetween = (a, b) =>
  Math.ceil((a.getTime() - b.getTime()) / msPerDay);

// Check duplicate notification
const alreadyNotifiedToday = async (
  recruiterId,
  expiryDate,
  expired
) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const existing = await Notification.findOne({
    recipient: recruiterId,
    type: "plan-expiry",
    createdAt: { $gte: startOfDay },
    "metadata.expiryDate": new Date(expiryDate),
    "metadata.expired": !!expired,
  }).lean();

  return !!existing;
};

// Notify all company recruiters
const notifyCompanyRecruiters = async (
  company,
  planType,
  expiryDate,
  daysLeft,
  expired
) => {
  if (
    !company ||
    !Array.isArray(company.userId) ||
    company.userId.length === 0
  ) {
    console.warn(
      `[planExpiryNotifier] Company ${company?._id} has no recruiters`
    );
    return;
  }

  for (const entry of company.userId) {
    const recruiterId = entry.user;
    if (!recruiterId) continue;

    try {
      const alreadySent = await alreadyNotifiedToday(
        recruiterId,
        expiryDate,
        expired
      );

      if (alreadySent) continue;

      await notificationService.notifyPlanExpiry({
        userId: recruiterId,
        userType: "recruiter",
        planType,
        expiryDate,
        daysLeft,
        expired,
      });
    } catch (err) {
      console.error(
        `[planExpiryNotifier] Notification failed for recruiter ${recruiterId}:`,
        err.message
      );
    }
  }
};

// =====================================================
// EXPIRING SOON CHECK - REGULAR + CUSTOM PLANS
// =====================================================

export const runExpiringSoonCheck = async () => {
  const now = new Date();
  const lookaheadDate = new Date(
    now.getTime() + LOOKAHEAD_DAYS * msPerDay
  );

  console.log(
    `[planExpiryNotifier] Running expiring soon check: ${now.toISOString()}`
  );

  // Job Posting Subscriptions
  try {
    const subscriptions = await JobSubscription.find({
      status: "Active",
      expiryDate: { $gte: now, $lte: lookaheadDate },
    }).lean();

    for (const sub of subscriptions) {
      const company = await Company.findById(sub.company).lean();
      if (!company) continue;

      await notifyCompanyRecruiters(
        company,
        sub.planName || company.plan || "Job Posting",
        sub.expiryDate,
        daysBetween(new Date(sub.expiryDate), now),
        false
      );
    }
  } catch (err) {
    console.error(
      "[planExpiryNotifier] Job subscription notification error:",
      err
    );
  }

  // Candidate Database Subscriptions
  try {
    const subscriptions = await CandidateSubscription.find({
      status: "Active",
      expiryDate: { $gte: now, $lte: lookaheadDate },
    }).lean();

    for (const sub of subscriptions) {
      const company = await Company.findById(sub.company).lean();
      if (!company) continue;

      await notifyCompanyRecruiters(
        company,
        sub.planName || "Candidate Database",
        sub.expiryDate,
        daysBetween(new Date(sub.expiryDate), now),
        false
      );
    }
  } catch (err) {
    console.error(
      "[planExpiryNotifier] Candidate subscription notification error:",
      err
    );
  }

  // Custom Plan Subscriptions
  try {
    const subscriptions = await CustomPlanSubscription.find({
      status: "Active",
      expiryDate: { $gte: now, $lte: lookaheadDate },
    }).lean();

    console.log(
      `[planExpiryNotifier] Custom Plans expiring soon: ${subscriptions.length}`
    );

    for (const sub of subscriptions) {
      const company = await Company.findById(sub.company).lean();
      if (!company) continue;

      await notifyCompanyRecruiters(
        company,
        sub.planName || "Custom Plan",
        sub.expiryDate,
        daysBetween(new Date(sub.expiryDate), now),
        false
      );
    }
  } catch (err) {
    console.error(
      "[planExpiryNotifier] Custom Plan notification error:",
      err
    );
  }

  // Free Plan Companies
  try {
    const companies = await Company.find({
      plan: "FREE",
      freePlanExpiry: { $gte: now, $lte: lookaheadDate },
    }).lean();

    for (const company of companies) {
      const expiry = new Date(company.freePlanExpiry);

      await notifyCompanyRecruiters(
        company,
        "Free",
        expiry,
        Math.max(0, daysBetween(expiry, now)),
        false
      );
    }
  } catch (err) {
    console.error(
      "[planExpiryNotifier] Free Plan notification error:",
      err
    );
  }

  console.log("[planExpiryNotifier] Expiring soon check complete.");
};

// =====================================================
// CUSTOM PLAN EXPIRY + PREVIOUS SETTINGS RESTORATION
// =====================================================

export const runCustomPlanExpiryCheck = async () => {
  const now = new Date();

  console.log(
    `[planExpiryNotifier] Checking expired Custom Plans: ${now.toISOString()}`
  );

  try {
    const expiredPlans = await CustomPlanSubscription.find({
      status: "Active",
      expiryDate: { $lte: now },
    });

    console.log(
      `[planExpiryNotifier] Expired Custom Plans found: ${expiredPlans.length}`
    );

    for (const subscription of expiredPlans) {
      try {
        const company = await Company.findById(subscription.company);

        if (!company) {
          console.warn(
            `[planExpiryNotifier] Company not found for ${subscription._id}`
          );

          subscription.status = "Expired";
          await subscription.save();
          continue;
        }

        // Check if another valid Custom Plan is active.
        const anotherActivePlan = await CustomPlanSubscription.findOne({
          _id: { $ne: subscription._id },
          company: subscription.company,
          status: "Active",
          expiryDate: { $gt: now },
        });

        if (anotherActivePlan) {
          subscription.status = "Expired";
          await subscription.save();

          console.log(
            `[planExpiryNotifier] Another active Custom Plan exists for ${company.companyName}.`
          );

          continue;
        }

        // Previous Company settings backup.
        const previousState = subscription.previousCompanyState;

        if (!previousState) {
          console.error(
            `[planExpiryNotifier] Previous settings missing for ${subscription._id}. Manual review required.`
          );
          continue;
        }

        // Restore previous Company settings.
        company.plan = previousState.plan ?? "FREE";

        company.creditedForJobs =
          previousState.creditedForJobs ?? 0;

        company.creditedForCandidates =
          previousState.creditedForCandidates ?? 0;

        company.maxJobPosts =
          previousState.maxJobPosts ?? null;

        company.customCreditsForJobs =
          previousState.customCreditsForJobs ?? null;

        company.customCreditsForCandidates =
          previousState.customCreditsForCandidates ?? null;

        company.customMaxJobPosts =
          previousState.customMaxJobPosts ?? null;

        company.aiSourcingCredits =
          previousState.aiSourcingCredits ?? 0;

        company.teamUserLimit =
          previousState.teamUserLimit ?? null;

        company.hasSubscription =
          previousState.hasSubscription ?? false;

        company.freePlanExpiry =
          previousState.freePlanExpiry ?? null;

        // Restore previous job posting counters.
        company.planJobsPostedThisMonth =
          previousState.planJobsPostedThisMonth ?? 0;

        company.planMonthStart =
          previousState.planMonthStart ?? null;

        company.freeJobsPosted =
          previousState.freeJobsPosted ?? 0;

        company.paidPlanFreeJobsPosted =
          previousState.paidPlanFreeJobsPosted ?? 0;

        company.paidPlanFreeJobsRenewal =
          previousState.paidPlanFreeJobsRenewal ?? null;

        await company.save();

        // Mark subscription expired.
        subscription.status = "Expired";
        await subscription.save();

        // Notify recruiters about expiry.
        await notifyCompanyRecruiters(
          company,
          subscription.planName || "Custom Plan",
          subscription.expiryDate,
          0,
          true
        );

        console.log(
          `[planExpiryNotifier] Custom Plan expired and previous settings restored for ${company.companyName}`
        );
      } catch (innerError) {
        console.error(
          `[planExpiryNotifier] Failed to process Custom Plan ${subscription._id}:`,
          innerError
        );
      }
    }
  } catch (error) {
    console.error(
      "[planExpiryNotifier] Custom Plan expiry check failed:",
      error
    );
  }

  console.log("[planExpiryNotifier] Custom Plan expiry check complete.");
};

// =====================================================
// REGULAR EXPIRED SUBSCRIPTION NOTIFICATIONS
// =====================================================

export const runExpiredCheck = async () => {
  const now = new Date();
  const lookbackDate = new Date(
    now.getTime() - LOOKBACK_DAYS * msPerDay
  );

  console.log(
    `[planExpiryNotifier] Running expired notification check: ${now.toISOString()}`
  );

  // Job Posting Subscriptions
  try {
    const subscriptions = await JobSubscription.find({
      status: { $in: ["Active", "Expired"] },
      expiryDate: { $gte: lookbackDate, $lte: now },
    }).lean();

    for (const sub of subscriptions) {
      const company = await Company.findById(sub.company).lean();
      if (!company) continue;

      await notifyCompanyRecruiters(
        company,
        sub.planName || company.plan || "Job Posting",
        sub.expiryDate,
        0,
        true
      );
    }
  } catch (err) {
    console.error(
      "[planExpiryNotifier] Expired Job Subscription notification error:",
      err
    );
  }

  // Candidate Database Subscriptions
  try {
    const subscriptions = await CandidateSubscription.find({
      status: { $in: ["Active", "Expired"] },
      expiryDate: { $gte: lookbackDate, $lte: now },
    }).lean();

    for (const sub of subscriptions) {
      const company = await Company.findById(sub.company).lean();
      if (!company) continue;

      await notifyCompanyRecruiters(
        company,
        sub.planName || "Candidate Database",
        sub.expiryDate,
        0,
        true
      );
    }
  } catch (err) {
    console.error(
      "[planExpiryNotifier] Expired Candidate Subscription notification error:",
      err
    );
  }

  // Free Plan Companies
  try {
    const companies = await Company.find({
      plan: "FREE",
      freePlanExpiry: { $gte: lookbackDate, $lte: now },
    }).lean();

    for (const company of companies) {
      await notifyCompanyRecruiters(
        company,
        "Free",
        company.freePlanExpiry,
        0,
        true
      );
    }
  } catch (err) {
    console.error(
      "[planExpiryNotifier] Expired Free Plan notification error:",
      err
    );
  }

  console.log("[planExpiryNotifier] Expired notification check complete.");
};

// =====================================================
// CRON SCHEDULER
// =====================================================

export const startPlanExpiryNotifier = () => {
  // Regular plans: expiring soon.
  cron.schedule("0 9 15 * *", () => {
    console.log("[planExpiryNotifier] Running 15th-day expiring soon check");

    runExpiringSoonCheck().catch((err) =>
      console.error("[planExpiryNotifier] Expiring soon error:", err)
    );
  });

  // Regular plans: expired notifications.
  cron.schedule("0 9 20 * *", () => {
    console.log("[planExpiryNotifier] Running 20th-day expired check");

    runExpiredCheck().catch((err) =>
      console.error("[planExpiryNotifier] Expired notification error:", err)
    );
  });

  // Custom Plan expiry and settings restoration: daily.
  cron.schedule("0 9 * * *", () => {
    console.log("[planExpiryNotifier] Running daily Custom Plan expiry check");

    runCustomPlanExpiryCheck().catch((err) =>
      console.error("[planExpiryNotifier] Custom Plan expiry error:", err)
    );
  });

  console.log(
    "[planExpiryNotifier] Scheduled: Regular notifications on 15th and 20th; Custom Plan expiry and restoration daily at 9 AM."
  );
};
