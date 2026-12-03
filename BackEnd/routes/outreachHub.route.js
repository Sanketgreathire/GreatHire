import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import {
  sendUnifiedMessage,
  getCandidatesList,
  getOutreachHistory,
  getTemplates,
  createTemplate,
  deleteTemplate,
} from "../controllers/outreachHub.controller.js";

const router = express.Router();

router.get("/candidates", isAuthenticated, getCandidatesList);
router.post("/send", isAuthenticated, sendUnifiedMessage);
router.get("/history", isAuthenticated, getOutreachHistory);
router.get("/history/:candidateId", isAuthenticated, getOutreachHistory);
router.get("/templates", isAuthenticated, getTemplates);
router.post("/templates", isAuthenticated, createTemplate);
router.delete("/templates/:id", isAuthenticated, deleteTemplate);

export default router;
