
import mongoose from "mongoose";
import { CustomPlanRequest } from "../models/customPlanRequest.model.js";
import { Company } from "../models/company.model.js";
import {
  sendCustomPlanNegotiationEmail,
} from "../utils/emailService.js";

import {
  generateCustomPlanInvoice,
} from "../services/invoiceService.js";

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const invoiceDirectory = path.resolve(
  __dirname,
  "../uploads/invoices"
);

// Recruiter submits a custom plan request
export const submitCustomPlanRequest = async (req, res) => {
  try {
    const recruiter = req.user;

    // Check authenticated recruiter
    if (
      !recruiter ||
      recruiter.role !== "recruiter" ||
      !recruiter.emailId?.email
    ) {
      return res.status(403).json({
        success: false,
        message: "Only authenticated recruiters can submit a custom plan request.",
      });
    }

    const {
      requestedPlan,
      expectedPrice,
      requirementsMessage,
    } = req.body;

    // Validate requested plan
    if (
      !requestedPlan ||
      typeof requestedPlan.planName !== "string" ||
      !requestedPlan.planName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Requested plan name is required.",
      });
    }

    // Validate price
    if (
      expectedPrice === undefined ||
      expectedPrice === null ||
      !Number.isFinite(Number(expectedPrice)) ||
      Number(expectedPrice) < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid expected price.",
      });
    }

    // Validate numeric plan requirements
    const numericFields = [
      "jobCredits",
      "candidateCredits",
      "maxJobPosts",
      "aiSourcingCredits",
      "teamUserLimit",
    ];

    for (const field of numericFields) {
      if (
        requestedPlan[field] !== undefined &&
        (!Number.isFinite(Number(requestedPlan[field])) ||
          Number(requestedPlan[field]) < 0)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid value for ${field}.`,
        });
      }
    }

    if (
      requestedPlan.teamUserLimit !== undefined &&
      Number(requestedPlan.teamUserLimit) < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Team user limit must be at least 1.",
      });
    }

    if (
      requirementsMessage !== undefined &&
      (typeof requirementsMessage !== "string" ||
        requirementsMessage.length > 2000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Requirements message must be within 2000 characters.",
      });
    }

    // Find company belonging to this company admin recruiter.
    // CurrentPlans uses the same email relationship to identify the company admin.
    const company = await Company.findOne({
      adminEmail: recruiter.emailId.email,
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found for this recruiter.",
      });
    }

    // Create custom plan request
    const customPlanRequest = await CustomPlanRequest.create({
      recruiter: recruiter._id,
      company: company._id,

      currentPlan: {
        planName: company.plan || "Free",
        price: 0,
      },

      requestedPlan: {
        planName: requestedPlan.planName.trim(),
        jobCredits: Number(requestedPlan.jobCredits || 0),
        candidateCredits: Number(requestedPlan.candidateCredits || 0),
        maxJobPosts: Number(requestedPlan.maxJobPosts || 0),
        aiSourcingCredits: Number(requestedPlan.aiSourcingCredits || 0),
        teamUserLimit: Number(requestedPlan.teamUserLimit ?? 1),
        features: Array.isArray(requestedPlan.features)
          ? requestedPlan.features.filter(
              (feature) =>
                typeof feature === "string" && feature.trim().length > 0
            )
          : [],
      },

      expectedPrice: Number(expectedPrice),

      requirementsMessage: requirementsMessage?.trim() || "",
    });

    return res.status(201).json({
      success: true,
      message: "Custom plan request submitted successfully.",
      data: customPlanRequest,
    });
  } catch (error) {
    console.error("Submit Custom Plan Request Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while submitting the custom plan request.",
      error: error.message,
    });
  }
};



// Recruiter: Get all custom plan requests submitted by logged-in recruiter
export const getMyCustomPlanRequests = async (req, res) => {
  try {
    const recruiter = req.user;

    // Check authenticated recruiter
    if (
      !recruiter ||
      recruiter.role !== "recruiter" ||
      !recruiter.emailId?.email
    ) {
      return res.status(403).json({
        success: false,
        message: "Only authenticated recruiters can view their custom plan requests.",
      });
    }

    // Find company belonging to recruiter
    const company = await Company.findOne({
      adminEmail: recruiter.emailId.email,
    }).select("_id");

    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found for this recruiter.",
      });
    }

    // Fetch requests belonging to this recruiter and company
    const requests = await CustomPlanRequest.find({
      recruiter: recruiter._id,
      company: company._id,
    })
      .select(
        "currentPlan requestedPlan originalPrice expectedPrice agreedPrice requirementsMessage negotiation.status invoice.status payment.status approval.status activation.status createdAt updatedAt"
      )
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Custom plan requests fetched successfully.",
      totalRequests: requests.length,
      data: requests,
    });
  } catch (error) {
    console.error("Get My Custom Plan Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while fetching custom plan requests.",
      error: error.message,
    });
  }
};


 // Recruiter: Get a specific custom plan request
export const getMyCustomPlanRequestById = async (req, res) => {
  try {
    const recruiter = req.user;
    const { requestId } = req.params;

    // Check authenticated recruiter
    if (
      !recruiter ||
      recruiter.role !== "recruiter" ||
      !recruiter.emailId?.email
    ) {
      return res.status(403).json({
        success: false,
        message: "Only authenticated recruiters can view custom plan request details.",
      });
    }

    // Validate request ID
    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid custom plan request ID.",
      });
    }

    // Find company belonging to recruiter
    const company = await Company.findOne({
      adminEmail: recruiter.emailId.email,
    }).select("_id");

    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found for this recruiter.",
      });
    }

    // Find request belonging to this recruiter and company
    const request = await CustomPlanRequest.findOne({
      _id: requestId,
      recruiter: recruiter._id,
      company: company._id,
    });

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom plan request not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Custom plan request details fetched successfully.",
      data: request,
    });
  } catch (error) {
    console.error("Get Custom Plan Request Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while fetching custom plan request details.",
      error: error.message,
    });
  }
};


// Admin: Get all custom plan requests
export const getAllCustomPlanRequests = async (req, res) => {
  try {
    // Check admin authentication
    if ( !req.user || req.user.role !== "admin" && req.user.role !== "Owner") {
      return res.status(403).json({
        success: false,
        message: "Only admins can view all custom plan requests.",
      });
    }

    // Fetch all custom plan requests
    const requests = await CustomPlanRequest.find()
      .populate(
        "recruiter",
        "fullname emailId companyName phoneNumber"
      )
      .populate(
        "company",
        "companyName companyWebsite email adminEmail phone address"
      )
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "All custom plan requests fetched successfully.",
      totalRequests: requests.length,
      data: requests,
    });
  } catch (error) {
    console.error("Get All Custom Plan Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while fetching custom plan requests.",
      error: error.message,
    });
  }
};


// Admin: Get specific custom plan request details
export const getAdminCustomPlanRequestById = async (req, res) => {
  try {
    const { requestId } = req.params;

    // Check admin authentication
    if ( !req.user || req.user.role !== "admin" && req.user.role !== "Owner") {
      return res.status(403).json({
        success: false,
        message: "Only admins can view custom plan request details.",
      });
    }

    // Validate request ID
    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid custom plan request ID.",
      });
    }

    // Fetch specific request with recruiter and company details
    const request = await CustomPlanRequest.findById(requestId)
      .populate(
        "recruiter",
        "fullname emailId companyName phoneNumber position"
      )
      .populate(
        "company",
        "companyName companyWebsite industry email adminEmail phone address CIN"
      );

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom plan request not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Custom plan request details fetched successfully.",
      data: request,
    });
  } catch (error) {
    console.error("Get Admin Custom Plan Request Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while fetching custom plan request details.",
      error: error.message,
    });
  }
};


// ==========================================
// ADMIN: SEND CUSTOM PLAN PRICE OFFER
// ==========================================

export const sendCustomPlanOffer = async (req, res) => {
  try {
   if (
  !req.user ||
  (req.user.role !== "admin" && req.user.role !== "Owner")
) {
      return res.status(403).json({
        success: false,
        message: "Only admin can send a price offer.",
      });
    }

    const { requestId } = req.params;
    const { amount, message } = req.body;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID.",
      });
    }

    if (
      amount === undefined ||
      amount === null ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid offer amount.",
      });
    }

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide an offer message.",
      });
    }

    const request = await CustomPlanRequest.findById(requestId)
      .populate("recruiter")
      .populate("company");

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom plan request not found.",
      });
    }

    const offerAmount = Number(amount);

    request.negotiation.offers.push({
      offeredBy: "Admin",
      amount: offerAmount,
      message: message.trim(),
      offeredAt: new Date(),
    });

    request.negotiation.status = "In Progress";

    // A new offer means the previous rejection is no longer the latest status.
    request.agreedPrice = null;

    await request.save();

    const recruiterEmail = request.recruiter?.emailId?.email;

    let emailSent = false;

    if (recruiterEmail) {
      emailSent = await sendCustomPlanNegotiationEmail({
        to: recruiterEmail,
        subject: "GreatHire - Custom Plan Price Offer",
        heading: "New Custom Plan Price Offer",
        message: message.trim(),
        requestId: request._id,
        amount: offerAmount,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Price offer sent successfully.",
      emailSent,
      request,
    });
  } catch (error) {
    console.error("Send custom plan offer error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send custom plan offer.",
    });
  }
};


// ==========================================
// RECRUITER: ACCEPT ADMIN OFFER
// ==========================================

export const acceptCustomPlanOffer = async (req, res) => {
  try {
    if (req.user?.role !== "recruiter") {
      return res.status(403).json({
        success: false,
        message: "Only recruiters can accept an offer.",
      });
    }

    const { requestId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID.",
      });
    }

    const request = await CustomPlanRequest.findOne({
      _id: requestId,
      recruiter: req.user._id,
    }).populate("recruiter");

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom plan request not found.",
      });
    }

    const offers = request.negotiation?.offers || [];
    const latestOffer = offers[offers.length - 1];

    if (!latestOffer || latestOffer.offeredBy !== "Admin") {
      return res.status(400).json({
        success: false,
        message: "There is no pending admin offer to accept.",
      });
    }

    if (request.negotiation.status === "Agreed") {
      return res.status(400).json({
        success: false,
        message: "This offer has already been accepted.",
      });
    }

    // Save recruiter acceptance as the latest negotiation response.
    request.negotiation.offers.push({
      offeredBy: "Recruiter",
      amount: latestOffer.amount,
      message: "Recruiter accepted the admin price offer.",
      offeredAt: new Date(),
    });

    request.agreedPrice = latestOffer.amount;
    request.negotiation.status = "Agreed";
    request.negotiation.agreedAt = new Date();

    await request.save();

    const adminEmail =
      process.env.ADMIN_EMAIL || process.env.EMAIL_USER;

    let emailSent = false;

    if (adminEmail) {
      emailSent = await sendCustomPlanNegotiationEmail({
        to: adminEmail,
        subject: "GreatHire - Custom Plan Offer Accepted",
        heading: "Recruiter Accepted the Price Offer",
        message: `The recruiter has accepted the custom plan offer of ₹${Number(
          latestOffer.amount
        ).toLocaleString("en-IN")}. You can now proceed with the invoice and payment process.`,
        requestId: request._id,
        amount: latestOffer.amount,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Price offer accepted successfully.",
      emailSent,
      request,
    });
  } catch (error) {
    console.error("Accept custom plan offer error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to accept the price offer.",
    });
  }
};


// ==========================================
// RECRUITER: REJECT ADMIN OFFER
// ==========================================

export const rejectCustomPlanOffer = async (req, res) => {
  try {
    if (req.user?.role !== "recruiter") {
      return res.status(403).json({
        success: false,
        message: "Only recruiters can reject an offer.",
      });
    }

    const { requestId } = req.params;
    const { message } = req.body;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID.",
      });
    }

    const request = await CustomPlanRequest.findOne({
      _id: requestId,
      recruiter: req.user._id,
    }).populate("recruiter");

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom plan request not found.",
      });
    }

    const offers = request.negotiation?.offers || [];
    const latestOffer = offers[offers.length - 1];

    if (!latestOffer || latestOffer.offeredBy !== "Admin") {
      return res.status(400).json({
        success: false,
        message: "There is no pending admin offer to reject.",
      });
    }

    if (request.negotiation.status === "Agreed") {
      return res.status(400).json({
        success: false,
        message: "An accepted offer cannot be rejected.",
      });
    }

    const rejectionMessage =
      typeof message === "string" && message.trim()
        ? message.trim()
        : "Recruiter rejected the admin price offer.";

    request.negotiation.offers.push({
      offeredBy: "Recruiter",
      amount: latestOffer.amount,
      message: `Offer rejected: ${rejectionMessage}`,
      offeredAt: new Date(),
    });

    request.negotiation.status = "Rejected";
    request.agreedPrice = null;

    await request.save();

    const adminEmail =
      process.env.ADMIN_EMAIL || process.env.EMAIL_USER;

    let emailSent = false;

    if (adminEmail) {
      emailSent = await sendCustomPlanNegotiationEmail({
        to: adminEmail,
        subject: "GreatHire - Custom Plan Offer Rejected",
        heading: "Recruiter Rejected the Price Offer",
        message: rejectionMessage,
        requestId: request._id,
        amount: latestOffer.amount,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Price offer rejected successfully.",
      emailSent,
      request,
    });
  } catch (error) {
    console.error("Reject custom plan offer error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject the price offer.",
    });
  }
};



const getCustomPlanAdminEmail = () =>
  process.env.ADMIN_EMAIL || process.env.EMAIL_USER;

const getRecruiterEmail = (recruiter) =>
  recruiter?.emailId?.email || recruiter?.email || "";

const getLatestOffer = (request) => {
  const offers = request.negotiation?.offers || [];
  return offers.length ? offers[offers.length - 1] : null;
};

 

 

 


export const generateAdminCustomPlanInvoice = async (req, res) => {
  try {
   if (
  !req.user ||
  (req.user.role !== "admin" && req.user.role !== "Owner")
) {
      return res.status(403).json({
        success: false,
        message: "Admin access required.",
      });
    }

    const { requestId } = req.params;

    const invoice = await generateCustomPlanInvoice(requestId);

    return res.status(200).json({
      success: true,
      message: "Custom Plan invoice generated successfully.",
      invoice,
    });
  } catch (error) {
    console.error("Admin invoice generation error:", error);

    const clientErrors = [
      "Invalid Custom Plan Request ID.",
      "Custom Plan Request not found.",
      "Recruiter must accept the price before invoice generation.",
      "Valid agreed price is required.",
      "Invoice has already been generated.",
      "Company or recruiter details are missing.",
      "Admin must configure Invoice Settings first.",
      "Complete seller business details are required.",
      "GST rate must be confirmed and configured first.",
      "Company registered state is required for GST calculation.",
    ];

    const isClientError = clientErrors.includes(error.message);

    return res.status(isClientError ? 400 : 500).json({
      success: false,
      message: error.message || "Failed to generate invoice.",
    });
  }
};

export const downloadCustomPlanInvoice = async (req, res) => {
  try {
    const { requestId } = req.params;
    const userRole = req.user?.role;

    if (!["admin", "Owner", "recruiter"].includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to download this invoice.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID.",
      });
    }

    const customRequest = await CustomPlanRequest.findById(requestId);

    if (!customRequest) {
      return res.status(404).json({
        success: false,
        message: "Custom plan request not found.",
      });
    }

    // Recruiter can download only their own invoice.
    if (
      userRole === "recruiter" &&
      String(customRequest.recruiter) !== String(req.user._id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot access another recruiter's invoice.",
      });
    }

    if (
      customRequest.invoice?.status !== "Generated" ||
      !customRequest.invoice?.pdfUrl
    ) {
      return res.status(404).json({
        success: false,
        message: "Invoice is not available.",
      });
    }

    // Extract only the filename to prevent path traversal.
    const filename = path.basename(customRequest.invoice.pdfUrl);

    if (!filename.toLowerCase().endsWith(".pdf")) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice file.",
      });
    }

    const filePath = path.join(invoiceDirectory, filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: "Invoice PDF file not found.",
      });
    }

    const downloadName = `${customRequest.invoice.invoiceNumber || "GreatHire-Invoice"}.pdf`;

    return res.download(filePath, downloadName);
  } catch (error) {
    console.error("Download Custom Plan Invoice Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to download invoice.",
    });
  }
};