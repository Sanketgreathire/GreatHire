import express from "express";
import { Company } from "../models/company.model.js";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import isRecruiterWithCompany from "../middlewares/isRecruiterWithCompany.js";
import {
  sendUnifiedMessage,
  getCandidatesList,
  getOutreachHistory,
  getTemplates,
  createTemplate,
  deleteTemplate,
} from "../controllers/outreachHub.controller.js";

const router = express.Router();

const requireCompanyMembership = async (req, res, next) => {
  try {
    if (req.user?.role !== "recruiter") {
      return res.status(403).json({
        success: false,
        message: "Recruiters only",
      });
    }

    const company = await Company.exists({ "userId.user": req.id });
    if (!company) {
      return res.status(403).json({
        success: false,
        message: "You must belong to a company to access outreach",
      });
    }

    return next();
  } catch (error) {
    console.error("Error verifying outreach company membership:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to verify company access",
    });
  }
};

router.use(isAuthenticated, isRecruiterWithCompany, requireCompanyMembership);

router.get("/candidates", getCandidatesList);
router.post("/send", sendUnifiedMessage);
router.get("/history", getOutreachHistory);
router.get("/history/:candidateId", getOutreachHistory);
router.get("/templates", getTemplates);
router.post("/templates", createTemplate);
router.delete("/templates/:id", deleteTemplate);

export default router;
