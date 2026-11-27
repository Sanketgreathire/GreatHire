
import Job from "../models/job.model.js";
import { Company } from "../models/company.model.js";
import { Recruiter } from "../models/recruiter.model.js";

const splitLines = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value !== "string") return [];

  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
};

const splitSkills = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value !== "string") return [];

  return value.split(",").map((item) => item.trim()).filter(Boolean);
};

export const createJobFromGoogleSheets = async (req, res) => {
  try {
    const {
      companyEmail,
      submissionId,
      companyName,
      urgentHiring,
      title,
      details,
      skills,
      qualifications,
      benefits,
      responsibilities,
      experience,
      salary,
      salaryType,
      jobType,
      workPlaceFlexibility,
      location,
      numberOfOpening,
      respondTime,
      duration,
      shift,
      anyAmount,
      questions,
    } = req.body || {};

    const requiredFields = {
      companyEmail,
      title,
      details,
      experience,
      salary,
      jobType,
      workPlaceFlexibility,
      location,
      numberOfOpening,
      respondTime,
      duration,
    };

    if (!submissionId || !String(submissionId).trim()) {
      return res.status(400).json({
        success: false,
        message: "Google Sheets Submission ID is required.",
      });
    }

    const missingFields = Object.entries(requiredFields)
      .filter(
        ([, value]) =>
          value === undefined ||
          value === null ||
          String(value).trim() === ""
      )
      .map(([key]) => key);

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required fields are missing.",
        missingFields,
      });
    }

    if (String(details).trim().length < 20) {
      return res.status(400).json({
        success: false,
        message: "Job description must contain at least 20 characters.",
      });
    }

    const normalizedSubmissionId = String(submissionId).trim();

    const existingJob = await Job.findOne({
      googleSheetsSubmissionId: normalizedSubmissionId,
    });

    if (existingJob) {
      return res.status(200).json({
        success: true,
        message: "This job was already submitted.",
        jobId: existingJob._id,
        alreadyExists: true,
      });
    }

    const normalizedEmail = String(companyEmail).trim().toLowerCase();

    const company = await Company.findOne({
      email: normalizedEmail,
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        message: "No GreatHire company found with this email address.",
      });
    }

    const recruiter = await Recruiter.findOne({
      "emailId.email": String(company.adminEmail).trim().toLowerCase(),
    });

    if (!recruiter) {
      return res.status(400).json({
        success: false,
        message: "No recruiter found with this company's admin email.",
      });
    }

    const finalCompanyName = String(
      companyName || company.companyName || ""
    ).trim();

    if (!finalCompanyName) {
      return res.status(400).json({
        success: false,
        message: "Company name is missing.",
      });
    }

    const jobStatus = company.isActive ? "active" : "pending";

    const newJob = new Job({
      googleSheetsSubmissionId: normalizedSubmissionId,

      jobDetails: {
        companyName: finalCompanyName,
        urgentHiring: String(urgentHiring || "No").trim(),
        title: String(title).trim(),
        details: String(details).trim(),
        skills: splitSkills(skills),
        qualifications: splitLines(qualifications),
        benefits: splitLines(benefits),
        responsibilities: splitLines(responsibilities),
        experience: String(experience).trim(),
        salary: String(salary).trim(),
        salaryType: String(salaryType || "").toLowerCase().includes("month")
          ? "per month"
          : "per year",
        jobType: String(jobType).trim(),
        workPlaceFlexibility: String(workPlaceFlexibility).trim(),
        location: String(location).trim(),
        numberOfOpening: String(numberOfOpening).trim(),
        respondTime: String(respondTime).trim(),
        duration: String(duration).trim(),
        shift: String(shift || "").trim(),
        anyAmount: String(anyAmount || "No").trim(),
        isActive: company.isActive,
        status: jobStatus,
      },

      questions: Array.isArray(questions)
        ? questions.filter(
            (q) => typeof q === "string" && q.trim()
          )
        : [],

      created_by: recruiter._id,
      company: company._id,
    });

    await newJob.save();

    return res.status(201).json({
      success: true,
      message: "Job submitted to GreatHire successfully.",
      jobId: newJob._id,
      jobStatus,
    });
  } catch (error) {
    console.error("Google Sheets job submission error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit job to GreatHire.",
      error: error.message,
    });
  }
};
