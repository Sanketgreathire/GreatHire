
import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";

import {
  validateCustomPlanRequest,
} from "../middlewares/customPlanRequestValidator.js";

import {
  submitCustomPlanRequest,
  getMyCustomPlanRequests,
  getMyCustomPlanRequestById,
  getAllCustomPlanRequests,
  getAdminCustomPlanRequestById,
  sendCustomPlanOffer,
acceptCustomPlanOffer,
rejectCustomPlanOffer,
generateAdminCustomPlanInvoice,
downloadCustomPlanInvoice,
} from "../controllers/customPlanRequest.controller.js";


import {
  createCustomPlanPaymentOrder,
  verifyCustomPlanRazorpayPayment,
  submitCustomPlanManualPayment,
  verifyCustomPlanManualPayment,
} from "../controllers/customPlanPayment.controller.js";

import {
  approveCustomPlanRequest,
  rejectCustomPlanRequest,
} from "../controllers/customPlanApproval.controller.js";

const router = express.Router();

// Recruiter: Submit custom plan request
router.post(
  "/recruiter",
  isAuthenticated,
  validateCustomPlanRequest,
  submitCustomPlanRequest
);

// Recruiter: Get my requests
router.get(
  "/recruiter/my-requests",
  isAuthenticated,
  getMyCustomPlanRequests
);

// Recruiter: Get specific request details
router.get(
  "/recruiter/my-requests/:requestId",
  isAuthenticated,
  getMyCustomPlanRequestById
);

// Admin: Get all requests
router.get(
  "/admin",
  isAuthenticated,
  getAllCustomPlanRequests
);

// Admin: Get specific request details
router.get(
  "/admin/:requestId",
  isAuthenticated,
  getAdminCustomPlanRequestById
);

// Admin negotiation
router.post(
  "/admin/:requestId/offers",
  isAuthenticated,
  sendCustomPlanOffer
);

// Recruiter negotiation
router.post(
  "/recruiter/my-requests/:requestId/accept-offer",
  isAuthenticated,
  acceptCustomPlanOffer
);

router.post(
  "/recruiter/my-requests/:requestId/reject-offer",
  isAuthenticated,
  rejectCustomPlanOffer
);

router.post(
  "/admin/:requestId/generate-invoice",
  isAuthenticated,
  generateAdminCustomPlanInvoice
);

router.get(
  "/:requestId/invoice/download",
  isAuthenticated,
  downloadCustomPlanInvoice
);



// PHASE 6: CUSTOM PLAN PAYMENTS

// Recruiter - Razorpay
router.post(
  "/:requestId/payment/create-order",
  isAuthenticated,
  createCustomPlanPaymentOrder
);

router.post(
  "/:requestId/payment/verify",
  isAuthenticated,
  verifyCustomPlanRazorpayPayment
);

// Recruiter - Bank Transfer / UPI
router.post(
  "/:requestId/payment/manual",
  isAuthenticated,
  submitCustomPlanManualPayment
);

// Admin - Verify manual payment
router.post(
  "/admin/:requestId/payment/verify-manual",
  isAuthenticated,
  verifyCustomPlanManualPayment
);


// Admin Custom Plan Approval / Rejection
router.post(
  "/admin/:requestId/approve",
  isAuthenticated,
  approveCustomPlanRequest
);

router.post(
  "/admin/:requestId/reject",
  isAuthenticated,
  rejectCustomPlanRequest
);
export default router;
