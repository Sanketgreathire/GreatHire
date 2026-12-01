
import mongoose from "mongoose";
import { CustomPlanRequest } from "../models/customPlanRequest.model.js";
import {
  activateCustomPlanIfEligible,
} from "../services/customPlanActivation.service.js";

// ADMIN APPROVE CUSTOM PLAN
export const approveCustomPlanRequest = async (req, res) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admin can approve Custom Plan requests.",
      });
    }

    const { requestId } = req.params;
    const { remarks = "", durationInMonths } = req.body;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Custom Plan Request ID.",
      });
    }

    const duration = Number(durationInMonths);

    if (!Number.isInteger(duration) || duration < 1) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid duration in months.",
      });
    }

    const request = await CustomPlanRequest.findById(requestId);

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom Plan Request not found.",
      });
    }

    if (request.negotiation?.status !== "Agreed") {
      return res.status(400).json({
        success: false,
        message: "Negotiation must be agreed before approval.",
      });
    }

    if (request.invoice?.status !== "Generated") {
      return res.status(400).json({
        success: false,
        message: "Invoice must be generated before approval.",
      });
    }

    if (request.approval?.status === "Rejected") {
      return res.status(400).json({
        success: false,
        message: "This request has already been rejected.",
      });
    }

    if (request.activation?.status === "Active") {
      return res.status(400).json({
        success: false,
        message: "This Custom Plan is already active.",
      });
    }

    request.approval.status = "Approved";
    request.approval.admin = req.user._id;
    request.approval.remarks = remarks;
    request.approval.approvedAt = new Date();

    request.activation.durationInMonths = duration;

    await request.save();

    // If payment is already verified, activate the plan now.
    const activation = await activateCustomPlanIfEligible(
      request._id,
      req.user._id
    );

    return res.status(200).json({
      success: true,
      message: activation.activated
        ? "Custom Plan approved and activated successfully."
        : "Custom Plan approved. Waiting for verified payment.",
      data: {
        requestId: request._id,
        approvalStatus: request.approval.status,
        durationInMonths: duration,
        paymentStatus: request.payment?.status,
        activation,
      },
    });
  } catch (error) {
    console.error("Approve Custom Plan Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Unable to approve Custom Plan.",
    });
  }
};

// ADMIN REJECT CUSTOM PLAN
export const rejectCustomPlanRequest = async (req, res) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admin can reject Custom Plan requests.",
      });
    }

    const { requestId } = req.params;
    const { remarks = "" } = req.body;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Custom Plan Request ID.",
      });
    }

    const request = await CustomPlanRequest.findById(requestId);

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom Plan Request not found.",
      });
    }

    if (request.payment?.status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "A paid request cannot be rejected. Refund handling is required.",
      });
    }

    if (request.activation?.status === "Active") {
      return res.status(400).json({
        success: false,
        message: "An active Custom Plan cannot be rejected.",
      });
    }

    if (request.approval?.status === "Approved") {
      return res.status(400).json({
        success: false,
        message: "This request is already approved.",
      });
    }

    request.approval.status = "Rejected";
    request.approval.admin = req.user._id;
    request.approval.remarks = remarks;
    request.approval.rejectedAt = new Date();
    request.approval.approvedAt = null;
    await request.save();

    return res.status(200).json({
      success: true,
      message: "Custom Plan request rejected successfully.",
      data: {
        requestId: request._id,
        approvalStatus: request.approval.status,
      },
    });
  } catch (error) {
    console.error("Reject Custom Plan Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Unable to reject Custom Plan.",
    });
  }
};

