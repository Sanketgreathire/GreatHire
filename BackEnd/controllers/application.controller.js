import fs from "fs";                         
import path from "path";                     
import axios from "axios";                  

import { notifyApplicationWhatsApp, sendWhatsAppStatusUpdate } from "../utils/whatsapp.js";
import { User } from "../models/user.model.js";
import { calculateMatchScore } from "../services/resumeMatch.service.js";
import { Job } from "../models/job.model.js";
import { Application } from "../models/application.model.js";
import StageHistory from "../models/stageHistory.model.js";
import Notification from "../models/notification.model.js";
import getDataUri from "../utils/dataUri.js";
import cloudinary from "../utils/cloudinary.js";
import { validationResult } from "express-validator";
import notificationService from "../utils/notificationService.js";
import { autoRejectOldApplications } from "../utils/autoRejectApplications.js";
import { screenApplicationAfterCreate } from "./job.controller.js";
import {
  transitionStage,
  getStageHistory,
  getCandidateAging,
  LEGACY_STATUS_TO_STAGE,
} from "../services/workflow.service.js";
import {
  applyApplicationTransition,
  scoreApplication as screeningEngineScoreApplication,  
} from "../services/screeningEngine.js";

// Only these 4 statuses are valid
export const VALID_STATUSES = [
  "Pending",
  "Interview Schedule",
  "Shortlisted",
  "Rejected",
];

// Apply to a particular job
export const applyJob = async (req, res) => {
  try {
    const userId = req.id;
    const {
      fullname,
      email,
      number,
      city,
      state,
      country,
      coverLetter,
      experience,
      jobTitle,
      company,
      jobId,
      answers,
    } = req.body;
    const resume = req.files?.resume;

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const job = await Job.findById(jobId).populate("company");
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    if (!job.jobDetails.isActive) {
      return res
        .status(400)
        .json({ success: false, message: "This job is not active" });
    }

    if (fullname && fullname !== user.fullname) user.fullname = fullname;
    if (email && email !== user.emailId.email) {
      user.emailId.email = email;
      user.emailId.isVerified = false;
    }
    if (number && number !== user.phoneNumber.number) {
      user.phoneNumber.number = number;
      user.phoneNumber.isVerified = false;
    }
    if (city && city !== user.address.city) user.address.city = city;
    if (state && state !== user.address.state) user.address.state = state;
    if (country && country !== user.address.country) user.address.country = country;

    user.profile = user.profile || {};
    user.profile.experience = user.profile.experience || {};

    user.profile.coverLetter = coverLetter;
    user.profile.experience.experienceDetails = experience;
    user.profile.experience.jobProfile = jobTitle;
    user.profile.experience.companyName = company;

    // Upload resume if provided
    if (resume && resume.length > 0) {
      await new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          { resource_type: "raw" },
          (error, result) => {
            if (error) reject(error);
            else {
              user.profile.resume = result.secure_url;
              user.profile.resumeOriginalName = resume[0].originalname;
              resolve();
            }
          }
        );
        uploadStream.end(resume[0].buffer);
      });
    }

    const updateUser = await user.save();

    // ========== DUPLICATE APPLICATION CHECK ==========
    const existingApplication = await Application.findOne({
      job: jobId,
      applicant: userId,
    });

    if (existingApplication) {
      return res.status(400).json({
        message: "You have already applied for this job",
        success: false,
      });
    }

    // Create a New application & its always starts as "Pending"
    const newApplication = new Application({
      job: jobId,
      applicant: userId,
      applicantName: user.fullname || "Unknown",
      applicantEmail: user.emailId?.email || "noemail@example.com",
      applicantPhone: user.phoneNumber?.number || "",
      applicantProfile: user.profile || {},
      resume: user.profile?.resume || "",
      answers: Array.isArray(answers) ? answers : [],
      status: "Pending",
      autoApplied: false,
    });

    await newApplication.save();

    // ========== AI MATCH SCORE CALCULATION ==========
    try {
      // 1. Build text from Profile Data (NOT the PDF URL)
      const experiences =
        user.profile?.experiences
          ?.map((exp) => exp.experienceDetails || "")
          .filter(Boolean)
          .join("\n") || "";

      const combinedResumeText = `
        PROFILE BIO:
        ${user.profile?.bio || ""}
        
        COVER LETTER:
        ${user.profile?.coverLetter || ""}
        
        WORK EXPERIENCE:
        ${experiences}
        
        PLATFORM PROFILE SKILLS:
        ${(user.profile?.skills || []).join(", ")}
      `.trim();

      // 2. Calculate score using the combined text
      const matchData = await calculateMatchScore(
        combinedResumeText,
        job.jobDetails.title,
        job.jobDetails.details,
        job.jobDetails.skills || []
      );

      console.log("✅ MATCH SCORE CALCULATED:", matchData.matchScore);

      // 3. Save match score at Application root level
      newApplication.matchScore = matchData.matchScore;
      newApplication.matchPercentage = matchData.matchScore;

      // 4. Save matched/missing skills inside aiInterview
      newApplication.aiInterview = {
        ...newApplication.aiInterview,
        skillsMatched: matchData.skillsMatched || [],
        missingSkills: matchData.missingSkills || [],
      };

      await newApplication.save();

      console.log("✅ Match Score Saved:", matchData.matchScore);
    } catch (error) {
      console.log("❌ Match Score Error:", error.message);
    }

    // Push application into job
    await Job.findByIdAndUpdate(jobId, { $push: { application: newApplication._id } });

    notifyApplicationWhatsApp({ applicant: user, job });

    // Create notifications using the notification service
    await notificationService.notifyApplicationSubmitted({
      applicantId: userId,
      jobId: jobId,
      jobTitle: job.jobDetails.title,
      companyName: job.jobDetails.companyName,
      recruiterId: job.created_by,
      applicationId: newApplication._id,
    });

    // WhatsApp: "application sent" to the jobseeker + "new applicant" to the recruiter.
    notifyApplicationWhatsApp({ applicant: user, job, applicationDate: newApplication?.createdAt || new Date() });
    
    // Run screening engine
    await screenApplicationAfterCreate(newApplication, user, job);

    res.status(201).json({
      success: true,
      message: "Applied successfully",
      user: updateUser,
      newApplication,
    });
  } catch (err) {
    console.error("Error applying for job:", err);
    return res.status(500).json({ message: "Internal server error", error: err.message });
  }
};

// Get applied jobs for a single user
export const getAppliedJobs = async (req, res) => {
  try {
    const userId = req.id;
    const application = await Application.find({ applicant: userId })
      .sort({ createdAt: -1 })
      .populate({
        path: "job",
        populate: { path: "company" },
      });

    if (!application) {
      return res.status(404).json({ message: "No applications.", success: false });
    }
    return res.status(200).json({ application, success: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Internal server error", error: error.message });
  }
};

// Return applicants of a job to recruiter or admin
export const getApplicants = async (req, res) => {
  try {
    const jobId = req.params.id;

    // Get the job to check company plan
    const job = await Job.findById(jobId).populate("company");

    if (!job) {
  return res.status(404).json({
    success: false,
    message: "Job not found",
  });
}

if (job.created_by.toString() !== req.id.toString()) {
  return res.status(403).json({
    success: false,
    message: "You are not authorized to view applicants for this job",
  });
}

    const companyPlan = job?.company?.plan || "FREE";
    const isFreePlan = companyPlan === "FREE";

    const rawApplicants = await Application.find({ job: jobId })
      .populate({
        path: "applicant",
        select: "fullname emailId phoneNumber profile address isProfileBoosted",
      })
      .select( "applicant status answers createdAt screeningStatus matchScore matchPercentage aiInterview")
      .sort({ createdAt: -1 })
      .limit(isFreePlan ? 30 : 0); // 0 = no limit for paid plans

    // Boosted candidates float to top, order preserved within each group
    const applicants = [
      ...rawApplicants.filter((a) => a.applicant?.isProfileBoosted),
      ...rawApplicants.filter((a) => !a.applicant?.isProfileBoosted),
    ];

    return res.status(200).json({ success: true, applicants });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Server error", error: error.message });
  }
};

// Get individual application details for recruiter
export const getApplicationDetails = async (req, res) => {
  try {
    const { jobId, candidateId } = req.params;

    const job = await Job.findById(jobId);

if (!job) {
  return res.status(404).json({
    success: false,
    message: "Job not found",
  });
}

if (job.created_by.toString() !== req.id.toString()) {
  return res.status(403).json({
    success: false,
    message: "You are not authorized to view this application",
  });
}


    const application = await Application.findOne({
      job: jobId,
      applicant: candidateId,
    })
      .populate({
        path: "applicant",
        select: "fullname emailId phoneNumber profile address",
      })
      .populate({
        path: "job",
        select: "jobDetails",
      });

    if (!application) {
      return res.status(404).json({ message: "Application not found.", success: false });
    }

    // Format candidate data for frontend
    const candidateData = {
      name: application.applicant.fullname,
      email: application.applicant.emailId?.email,
      phone: application.applicant.phoneNumber?.number,
      experience: application.applicant.profile?.experience?.experienceDetails,
      skills: application.applicant.profile?.skills || [],
      resumeUrl: application.applicant.profile?.resume,
      status: application.status,
      appliedAt: application.createdAt,
    };

    return res.status(200).json({ success: true, data: candidateData });
  } catch (error) {
    console.error("Error fetching application details:", error);
    return res.status(500).json({ message: "Internal server error", error: error.message });
  }
};


export const scoreApplicant = async (req, res) => {
  try {
    const application = await Application.findById(req.params.id).populate("job");

    if (!application || !application.job) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    if (application.job.created_by?.toString() !== req.id?.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to score this application",
      });
    }

    // 👇 USE THE NEW ALIAS HERE
    const result = await screeningEngineScoreApplication(application._id, req.id);

    return res.status(200).json({
      success: true,
      result: { score: result.score, breakdown: result.breakdown },
      application: result.application,
    });
  } catch (error) {
    console.error("Error scoring application:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to score application",
    });
  }
};

// Recruiter updates the status of an application of user
export const updateStatus = async (req, res) => {
  try {
    // Trim whitespace to avoid any accidental space issues
    const status = req.body.status?.trim();
    const applicationId = req.params.id;

    if (!status) {
      return res
        .status(400)
        .json({ message: "Status is required.", success: false });
    }

    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `Invalid status. Valid values: ${VALID_STATUSES.join(", ")}`,
        success: false,
      });
    }

    const application = await Application.findById(applicationId).populate(
      "applicant job"
    );
    if (!application) {
      return res
        .status(404)
        .json({ message: "Application not found.", success: false });
    }

    const jobOwnerId = application.job?.created_by;

if (!jobOwnerId || jobOwnerId.toString() !== req.id.toString()) {
  return res.status(403).json({
    message: "You are not authorized to update this application.",
    success: false,
  });
}

    const previousStatus = application.status;
    application.status = status;
    await application.save();

    // ✅ Send notification to applicant about status change
    await notificationService.notifyApplicationStatusChanged({
      applicantId: application.applicant._id,
      jobId: application.job._id,
      jobTitle: application.job.jobDetails.title,
      companyName: application.job.jobDetails.companyName,
      status: status,
      previousStatus: previousStatus,
      recruiterId: req.id,
    });



    // WhatsApp: notify the jobseeker only when the status actually changes and they have opted in. Not awaited.
    if (previousStatus !== status && application.applicant?.whatsappOptIn) {
      sendWhatsAppStatusUpdate({
        phone: application.applicant.phoneNumber?.number,
        name: application.applicant.fullname,
        jobTitle: application.job?.jobDetails?.title,
        companyName: application.job?.jobDetails?.companyName,
        status,
      });
    }


    return res.status(200).json({ message: "Status updated successfully.", success: true });
  } catch (error) {
    console.error("Error updating application status:", error);
    return res.status(500).json({ message: "Internal server error", error: error.message });
  }
};


export const transitionApplication = async (req, res) => {
  try {
    const applicationId = req.params.id;
    const decision = req.body?.decision ?? req.body?.status;
    const score = req.body?.score ?? req.body?.matchScore ?? null;

    if (!applicationId) {
      return res.status(400).json({
        success: false,
        message: "Application ID is required",
      });
    }

    if (!decision) {
      return res.status(400).json({
        success: false,
        message: "Decision is required",
      });
    }

    if (!VALID_STATUSES.includes(decision)) {
      return res.status(400).json({
        success: false,
        message: `Invalid decision. Valid values: ${VALID_STATUSES.join(", ")}`,
      });
    }

    const application = await Application.findById(applicationId)
      .populate("applicant")
      .populate("job");

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    await applyApplicationTransition({
      application,
      decision,
      score,
      changedBy: req.id,
      notify: true,
    });



    return res.status(200).json({
      success: true,
      message: "Application transitioned successfully",
      application,
    });
  } catch (error) {
    console.error("Error transitioning application:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to transition application",
      error: error.message,
    });
  }
};



export const getApplicationHistory = async (req, res) => {
  try {
    const applicationId = req.params.id;

    if (!applicationId) {
      return res.status(400).json({
        success: false,
        message: "Application ID is required",
      });
    }

    const application = await Application.findById(applicationId)
      .select("applicant job")
      .populate("job", "created_by");

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    const isAdmin =
      req.user?.role === "admin" || req.user?.role === "Owner";
    const isApplicant = application.applicant?.toString() === req.id?.toString();
    const isJobOwner =
      application.job?.created_by?.toString() === req.id?.toString();
    if (!isAdmin && !isApplicant && !isJobOwner) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this application history",
      });
    }

    const history = await StageHistory.find({
      application: applicationId,
    })
      .populate("changedBy", "fullname emailId")
      .sort({ changedAt: 1 });

    return res.status(200).json({
      success: true,
      applicationId,
      history,
    });
  } catch (error) {
    console.error("Error fetching application history:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch application history",
      error: error.message,
    });
  }
};

const DEFAULT_PIPELINE_STAGES = [
  { key: "Application", label: "Applied", color: "#eab308", order: 0 },
  { key: "Screening", label: "Screening", color: "#3b82f6", order: 1 },
  { key: "Shortlisted", label: "Shortlisted", color: "#10b981", order: 2 },
  { key: "Interview", label: "Interview", color: "#8b5cf6", order: 3 },
  { key: "Selected", label: "Offer", color: "#06b6d4", order: 4 },
  { key: "Joined", label: "Hired", color: "#22c55e", order: 5 },
  { key: "Rejected", label: "Rejected", color: "#ef4444", order: 6 },
];

export const movePipelineStage = async (req, res) => {
  try {
    const applicationId = req.params.id;
    const { stage } = req.body;

    if (!stage || typeof stage !== "string") {
      return res.status(400).json({
        success: false,
        message: "Target stage is required",
      });
    }

    const existing = await Application.findById(applicationId).populate("job");
    if (!existing || !existing.job) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    if (existing.job.created_by?.toString() !== req.id?.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this application",
      });
    }

    const jobStages =
      Array.isArray(existing.job.pipelineStages) && existing.job.pipelineStages.length > 0
        ? existing.job.pipelineStages.map((s) => s.key)
        : DEFAULT_PIPELINE_STAGES.map((s) => s.key);

    const allowedStages = Array.from(new Set([...jobStages, "Application", "Screening", "Shortlisted", "Interview", "Selected", "Joined", "Rejected", "Closed"]));

    const { application, historyEntry } = await transitionStage(
      applicationId,
      stage.trim(),
      req.id,
      allowedStages
    );

    return res.status(200).json({
      success: true,
      message: "Candidate stage updated",
      application,
      historyEntry,
    });
  } catch (error) {
    console.error("Error moving pipeline stage:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to update candidate stage",
    });
  }
};

export const getJobPipeline = async (req, res) => {
  try {
    const { jobId } = req.params;
    const job = await Job.findById(jobId).select("pipelineStages created_by");
    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found" });
    }

    const stages =
      Array.isArray(job.pipelineStages) && job.pipelineStages.length > 0
        ? [...job.pipelineStages].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        : DEFAULT_PIPELINE_STAGES;

    return res.status(200).json({ success: true, stages });
  } catch (error) {
    console.error("Error fetching job pipeline:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch job pipeline" });
  }
};

export const updateJobPipeline = async (req, res) => {
  try {
    const { jobId } = req.params;
    const { stages } = req.body;

    if (!Array.isArray(stages) || stages.length === 0) {
      return res.status(400).json({
        success: false,
        message: "stages must be a non-empty array",
      });
    }

    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found" });
    }

    if (job.created_by?.toString() !== req.id?.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to configure this job's pipeline",
      });
    }

    const sanitized = stages
      .filter((s) => s && typeof s.label === "string" && s.label.trim())
      .map((s, idx) => ({
        key: (s.key && String(s.key).trim()) || s.label.trim(),
        label: s.label.trim(),
        color: s.color || "#6366f1",
        order: idx,
      }));

    if (sanitized.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one valid stage is required",
      });
    }

    job.pipelineStages = sanitized;
    await job.save();

    return res.status(200).json({
      success: true,
      message: "Pipeline stages updated",
      stages: job.pipelineStages,
    });
  } catch (error) {
    console.error("Error updating job pipeline:", error);
    return res.status(500).json({ success: false, message: "Failed to update job pipeline" });
  }
};

// Manual trigger for auto-rejecting old applications (Admin/Testing only)
export const triggerAutoReject = async (req, res) => {
  try {
    await autoRejectOldApplications();
    return res.status(200).json({ 
      success: true, 
      message: "Auto-reject process completed successfully" 
    });
  } catch (error) {
    console.error("Error triggering auto-reject:", error);
    return res.status(500).json({ 
      success: false, 
      message: "Error triggering auto-reject", 
      error: error.message 
    });
  }
};

// Bulk apply to multiple jobs
export const bulkApplyJobs = async (req, res) => {
  try {
    const userId = req.id;
    let { jobIds, answersMap } = req.body;

    // answersMap may arrive as a JSON string if sent via FormData
    if (typeof answersMap === "string") {
      try { answersMap = JSON.parse(answersMap); } catch { answersMap = {}; }
    }
    if (!answersMap || typeof answersMap !== "object") answersMap = {};

    if (!Array.isArray(jobIds) || jobIds.length === 0) {
      return res.status(400).json({ success: false, message: "jobIds array is required" });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const applied = [];
    const skipped = [];

    for (const jobId of jobIds) {
      try {
        // Validate ObjectId before querying
        if (!jobId || !jobId.match(/^[a-fA-F0-9]{24}$/)) { skipped.push(jobId); continue; }

        const job = await Job.findById(jobId);
        if (!job || !job.jobDetails?.isActive) { skipped.push(jobId); continue; }

        // Skip jobs with unanswered questions (answersMap[jobId] must exist and be a non-empty array)
        if (job.questions?.length > 0 && (!answersMap[jobId] || !Array.isArray(answersMap[jobId]) || answersMap[jobId].length === 0)) { skipped.push(jobId); continue; }

        const existing = await Application.findOne({ job: jobId, applicant: userId });
        if (existing) { skipped.push(jobId); continue; }

        const newApplication = new Application({
          job: jobId,
          applicant: userId,
          applicantName: user.fullname || "Unknown",
          applicantEmail: user.emailId?.email || "noemail@example.com",
          applicantPhone: user.phoneNumber?.number || "",
          applicantProfile: user.profile || {},
          resume: user.profile?.resume || "",
          answers: Array.isArray(answersMap[jobId]) ? answersMap[jobId] : [],
          status: "Pending",
          autoApplied: false,
        });

        await newApplication.save();
        await Job.findByIdAndUpdate(jobId, { $push: { application: newApplication._id } });

        // Notification errors must not crash the loop
        try {
          await notificationService.notifyApplicationSubmitted({
            applicantId: userId,
            jobId,
            jobTitle: job.jobDetails.title,
            companyName: job.jobDetails.companyName,
            recruiterId: job.created_by,
            applicationId: newApplication._id,
          });
        } catch (notifErr) {
          console.error("Notification error for jobId", jobId, notifErr.message);
        }

        await screenApplicationAfterCreate(newApplication, user, job);

        applied.push(jobId);
      } catch (jobErr) {
        console.error("Error processing jobId", jobId, jobErr.message);
        skipped.push(jobId);
      }
    }

    return res.status(201).json({ success: true, applied, skipped });
  } catch (err) {
    console.error("Error in bulk apply:", err);
    return res.status(500).json({ success: false, message: "Internal server error", error: err.message });
  }
};

// Delete an application by ID
export const deleteApplication = async (req, res) => {
  try {
    const applicationId = req.params.id;

    const application = await Application.findById(applicationId);

    if (!application) {
      return res.status(404).json({ message: "Application not found.", success: false });
    }

    const user = await User.findById(req.id);

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
        success: false,
      });
    }

    const isAdminUser =
      user.role === "admin" || user.role === "Owner";

    const isApplicant =
      application.applicant.toString() === req.id.toString();

    if (!isAdminUser && !isApplicant) {
      return res.status(403).json({
        message: "You are not authorized to delete this application.",
        success: false,
      });
    }

    // Remove application from the job's application array
    await Job.findByIdAndUpdate(application.job, {
      $pull: { application: applicationId },
    });

    // Delete the application
    await Application.findByIdAndDelete(applicationId);

    return res.status(200).json({ message: "Application deleted successfully.", success: true });
  } catch (error) {
    console.error("Error deleting application:", error);
    return res.status(500).json({ message: "Internal server error", error: error.message });
  }
};

// Get all applications (for admin)
export const getAllApplications = async (req, res) => {
  try {
    const applications = await Application.find()
      .populate({
        path: "applicant",
        select: "fullname emailId phoneNumber profile",
      })
      .populate({
        path: "job",
        populate: { path: "company" },
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, applications });
  } catch (error) {
    console.error("Error fetching all applications:", error);
    return res.status(500).json({ message: "Internal server error", error: error.message });
  }
};

const getResumeContentType = (fileName = "") => {
  const ext = path.extname(fileName).toLowerCase();
  const types = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };
  return types[ext] || "application/octet-stream";
};

// ===== Download resume with proper content-type headers =====
export const downloadResume = async (req, res) => {
  try {
    const { applicationId } = req.params;

    const application = await Application.findById(applicationId)
      .populate("applicant", "profile.resume profile.resumeOriginalName");

    if (!application) {
      return res.status(404).json({ message: "Application not found" });
    }

    const resumeUrl = application.applicant?.profile?.resume;
    const originalName =
      application.applicant?.profile?.resumeOriginalName || "resume.pdf";

      const disposition = req.query.view === "true" ? "inline" : "attachment";
const contentType = getResumeContentType(originalName);

    if (!resumeUrl) {
      return res.status(404).json({ message: "Resume not uploaded" });
    }

    // Case 1: Local file on server
    if (resumeUrl.startsWith("/")) {
      const filePath = path.join(process.cwd(), resumeUrl);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ message: "File not found" });
      }
res.setHeader("Content-Type", contentType);
res.setHeader("Content-Disposition", `${disposition}; filename="${originalName}"`);
      return fs.createReadStream(filePath).pipe(res);
    }

    // Case 2: Cloudinary URL — fetch binary + stream with correct headers
    const response = await axios.get(resumeUrl, {
      responseType: "arraybuffer",
    });

    res.setHeader("Content-Type", contentType);
res.setHeader("Content-Disposition", `${disposition}; filename="${originalName}"`);
    return res.send(Buffer.from(response.data));
  } catch (error) {
    console.error("Resume download error:", error.message);
    return res.status(500).json({ message: "Failed to download resume" });
  }
};
