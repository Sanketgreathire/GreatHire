
import mongoose from "mongoose";

const offerSchema = new mongoose.Schema(
  {
    offeredBy: {
      type: String,
      enum: ["Recruiter", "Admin"],
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    message: {
      type: String,
      trim: true,
      default: "",
    },

    offeredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const customPlanRequestSchema = new mongoose.Schema(
  {
    // Recruiter and Company Information
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: true,
      index: true,
    },

    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },

    // Current Plan Information
    currentPlan: {
      planName: {
        type: String,
        default: "Free",
      },

      price: {
        type: Number,
        default: 0,
      },
    },

    // Requested Custom Plan
    requestedPlan: {
      planName: {
        type: String,
        trim: true,
        required: true,
      },

      jobCredits: {
        type: Number,
        default: 0,
        min: 0,
      },

      candidateCredits: {
        type: Number,
        default: 0,
        min: 0,
      },

      maxJobPosts: {
        type: Number,
        default: 0,
        min: 0,
      },

      aiSourcingCredits: {
        type: Number,
        default: 0,
        min: 0,
      },

      teamUserLimit: {
        type: Number,
        default: 1,
        min: 1,
      },

      features: {
        type: [String],
        default: [],
      },
    },

    // Price Information
    originalPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    expectedPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    agreedPrice: {
      type: Number,
      default: null,
      min: 0,
    },

    // Recruiter's Requirements
    requirementsMessage: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    // Negotiation Information
    negotiation: {
      status: {
        type: String,
        enum: ["Pending", "In Progress", "Agreed", "Rejected"],
        default: "Pending",
      },

      offers: {
        type: [offerSchema],
        default: [],
      },

      agreedAt: {
        type: Date,
        default: null,
      },
    },

    // Invoice Information - Phase 5
    invoice: {
      status: {
        type: String,
        enum: ["Not Generated", "Generated", "Cancelled"],
        default: "Not Generated",
      },

      invoiceNumber: {
        type: String,
        default: null,
      },

      invoiceDate: {
        type: Date,
        default: null,
      },

      pdfUrl: {
        type: String,
        default: null,
      },

      baseAmount: {
        type: Number,
        default: 0,
      },

      gstAmount: {
        type: Number,
        default: 0,
      },

      totalAmount: {
        type: Number,
        default: 0,
      },
    },

    // Payment Information - Phase 6
    payment: {
      method: {
        type: String,
        enum: ["Razorpay", "Bank Transfer", "UPI", null],
        default: null,
      },

      status: {
        type: String,
        enum: ["Pending", "Under Verification", "Paid", "Failed"],
        default: "Pending",
      },

      razorpayOrderId: {
        type: String,
        default: null,
      },

      razorpayPaymentId: {
        type: String,
        default: null,
      },

      razorpaySignature: {
        type: String,
        default: null,
      },

      utrNumber: {
        type: String,
        default: null,
      },

      paymentDate: {
        type: Date,
        default: null,
      },

      verifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },

      verifiedAt: {
        type: Date,
        default: null,
      },
    },

    // Admin Approval - Phase 7
    approval: {
      status: {
        type: String,
        enum: ["Pending", "Approved", "Rejected"],
        default: "Pending",
      },

      admin: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },

      remarks: {
        type: String,
        default: "",
        trim: true,
      },

      approvedAt: {
        type: Date,
        default: null,
      },
      
      rejectedAt: {
        type: Date,
        default: null,
      },
    },

    // Subscription Activation - Phase 7
    activation: {
      status: {
        type: String,
        enum: ["Pending", "Active", "Expired"],
        default: "Pending",
      },

      durationInMonths: {
        type: Number,
        default: null,
        min: 1,
      },

      subscriptionId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },

      activatedAt: {
        type: Date,
        default: null,
      },

      expiryDate: {
        type: Date,
        default: null,
      },
    },
  },
  {
    timestamps: true,
  }
);

// Latest requests first
customPlanRequestSchema.index({ createdAt: -1 });

// Admin request filtering
customPlanRequestSchema.index({
  "negotiation.status": 1,
  "approval.status": 1,
  "payment.status": 1,
});

export const CustomPlanRequest = mongoose.model(
  "CustomPlanRequest",
  customPlanRequestSchema
);
