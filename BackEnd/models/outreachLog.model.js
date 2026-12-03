import mongoose from "mongoose";

const outreachLogSchema = new mongoose.Schema(
  {
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: true,
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
    },
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      default: null,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      default: null,
    },
    candidateName: { type: String, default: "" },
    candidateEmail: { type: String, default: "" },
    candidatePhone: { type: String, default: "" },
    jobTitle: { type: String, default: "" },
    subject: { type: String, default: "" },
    message: { type: String, required: true },
    templateName: { type: String, default: "Custom" },
    followUpDate: { type: Date, default: null },
    channels: [
      {
        channel: {
          type: String,
          enum: ["email", "whatsapp", "in_app"],
          required: true,
        },
        status: {
          type: String,
          enum: ["sent", "failed", "skipped"],
          default: "sent",
        },
        detail: { type: String, default: "" },
      },
    ],
  },
  { timestamps: true }
);

export const OutreachLog = mongoose.model("OutreachLog", outreachLogSchema);
export default OutreachLog;
