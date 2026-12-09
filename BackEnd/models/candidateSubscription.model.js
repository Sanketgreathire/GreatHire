import mongoose from "mongoose";
import { CustomPlanSubscription } from "./customPlanSubscription.model.js";

const candidateSubscriptionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      default: "CandidateData",
    },
    planName: {
      type: String,
      enum: ["Basic", "Standard", "Premium"],
      required: true,
    },
    creditBoost: {
      type: Number,
      required: true,
    },
    purchaseDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiryDate: {
      type: Date,
      required: true,
      default: function () {
        return new Date(new Date().setMonth(new Date().getMonth() + 1));
      },
    },

    // expiryDate: {
    //   type: Date,
    //   required: true,
    //   default: function () {
    //     // Automatically set to one month after purchase
    //     return new Date(new Date().setMonth(new Date().getMonth() + 1));
    //   },
    // },
    price: {
      type: Number,
      required: true,
    },
    // 18% GST split — price = base (excl. GST), totalPaid = price + gstAmount
    gstAmount: {
      type: Number,
      default: 0,
    },
    totalPaid: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["Hold", "Active", "Expired"],
      required: true,
      default: "Hold",
    },
    razorpayOrderId: { type: String, required: true },
    paymentStatus: {
      type: String,
      enum: ["created", "paid", "failed"],
      default: "created",
    },
    paymentDetails: {
      // To capture additional Razorpay payment information
      paymentId: { type: String },
      signature: { type: String },
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
  },
  { timestamps: true }
);

// Helper method to update status
// Helper method to update status
candidateSubscriptionSchema.methods.checkValidity = async function () {
  const now = new Date();

  if (this.expiryDate < now && this.status !== "Expired") {
    this.status = "Expired";
    await this.save();

    const company = await mongoose.model("Company").findById(this.company);

    if (company) {
      const activeCustomPlan = await CustomPlanSubscription.findOne({
        company: company._id,
        status: "Active",
        expiryDate: { $gt: now },
      });

      if (activeCustomPlan) {
        console.log(
          `Active Custom Plan found for ${company.companyName}. Skipping candidate credit reset.`
        );
      } else {
        company.creditedForCandidates = 0;
        await company.save();
      }
    }

    return true;
  }

  return false;
};

export const CandidateSubscription = mongoose.model(
  "CandidateSubscription",
  candidateSubscriptionSchema
);
