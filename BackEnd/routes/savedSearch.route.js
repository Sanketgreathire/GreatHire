import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import {
  createSavedSearch,
  getMySavedSearches,
  updateSavedSearch,
  deleteSavedSearch,
  checkMatchingJobs,
} from "../controllers/savedSearch.controller.js";

const router = express.Router();

router.post("/", isAuthenticated, createSavedSearch);
router.get("/", isAuthenticated, getMySavedSearches);
router.put("/:id", isAuthenticated, updateSavedSearch);
router.delete("/:id", isAuthenticated, deleteSavedSearch);
router.post("/:id/check", isAuthenticated, checkMatchingJobs);

export default router;
