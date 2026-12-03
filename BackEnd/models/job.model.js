import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
  {
    jobDetails: {
      companyName: {
        type: String,
        required: true,
      },
      urgentHiring: {
        type: String,
        required: true, // Corrected to Boolean, true/false
        default: "No",
      },
      title: {
        type: String,
        required: true,
      },
      details: {
        type: String,
        required: true,
      },

      skills: [
        {
          type: String,
        },
      ],
      qualifications: [
        {
          type: String, // take by user speratated by new line use ich text area
        },
      ],
      benefits: [
        {
          type: String, // take by user speratated by new line use rich text area
        },
      ],

      responsibilities: [
        {
          type: String, // take by user speratated by new line use ich text area
        },
      ],

      experience: {
        type: String, // Assuming it's a number but stored as string
        required: true,
      },
      salary: {
        type: String, // Use String if the salary includes a range
        required: true,
      },
      salaryType: {
        type: String,
        default: "per year",
      },
      jobType: {
        type: String,
        required: true,
      },
      workPlaceFlexibility: {
        type: String,
        required: true,
      },
      location: {
        type: String,
        required: true,
      },

      numberOfOpening: {
        type: String, // Assuming this is a numberOfOpening
        required: true,
      },
      respondTime: {
        type: String,
        required: true,
      },

      duration: {
        type: String, // If it's a text field (e.g., "Monday to Friday")
        required: true,
      },
      shift: {
        type: String,
        required: false,
        default: "",
      },
      anyAmount: {
        type: String,
        required: true,
      },
      isActive: {
        type: Boolean,
        default: false,
      },
      status: {
        type: String,
        enum: ["pending", "active", "rejected"],
        default: "pending",
      },
    },
    saveJob: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    hiddenJob: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    application: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Application",
      },
    ],
    googleSheetsSubmissionId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    questions: {
      type: [String],
      default: [],
    },
    pipelineStages: {
      type: [
        {
          key: { type: String, required: true },
          label: { type: String, required: true },
          color: { type: String, default: "#6366f1" },
          order: { type: Number, default: 0 },
        },
      ],
      default: [
        { key: "Application", label: "Applied", color: "#eab308", order: 0 },
        { key: "Screening", label: "Screening", color: "#3b82f6", order: 1 },
        { key: "Shortlisted", label: "Shortlisted", color: "#10b981", order: 2 },
        { key: "Interview", label: "Interview", color: "#8b5cf6", order: 3 },
        { key: "Selected", label: "Offer", color: "#06b6d4", order: 4 },
        { key: "Joined", label: "Hired", color: "#22c55e", order: 5 },
        { key: "Rejected", label: "Rejected", color: "#ef4444", order: 6 },
      ],
    },
  },
  { timestamps: true }
);

export const Job = mongoose.model("Job", jobSchema);
export default Job;