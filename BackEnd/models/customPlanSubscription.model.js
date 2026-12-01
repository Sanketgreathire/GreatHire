
import mongoose from "mongoose";

const customPlanSubscriptionSchema = new mongoose.Schema(
  {
    customPlanRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CustomPlanRequest",
      required: true,
      unique: true,
    },

    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },

    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: true,
    },

    planName: {
      type: String,
      required: true,
      trim: true,
    },

    creditedForJobs: {
      type: Number,
      default: 0,
      min: 0,
    },

    creditedForCandidates: {
      type: Number,
      default: 0,
      min: 0,
    },

    maxJobPosts: {
      type: Number,
      default: null,
      min: 0,
    },

    aiSourcingCredits: {
      type: Number,
      default: 0,
      min: 0,
    },

    teamUserLimit: {
      type: Number,
      default: null,
      min: 1,
    },

    features: {
      type: [String],
      default: [],
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    gstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalPaid: {
      type: Number,
      required: true,
      min: 0,
    },

    paymentMethod: {
      type: String,
      enum: ["Razorpay", "Bank Transfer", "UPI"],
      required: true,
    },

    paymentId: {
      type: String,
      default: null,
    },

    utrNumber: {
      type: String,
      default: null,
    },

    purchaseDate: {
      type: Date,
      default: Date.now,
    },

    durationInMonths: {
      type: Number,
      required: true,
      min: 1,
    },

    expiryDate: {
      type: Date,
      required: true,
    },

    status: {
      type: String,
      enum: ["Active", "Expired"],
      default: "Active",
    },

    // Company settings before Custom Plan activation
    previousCompanyState: {
      plan: {
        type: String,
        default: "FREE",
      },

      creditedForJobs: {
        type: Number,
        default: 0,
      },

      creditedForCandidates: {
        type: Number,
        default: 0,
      },

      maxJobPosts: {
        type: Number,
        default: null,
      },

      customCreditsForJobs: {
        type: Number,
        default: null,
      },

      customCreditsForCandidates: {
        type: Number,
        default: null,
      },

      customMaxJobPosts: {
        type: Number,
        default: null,
      },

      aiSourcingCredits: {
        type: Number,
        default: 0,
      },

      teamUserLimit: {
        type: Number,
        default: null,
      },

      hasSubscription: {
        type: Boolean,
        default: false,
      },

      freePlanExpiry: {
        type: Date,
        default: null,
      },

      // Job posting counters before Custom Plan activation
      planJobsPostedThisMonth: {
        type: Number,
        default: 0,
      },

      planMonthStart: {
        type: Date,
        default: null,
      },

      freeJobsPosted: {
        type: Number,
        default: 0,
      },

      paidPlanFreeJobsPosted: {
        type: Number,
        default: 0,
      },

      paidPlanFreeJobsRenewal: {
        type: Date,
        default: null,
      },
    },

    activatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    activatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export const CustomPlanSubscription = mongoose.model(
  "CustomPlanSubscription",
  customPlanSubscriptionSchema
);
