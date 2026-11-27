
import express from "express";
import { createJobFromGoogleSheets } from "../controllers/googleSheetsJob.controller.js";
import verifySheetsApiKey from "../middlewares/verifySheetsApiKey.js";

const router = express.Router();

router.post("/submit", verifySheetsApiKey, createJobFromGoogleSheets);

export default router;
