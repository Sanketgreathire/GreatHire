import mongoose from "mongoose";

const recruiterMessageTemplateSchema = new mongoose.Schema(
  {
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["Shortlisted", "Interview", "Follow-up", "Offer", "General"],
      default: "General",
    },
    subject: { type: String, default: "", trim: true },
    body: { type: String, required: true },
  },
  { timestamps: true }
);

export const RecruiterMessageTemplate = mongoose.model(
  "RecruiterMessageTemplate",
  recruiterMessageTemplateSchema
);
export default RecruiterMessageTemplate;
