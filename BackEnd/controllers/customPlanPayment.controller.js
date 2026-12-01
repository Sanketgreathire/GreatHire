
import mongoose from "mongoose";
import Razorpay from "razorpay";
import crypto from "crypto";

import { CustomPlanRequest } from "../models/customPlanRequest.model.js";
import {
  activateCustomPlanIfEligible,
} from "../services/customPlanActivation.service.js";

// Create Razorpay instance only when required.
const getRazorpayInstance = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("Razorpay credentials are not configured.");
  }

  return {
    keyId,
    keySecret,
    instance: new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    }),
  };
};

// Validate request ID.
const isValidRequestId = (requestId) =>
  mongoose.Types.ObjectId.isValid(requestId);

// Check recruiter ownership.
const getRecruiterRequest = async (requestId, recruiterId) => {
  return CustomPlanRequest.findOne({
    _id: requestId,
    recruiter: recruiterId,
  });
};

// Validate whether the request is ready for payment.
const validatePaymentEligibility = (request) => {
  if (!request) {
    return "Custom Plan Request not found.";
  }

  if (request.negotiation?.status !== "Agreed") {
    return "Recruiter must accept the price offer first.";
  }

  if (request.invoice?.status !== "Generated") {
    return "Invoice must be generated before payment.";
  }

  if (
    !Number.isFinite(Number(request.invoice.totalAmount)) ||
    Number(request.invoice.totalAmount) <= 0
  ) {
    return "Valid invoice amount is required.";
  }

  if (request.payment?.status === "Paid") {
    return "Payment has already been completed.";
  }

  return null;
};

// ==========================================
// RECRUITER: CREATE RAZORPAY ORDER
// ==========================================

export const createCustomPlanPaymentOrder = async (req, res) => {
  try {
    if (req.user?.role !== "recruiter") {
      return res.status(403).json({
        success: false,
        message: "Only recruiters can create payment orders.",
      });
    }

    const { requestId } = req.params;

    if (!isValidRequestId(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Custom Plan Request ID.",
      });
    }

    const request = await getRecruiterRequest(
      requestId,
      req.user._id
    );

    const eligibilityError = validatePaymentEligibility(request);

    if (eligibilityError) {
      return res.status(400).json({
        success: false,
        message: eligibilityError,
      });
    }

    const { keyId, instance } = getRazorpayInstance();

    // Amount is taken from the backend-generated invoice.
    // Frontend is not allowed to decide the payment amount.
    const amountInPaise = Math.round(
      Number(request.invoice.totalAmount) * 100
    );

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice payment amount.",
      });
    }

    const order = await instance.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `cp_${request._id.toString().slice(-20)}_${Date.now()
        .toString()
        .slice(-10)}`,
      notes: {
        customPlanRequestId: request._id.toString(),
        companyId: request.company.toString(),
      },
    });

    request.payment.method = "Razorpay";
    request.payment.status = "Pending";
    request.payment.razorpayOrderId = order.id;
    request.payment.razorpayPaymentId = null;
    request.payment.razorpaySignature = null;
    request.payment.utrNumber = null;
    request.payment.paymentDate = null;
    request.payment.verifiedBy = null;
    request.payment.verifiedAt = null;

    await request.save();

    

    return res.status(201).json({
      success: true,
      message: "Razorpay order created successfully.",
      data: {
        keyId,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        invoiceNumber: request.invoice.invoiceNumber,
      },
    });
  } catch (error) {
    console.error("Create Custom Plan Payment Order Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Unable to create payment order.",
    });
  }
};

// ==========================================
// RECRUITER: VERIFY RAZORPAY PAYMENT
// ==========================================

export const verifyCustomPlanRazorpayPayment = async (req, res) => {
  try {
    if (req.user?.role !== "recruiter") {
      return res.status(403).json({
        success: false,
        message: "Only recruiters can verify their payments.",
      });
    }

    const { requestId } = req.params;

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    if (!isValidRequestId(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Custom Plan Request ID.",
      });
    }

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        success: false,
        message: "Razorpay payment details are incomplete.",
      });
    }

    const request = await getRecruiterRequest(
      requestId,
      req.user._id
    );

    const eligibilityError = validatePaymentEligibility(request);

    if (eligibilityError) {
      return res.status(400).json({
        success: false,
        message: eligibilityError,
      });
    }

    if (request.payment.method !== "Razorpay") {
      return res.status(400).json({
        success: false,
        message: "This request is not configured for Razorpay payment.",
      });
    }

    if (request.payment.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({
        success: false,
        message: "Razorpay order ID does not match.",
      });
    }

    const { keySecret, instance } = getRazorpayInstance();

    // Verify Razorpay signature.
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "utf8");
    const receivedBuffer = Buffer.from(razorpay_signature, "utf8");

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid Razorpay payment signature.",
      });
    }

    // Verify actual payment details directly with Razorpay.
    const payment = await instance.payments.fetch(
      razorpay_payment_id
    );

    const expectedAmount = Math.round(
      Number(request.invoice.totalAmount) * 100
    );

    if (
      payment.order_id !== razorpay_order_id ||
      payment.amount !== expectedAmount ||
      payment.currency !== "INR" ||
      payment.status !== "captured"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment verification failed. Payment details do not match.",
      });
    }

    // Prevent reuse of the same Razorpay payment for another request.
    const existingPayment = await CustomPlanRequest.findOne({
      "payment.razorpayPaymentId": razorpay_payment_id,
      _id: { $ne: request._id },
    });

    if (existingPayment) {
      return res.status(409).json({
        success: false,
        message: "This Razorpay payment has already been used.",
      });
    }

    request.payment.method = "Razorpay";
    request.payment.status = "Paid";
    request.payment.razorpayPaymentId = razorpay_payment_id;
    request.payment.razorpaySignature = razorpay_signature;
    request.payment.paymentDate = new Date(
      (payment.created_at || Math.floor(Date.now() / 1000)) * 1000
    );
    request.payment.verifiedBy = req.user._id;
    request.payment.verifiedAt = new Date();

    await request.save();

   const activation = await activateCustomPlanIfEligible(
  request._id,
  request.approval?.admin || null
);

return res.status(200).json({
  success: true,
  message: activation.activated
    ? "Payment verified and Custom Plan activated successfully."
    : "Custom Plan payment verified successfully. Waiting for Admin approval.",
  data: {
    requestId: request._id,
    paymentStatus: request.payment.status,
    paymentMethod: request.payment.method,
    paymentDate: request.payment.paymentDate,
    invoiceNumber: request.invoice.invoiceNumber,
    activation,
  },
});
  } catch (error) {
    console.error("Verify Custom Plan Razorpay Payment Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify Razorpay payment.",
    });
  }
};

// ==========================================
// RECRUITER: SUBMIT MANUAL PAYMENT DETAILS
// ==========================================

export const submitCustomPlanManualPayment = async (req, res) => {
  try {
    if (req.user?.role !== "recruiter") {
      return res.status(403).json({
        success: false,
        message: "Only recruiters can submit payment details.",
      });
    }

    const { requestId } = req.params;
    const { method, utrNumber } = req.body;

    if (!isValidRequestId(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Custom Plan Request ID.",
      });
    }

    if (!["Bank Transfer", "UPI"].includes(method)) {
      return res.status(400).json({
        success: false,
        message: "Payment method must be Bank Transfer or UPI.",
      });
    }

    if (
      typeof utrNumber !== "string" ||
      utrNumber.trim().length < 6 ||
      utrNumber.trim().length > 40
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid UTR or transaction reference number.",
      });
    }

    const request = await getRecruiterRequest(
      requestId,
      req.user._id
    );

    const eligibilityError = validatePaymentEligibility(request);

    if (eligibilityError) {
      return res.status(400).json({
        success: false,
        message: eligibilityError,
      });
    }

    const normalizedUtr = utrNumber.trim();

    // Prevent the same UTR from being submitted for another request.
    const existingUtr = await CustomPlanRequest.findOne({
      "payment.utrNumber": normalizedUtr,
      _id: { $ne: request._id },
    });

    if (existingUtr) {
      return res.status(409).json({
        success: false,
        message: "This transaction reference has already been submitted.",
      });
    }

    request.payment.method = method;
    request.payment.status = "Under Verification";
    request.payment.utrNumber = normalizedUtr;
    request.payment.razorpayOrderId = null;
    request.payment.razorpayPaymentId = null;
    request.payment.razorpaySignature = null;
    request.payment.paymentDate = null;
    request.payment.verifiedBy = null;
    request.payment.verifiedAt = null;

    await request.save();

    return res.status(200).json({
      success: true,
      message: "Payment details submitted. Admin will verify your transaction.",
      data: {
        requestId: request._id,
        paymentMethod: request.payment.method,
        paymentStatus: request.payment.status,
        utrNumber: request.payment.utrNumber,
      },
    });
  } catch (error) {
    console.error("Submit Custom Plan Manual Payment Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit manual payment details.",
    });
  }
};

// ==========================================
// ADMIN: VERIFY MANUAL PAYMENT
// ==========================================

export const verifyCustomPlanManualPayment = async (req, res) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admins can verify manual payments.",
      });
    }

    const { requestId } = req.params;
    const { status } = req.body;

    if (!isValidRequestId(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Custom Plan Request ID.",
      });
    }

    if (!["Paid", "Failed"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Paid or Failed.",
      });
    }

    const request = await CustomPlanRequest.findById(requestId);

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Custom Plan Request not found.",
      });
    }

    if (request.payment.status !== "Under Verification") {
      return res.status(400).json({
        success: false,
        message: "This payment is not waiting for manual verification.",
      });
    }

    if (!["Bank Transfer", "UPI"].includes(request.payment.method)) {
      return res.status(400).json({
        success: false,
        message: "Only Bank Transfer or UPI payments can be manually verified.",
      });
    }

    if (!request.payment.utrNumber) {
      return res.status(400).json({
        success: false,
        message: "Transaction reference number is missing.",
      });
    }

    // Admin must verify the UTR against the actual bank/UPI statement
    // before submitting status as Paid.
    request.payment.status = status;
    request.payment.verifiedBy = req.user._id;
    request.payment.verifiedAt = new Date();

    if (status === "Paid") {
      request.payment.paymentDate = new Date();
    } else {
      request.payment.paymentDate = null;
    }

    await request.save();

    const activation =
  status === "Paid"
    ? await activateCustomPlanIfEligible(
        request._id,
        req.user._id
      )
    : {
        activated: false,
        message: "Payment was not marked as Paid.",
      };

    return res.status(200).json({
      success: true,
      message:
        status === "Paid"
          ? "Manual payment verified successfully."
          : "Manual payment marked as failed.",
      data: {
        requestId: request._id,
        paymentMethod: request.payment.method,
        paymentStatus: request.payment.status,
        utrNumber: request.payment.utrNumber,
        verifiedAt: request.payment.verifiedAt,
        activation,
      },
    });
  } catch (error) {
    console.error("Verify Custom Plan Manual Payment Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify manual payment.",
    });
  }
};
