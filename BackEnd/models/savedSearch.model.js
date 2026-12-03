import mongoose from "mongoose";

const savedSearchSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    filters: {
      keyword: { type: String, default: "", trim: true },
      location: { type: String, default: "", trim: true },
      experience: { type: String, default: "", trim: true },
      salary: { type: String, default: "", trim: true },
      jobType: { type: String, default: "", trim: true },
    },
    frequency: {
      type: String,
      enum: ["Instant", "Daily", "Weekly"],
      default: "Daily",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastNotifiedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const SavedSearch = mongoose.model("SavedSearch", savedSearchSchema);
export default SavedSearch;
