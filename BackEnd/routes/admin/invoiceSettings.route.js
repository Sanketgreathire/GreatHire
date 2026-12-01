
import express from "express";
import isAuthenticated from "../../middlewares/isAuthenticated.js";

import {
  getInvoiceSettings,
  saveInvoiceSettings,
} from "../../controllers/admin/invoiceSettings.controller.js";

const router = express.Router();

router.get("/", isAuthenticated, getInvoiceSettings);
router.put("/", isAuthenticated, saveInvoiceSettings);

export default router;
