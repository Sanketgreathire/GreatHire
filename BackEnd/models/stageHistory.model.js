import mongoose from "mongoose";

const stageHistorySchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: true,
    },
    fromStage: {
      type: String,
      default: null,
    },
    toStage: {
      type: String,
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

const StageHistory = mongoose.model("StageHistory", stageHistorySchema);

export default StageHistory;