import { Job } from "../models/job.model.js";
import { Application } from "../models/application.model.js";
import { Company } from "../models/company.model.js";
import { JobSubscription } from "../models/jobSubscription.model.js";
import { isUserAssociated } from "./company.controller.js";
import { Admin } from "../models/admin/admin.model.js";
import { check, validationResult } from "express-validator";
import { BlacklistedCompany } from "../models/blacklistedCompany.model.js";
import { Recruiter } from "../models/recruiter.model.js";
import { User } from "../models/user.model.js";
import notificationService from "../utils/notificationService.js";
import { sendWhatsAppJobPosted, notifyApplicationWhatsApp } from "../utils/whatsapp.js";
import Notification from "../models/notification.model.js";
import axios from "axios";
import { isTrialLive } from "../utils/trial.js";
import {
  hasStarterUnlimitedJobs,
  isStarterCompany,
  starterUnlimitedJobsUntilDate,
} from "../utils/starterPlan.js";
import { autoApply } from "../src/services/autoApply.service.js";
import { notifyMatchingJobSeekers } from "../src/services/newJobMatchNotificationService.js";
import {
  screenCandidate,
  applyApplicationTransition,
  getEnrichedCandidateProfile,
} from "../services/screeningEngine.js";

import { CustomPlanSubscription } from "../models/customPlanSubscription.model.js";

export const screenApplicationAfterCreate = async (application, user, job) => {
  try {
    const candidateProfile = await getEnrichedCandidateProfile(
      user.profile,
      application.resume || user.profile?.resume || ""
    );
    const screeningResult = screenCandidate(candidateProfile, job);

    // ✅ NEW LOGIC: 
    // 75+ = Auto-Shortlist
    // 30-74 = Pending (Review manually)
    // <30 = Auto-Reject
    let decision;
    if (screeningResult.score >= 75) {
      decision = "Shortlisted";
    } else if (screeningResult.score < 30) {
      decision = "Rejected";
    } else {
      decision = "Pending";
    }

    await applyApplicationTransition({
      application,
      decision,
      score: screeningResult.score,
      changedBy: user._id,
      notify: false,
    });
  } catch (screeningError) {
    console.error("AI Screening Error:", screeningError.message);
  }
};

// AI JD Generation (template-based, no API key required)
export const generateJD = async (req, res) => {
  try {
    const { title, skills, experience, jobType, location, workPlaceFlexibility } = req.body;
    if (!title) return res.status(400).json({ success: false, message: "Job title is required" });

    const skillList = skills ? skills.split(",").map(s => s.trim()).filter(Boolean) : [];
    const expText = experience || "relevant experience";
    const typeText = jobType || "Full-Time";
    const locText = location || "our office";
    const modeText = workPlaceFlexibility || "On-site";

    const skillsHtml = skillList.length
      ? skillList.map(s => `<li>${s}</li>`).join("")
      : "<li>Relevant technical skills</li><li>Strong communication skills</li>";

    const html = `
<p>We are looking for a talented and motivated <strong>${title}</strong> to join our growing team. This is a <strong>${typeText}</strong> position based in <strong>${locText}</strong> (${modeText}).</p>

<p><strong>Role Overview</strong></p>
<p>As a ${title}, you will play a key role in driving our technical initiatives forward. You will collaborate with cross-functional teams to deliver high-quality solutions and contribute to the overall success of the organization.</p>

<p><strong>Key Responsibilities</strong></p>
<ul>
<li>Design, develop, and maintain scalable solutions aligned with business requirements</li>
<li>Collaborate with product, design, and engineering teams to deliver features on time</li>
<li>Write clean, maintainable, and well-documented code</li>
<li>Participate in code reviews and contribute to best practices</li>
<li>Troubleshoot, debug, and resolve technical issues efficiently</li>
<li>Stay updated with industry trends and emerging technologies</li>
</ul>

<p><strong>Required Skills &amp; Qualifications</strong></p>
<ul>
${skillsHtml}
<li>${expText} of relevant experience</li>
<li>Strong problem-solving and analytical skills</li>
<li>Excellent communication and teamwork abilities</li>
</ul>

<p><strong>What We Offer</strong></p>
<ul>
<li>Competitive salary and performance-based incentives</li>
<li>Flexible work environment (${modeText})</li>
<li>Opportunities for professional growth and learning</li>
<li>Collaborative and inclusive work culture</li>
<li>Health benefits and other perks</li>
</ul>

<p>If you are passionate about your craft and eager to make an impact, we'd love to hear from you. Apply now and be part of something great!</p>
`.trim();

    return res.status(200).json({ success: true, html });
  } catch (error) {
    console.error("JD generation error:", error);
    return res.status(500).json({ success: false, message: "Failed to generate JD" });
  }
};

// Plan limits configuration
const PLAN_LIMITS = {
  FREE: { jobsPerMonth: 1, resumeCredits: 30 },
  STANDARD: { jobsPerMonth: 5, resumeCredits: 500 },
  PREMIUM: { jobsPerMonth: 10, resumeCredits: 1500 },
  PRO: { jobsPerMonth: 25, resumeCredits: 5000 },
  ENTERPRISE: { jobsPerMonth: Infinity, resumeCredits: Infinity },
};

// Free job posts for paid plans (monthly)
const PAID_PLAN_FREE_JOBS = 2;

// postjob by recruiter
export const postJob = [
  // check("title").notEmpty().withMessage("Title is required"),
  check("title")
    .trim()
    .notEmpty()
    .withMessage("Title is required"),

  check("details").notEmpty().withMessage("Details are required"),
  check("experience").notEmpty().withMessage("Experience is required"),
  check("salary").notEmpty().withMessage("Salary is required"),
  check("jobType").notEmpty().withMessage("Job type is required"),
  check("location").notEmpty().withMessage("Location is required"),
  // check("numberOfOpening").notEmpty().withMessage("Number of openings is required"),
  check("numberOfOpening")
    .notEmpty()
    .withMessage("Number of openings is required")
    .isInt({ min: 1 })
    .withMessage("Number of openings must be at least 1"),

  check("duration").notEmpty().withMessage("Duration is required"),
  check("respondTime")
    .notEmpty()
    .withMessage("Response time is required"),

  check("workPlaceFlexibility")
    .notEmpty()
    .withMessage("Workplace flexibility is required"),
  check("shift").notEmpty().withMessage("Shift is required"),
  check("anyAmount").notEmpty().withMessage("Please specify if applicants need to pay"),
  // check("companyId").notEmpty().withMessage("Company ID is required"),
  check("companyId")
    .notEmpty()
    .withMessage("Company ID is required")
    .isMongoId()
    .withMessage("Invalid company ID"),

  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const {
        companyName, urgentHiring, title, details, skills, qualifications,
        benefits, responsibilities, experience, salary, salaryType, jobType,
        workPlaceFlexibility, location, numberOfOpening, respondTime,
        duration, shift, anyAmount, companyId, questions,
      } = req.body;

      const userId = req.id;
      const company = await Company.findById(companyId);
      let recruiter = await Recruiter.findById(userId);
      if (!recruiter) {
        recruiter = (await User.findById(userId)) || (await Admin.findById(userId));
      }

      if (!company) {
        return res.status(404).json({ success: false, message: "Company not found. Please create a company first." });
      }

      if (isStarterCompany(company) && !company.starterUnlimitedJobsUntil) {
        company.starterUnlimitedJobsUntil = starterUnlimitedJobsUntilDate();
        await company.save();
      }

      const starterUnlimitedJobs = hasStarterUnlimitedJobs(company);

      // Fix bad data: "Unlimited" string stored in DB should be null
      if (company.maxJobPosts === "9999999" || (typeof company.maxJobPosts === "string" && isNaN(company.maxJobPosts))) {
        await Company.findByIdAndUpdate(companyId, { maxJobPosts: null });
        company.maxJobPosts = null;
      }

      // Check active Custom Plan subscription
      const customPlanSubscription = await CustomPlanSubscription.findOne({
        company: companyId,
        status: "Active",
        expiryDate: { $gt: new Date() },
      }).sort({ activatedAt: -1 });

      const hasActiveCustomPlan = Boolean(customPlanSubscription);

      // 3-day trial unlocks Enterprise-level job posting limits (never AI Sourcing).
      const companyPlan = isTrialLive(company) ? "ENTERPRISE" : (company.plan || "FREE");
      const isVerified = company.isActive;
      const isFirstJob = company.freeJobsPosted === 0;

      // --- Unified pre-verification check (applies to ALL plans) ---
      // Count how many jobs have been posted so far (use the correct counter per plan)
      const jobsPostedSoFar = hasActiveCustomPlan
        ? (company.planJobsPostedThisMonth || 0)
        : companyPlan === "FREE"
          ? (company.freeJobsPosted || 0)
          : (company.planJobsPostedThisMonth || 0) +
          (company.paidPlanFreeJobsPosted || 0);

      // Check if there are any pending jobs (first job waiting for verification)
      const pendingJobs = await Job.countDocuments({
        company: companyId,
        "jobDetails.status": "pending"
      });

      if (!isVerified) {
        const hasRemainingPosts = recruiter && recruiter.remainingJobPosts > 0;
        if (pendingJobs > 0) {
          return res.status(400).json({
            success: false,
            message: "Your first job is currently under admin review. You can post your next job once your account is verified.",
            requiresVerification: true,
            redirectTo: "/recruiter/dashboard/home",
          });
        } else if (jobsPostedSoFar >= 1 && !hasRemainingPosts) {
          return res.status(400).json({
            success: false,
            message: "Your account and company are currently under admin verification. You can post one job now. Once your account is verified, you will be able to post more jobs according to your plan.",
            requiresVerification: true,
            redirectTo: "/recruiter/dashboard/home",
          });
        }
      }

      // --- Plan-specific limits (only reached after verification) ---
      console.log("Remaining before post:", recruiter?.remainingJobPosts);

      let usedReferralBonusSlot = false;

      // Layer 0: Referral bonus slots bypass all limits
      // Layer 0: Referral bonus slots bypass all limits
      if (recruiter && recruiter.remainingJobPosts > 0) {
        usedReferralBonusSlot = true;
        recruiter.remainingJobPosts -= 1;
        await recruiter.save();
      }

      // Layer 1: Active Custom Plan
      else if (hasActiveCustomPlan) {
        const customMaxJobPosts = customPlanSubscription.maxJobPosts;

        const now = new Date();
        const monthStart = company.planMonthStart
          ? new Date(company.planMonthStart)
          : null;

        const isSameMonth =
          monthStart &&
          monthStart.getMonth() === now.getMonth() &&
          monthStart.getFullYear() === now.getFullYear();

        if (!isSameMonth) {
          await Company.findByIdAndUpdate(companyId, {
            planJobsPostedThisMonth: 0,
            planMonthStart: now,
          });

          company.planJobsPostedThisMonth = 0;
          company.planMonthStart = now;
        }

        // null/undefined means unlimited; 0 means no job posts
        if (
          customMaxJobPosts !== null &&
          customMaxJobPosts !== undefined &&
          company.planJobsPostedThisMonth >= customMaxJobPosts
        ) {
          return res.status(400).json({
            success: false,
            message: `Your Custom Plan allows ${customMaxJobPosts} job posts. You have used your available limit.`,
            redirectTo: "/recruiter/dashboard/home",
          });
        }
      }

      // Layer 2: Existing regular plan limits
      else if (
        !(starterUnlimitedJobs &&
          (company.maxJobPosts === 0 || company.maxJobPosts === null)) &&
        company.maxJobPosts !== null &&
        company.maxJobPosts !== undefined
      ) {
        const used =
          companyPlan === "FREE"
            ? company.freeJobsPosted || 0
            : company.planJobsPostedThisMonth || 0;

        if (used >= company.maxJobPosts) {
          return res.status(400).json({
            success: false,
            message: "You have used all your available job posts. Please contact admin for more.",
            redirectTo: "/recruiter/dashboard/home",
          });
        }
      } else if (companyPlan === "FREE" && !starterUnlimitedJobs) {
        if ((company.freeJobsPosted || 0) >= PLAN_LIMITS.FREE.jobsPerMonth) {
          return res.status(400).json({
            success: false,
            message: "You have used your 1 free monthly job post. Please upgrade your plan to post more jobs.",
            redirectTo: "/recruiter/dashboard/upgrade-plans",
          });
        }
      } else if (companyPlan !== "FREE") {
        const now = new Date();
        const monthStart = company.planMonthStart
          ? new Date(company.planMonthStart)
          : null;

        const isPaidSameMonth =
          monthStart &&
          monthStart.getMonth() === now.getMonth() &&
          monthStart.getFullYear() === now.getFullYear();

        if (!isPaidSameMonth) {
          await Company.findByIdAndUpdate(companyId, {
            planJobsPostedThisMonth: 0,
            planMonthStart: now,
          });

          company.planJobsPostedThisMonth = 0;
        }

        const paidPlanLimit = PLAN_LIMITS[companyPlan]?.jobsPerMonth ?? 0;

        if (
          paidPlanLimit !== Infinity &&
          company.planJobsPostedThisMonth >= paidPlanLimit
        ) {
          return res.status(400).json({
            success: false,
            message: `You have used all ${paidPlanLimit} job posts for this month. Please upgrade your plan.`,
            redirectTo: "/recruiter/dashboard/upgrade-plans",
          });
        }
      }

      if (
        !Array.isArray(skills) &&
        (typeof skills !== "string" || !skills.trim())
      ) {
        return res.status(400).json({
          success: false,
          message: "Skills are required",
        });
      }

      if (
        Array.isArray(skills) &&
        skills.filter(
          (skill) =>
            typeof skill === "string" && skill.trim() !== ""
        ).length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Skills are required",
        });
      }

      // const splitSkills = (typeof skills === 'string') ? skills.split(",").map(s => s.trim()) : [];
      const splitSkills =
        typeof skills === "string"
          ? skills.split(",").map((s) => s.trim())
          : [];
      const splitQualifications = (typeof qualifications === 'string') ? qualifications.split("\n").map(q => q.trim()) : [];
      const splitBenefits = (typeof benefits === 'string') ? benefits.split("\n").map(b => b.trim()) : [];
      const splitResponsibilities = (typeof responsibilities === 'string') ? responsibilities.split("\n").map(r => r.trim()) : [];

      // First job for any unverified company → pending (acts as verification request)
      const jobStatus = (!isVerified && jobsPostedSoFar === 0) ? "pending" : "active";
      const jobIsActive = jobStatus === "active";

      const newJob = new Job({
        jobDetails: {
          companyName,
          urgentHiring,
          title,
          details,
          skills: splitSkills,
          benefits: splitBenefits,
          qualifications: splitQualifications,
          responsibilities: splitResponsibilities,
          salary,
          salaryType: salaryType || "per year",
          experience,
          jobType,
          workPlaceFlexibility,
          location,
          numberOfOpening,
          respondTime,
          duration,
          shift,
          anyAmount,
          isActive: jobIsActive,
          status: jobStatus,
        },
        questions: Array.isArray(questions)
          ? questions.filter(
            (q) => typeof q === "string" && q.trim()
          )
          : [],
        created_by: userId,
        company: companyId,
      });


      await newJob.save();


      // console.log("========================================");
      // console.log("🚀 NEW JOB SAVED");
      // console.log("🚀 JOB ID:", newJob._id);
      // console.log("🚀 JOB TITLE:", newJob.jobDetails.title);
      // console.log("🚀 JOB STATUS:", jobStatus);
      // console.log("🚀 JOB ACTIVE:", jobIsActive);
      // console.log("========================================");

      // Send email ONLY when job is active
      // if (jobIsActive) {
      //   try {
      //     // console.log("📧 STARTING MATCHED JOB SEEKER EMAIL PROCESS...");

      //     await notifyMatchingJobSeekers(newJob);

      //     console.log(
      //       "✅ Matched Job Seeker email notification process completed"
      //     );
      //   } catch (error) {
      //     console.error(
      //       "❌ Matched Job Seeker email notification failed:",
      //       error
      //     );
      //   }
      // } else {
      //   console.log(
      //     "⏭️ Email notification skipped because job is pending"
      //   );
      // }

      // existing code continues here


      // Auto Apply only for active jobs
      // if (jobIsActive) {

      // console.log("🔥 JOB SAVED:", newJob._id);
      // console.log("🔥 JOB STATUS:", jobStatus);
      // console.log("🔥 JOB ACTIVE:", jobIsActive);

      // Auto Apply only for active jobs
      if (jobIsActive) {
        // console.log("🔥 ABOUT TO START AUTO APPLY");
        // console.log("Job ID:", newJob._id);


        try {
          await autoApply(newJob._id);
          console.log("✅ AUTO APPLY FUNCTION FINISHED");
        } catch (error) {
          console.error("❌ Auto Apply Error:", error);
        }
      } else {
        console.log("⏭️ Auto Apply skipped because job is pending");
      }



      // Update counters
      // Update counters only when referral bonus slot is not used
      if (!usedReferralBonusSlot) {
        if (hasActiveCustomPlan) {
          const updateData = {
            $inc: { planJobsPostedThisMonth: 1 },
          };

          if (!company.planMonthStart) {
            updateData.$set = { planMonthStart: new Date() };
          }

          await Company.findByIdAndUpdate(companyId, updateData);

        } else if (companyPlan === "FREE") {
          const newFreeJobsPosted = (company.freeJobsPosted || 0) + 1;

          const updateData = {
            freeJobsPosted: newFreeJobsPosted,
          };

          if (
            newFreeJobsPosted >= PLAN_LIMITS.FREE.jobsPerMonth &&
            !company.hasUsedFreePlan
          ) {
            updateData.hasUsedFreePlan = true;
            updateData.freePlanExpiry = new Date(
              Date.now() + 30 * 24 * 60 * 60 * 1000
            );
          }

          await Company.findByIdAndUpdate(companyId, updateData);

        } else {
          await Company.findByIdAndUpdate(companyId, {
            planJobsPostedThisMonth:
              (company.planJobsPostedThisMonth || 0) + 1,
            ...(company.planMonthStart === null
              ? { planMonthStart: new Date() }
              : {}),
          });
        }
      }
      // Notify recruiter
      try {
        await notificationService.notifyNewJobPosted({
          recruiterId: userId, jobId: newJob._id,
          jobTitle: title, companyName, actionUrl: `/recruiter/dashboard/applicants-list?jobId=${newJob._id}`
        });
      } catch (e) {
        console.error('❌ Job posting notification error:', e);
      }

      // WhatsApp: job submitted (only if the recruiter opted in). Not awaited.
      if (recruiter?.whatsappOptIn) {
        sendWhatsAppJobPosted({
          phone: recruiter.phoneNumber?.number || recruiter.phoneNumber,
          recruiterName: recruiter.fullname,
          jobTitle: title,
          companyName: companyName,
          jobLocation: location,
        });
      }

      // Notify matching candidates only for active jobs
      if (jobIsActive) {
        try { await findAndNotifyMatchingCandidates(newJob); } catch (e) { console.error('❌ Matching candidates error:', e.message); }
      }

      const message = jobStatus === "pending"
        ? "Job submitted for verification. It will be published after admin approval."
        : "Job posted successfully.";

      return res.status(201).json({ success: true, message, jobStatus });
    } catch (error) {
      console.error("Error posting job:", error);
      return res.status(500).json({ success: false, message: "Internal server error." });
    }
  }
];

// Admin adds a job on behalf of a company.
// The job is attributed to one of the company's own recruiters, so it looks
// exactly like the company posted it (nothing shows "posted by admin").
export const adminAddJob = [
  check("title").notEmpty().withMessage("Title is required"),
  check("details").notEmpty().withMessage("Details are required"),
  check("experience").notEmpty().withMessage("Experience is required"),
  check("salary").notEmpty().withMessage("Salary is required"),
  check("jobType").notEmpty().withMessage("Job type is required"),
  check("location").notEmpty().withMessage("Location is required"),
  check("numberOfOpening").notEmpty().withMessage("Number of openings is required"),
  check("duration").notEmpty().withMessage("Duration is required"),
  check("shift").notEmpty().withMessage("Shift is required"),
  check("anyAmount").notEmpty().withMessage("Please specify if applicants need to pay"),
  check("companyId").isMongoId().withMessage("Valid company ID is required"),

  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      // Only admins can use this endpoint
      const admin = await Admin.findById(req.id);
      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized",
        });
      }

      const {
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
        companyId,
        questions,
      } = req.body;

      const company = await Company.findById(companyId);
      if (!company) {
        return res.status(404).json({
          success: false,
          message: "Company not found.",
        });
      }

      // Pick the recruiter the job will belong to:
      // 1) the company's admin recruiter (matched by adminEmail),
      // 2) otherwise the first recruiter linked to the company.
      let recruiter = await Recruiter.findOne({
        "emailId.email": company.adminEmail,
      });

      const belongsToCompany =
        recruiter &&
        company.userId.some(
          (u) => u.user.toString() === recruiter._id.toString()
        );

      if (!belongsToCompany) {
        const recruiterIds = company.userId.map((u) => u.user);
        recruiter = recruiterIds.length
          ? await Recruiter.findOne({ _id: { $in: recruiterIds } }).sort({
            createdAt: 1,
          })
          : null;
      }

      if (!recruiter) {
        return res.status(400).json({
          success: false,
          message: "This company has no recruiter to attach the job to.",
        });
      }

      const splitSkills =
        typeof skills === "string" ? skills.split(",").map((s) => s.trim()) : [];
      const splitQualifications =
        typeof qualifications === "string"
          ? qualifications.split("\n").map((q) => q.trim())
          : [];
      const splitBenefits =
        typeof benefits === "string"
          ? benefits.split("\n").map((b) => b.trim())
          : [];
      const splitResponsibilities =
        typeof responsibilities === "string"
          ? responsibilities.split("\n").map((r) => r.trim())
          : [];

      const newJob = new Job({
        jobDetails: {
          companyName: companyName || company.companyName,
          urgentHiring,
          title,
          details,
          skills: splitSkills,
          benefits: splitBenefits,
          qualifications: splitQualifications,
          responsibilities: splitResponsibilities,
          salary,
          salaryType: salaryType || "per year",
          experience,
          jobType,
          workPlaceFlexibility,
          location,
          numberOfOpening,
          respondTime,
          duration,
          shift,
          anyAmount,
          isActive: true,
          status: "active",
        },
        questions: Array.isArray(questions)
          ? questions.filter((q) => typeof q === "string" && q.trim())
          : [],
        created_by: recruiter._id, // the company's recruiter, not the admin
        company: companyId,
      });

      await newJob.save();

      // Job seekers can only open jobs of verified companies, so only run
      // matching emails / auto-apply / notifications when the company is verified.
      if (company.isActive) {
        try {
          await notifyMatchingJobSeekers(newJob);
        } catch (error) {
          console.error("❌ Job match email notification failed:", error.message);
        }

        try {
          await autoApply(newJob._id);
        } catch (error) {
          console.error("❌ Auto Apply Error:", error);
        }

        try {
          await findAndNotifyMatchingCandidates(newJob);
        } catch (e) {
          console.error("❌ Matching candidates error:", e.message);
        }
      }

      return res.status(201).json({
        success: true,
        message: "Job posted successfully.",
        jobStatus: "active",
      });
    } catch (error) {
      console.error("Error in admin add job:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error.",
      });
    }
  },
];

// Implement getExternalJobsFromFindwork
export const getExternalJobsFromFindwork = async (req, res) => {
  try {
    // Fetch jobs data from Findwork API
    const response = await axios.get('https://findwork.dev/api/jobs/?search=remote');

    // Return the fetched data in response
    return res.status(200).json({
      success: true,
      jobs: response.data,
    });
  } catch (error) {
    console.error("Error fetching external jobs:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching external jobs from Findwork.",
    });
  }
};

// Apply for a Job
export const applyJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const userId = req.id;
    const { answers } = req.body;

    const job = await Job.findById(jobId).populate('company');
    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found" });
    }

    if (!job.jobDetails?.isActive) {
      return res.status(400).json({ success: false, message: "This job is not active" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const existingApplication = await Application.findOne({
      job: jobId,
      applicant: userId,
    });

    if (existingApplication) {
      return res.status(400).json({ success: false, message: "Already applied for this job" });
    }

    const applicantEmail = req.body.applicantEmail || user.emailId?.email || user.email || "noemail@example.com";
    const applicantPhone = req.body.applicantPhone || user.phoneNumber?.number || user.phone || "";
    const applicantResume = user.profile?.resume || user.resume || "";

    const newApplication = new Application({
      job: jobId,
      applicant: userId,
      applicantName: user.fullname || "Candidate",
      applicantEmail,
      applicantPhone,
      applicantProfile: user.profile || {},
      resume: applicantResume,
      answers: Array.isArray(answers) ? answers : [],
      status: "Pending",
    });

    await newApplication.save();

    await Job.findByIdAndUpdate(jobId, { $push: { application: newApplication._id } });

    notifyApplicationWhatsApp({ applicant: user, job });

    // Send notifications
    try {
      console.log(
        "📨 Sending application notification...",
        {
          applicantId: userId,
          jobId: jobId,
          jobTitle: job.jobDetails.title,
          companyName: job.jobDetails.companyName,
          recruiterId: job.created_by,
        }
      );

      await notificationService.notifyApplicationSubmitted({
        applicantId: userId,
        jobId: jobId,
        jobTitle: job.jobDetails.title,
        companyName: job.jobDetails.companyName,
        recruiterId: job.created_by,
        applicationId: newApplication._id,
      });

      console.log(
        "✅ Application notification sent successfully"
      );
    } catch (notificationError) {
      console.error(
        "❌ Error sending application notification:",
        notificationError
      );
    }

    // WhatsApp: "application sent" to the jobseeker + "new applicant" to the recruiter. Not awaited.
    notifyApplicationWhatsApp({ applicant: user, job, applicationDate: newApplication?.createdAt || new Date() });
    await screenApplicationAfterCreate(newApplication, user, job);

    return res.status(201).json({
      success: true,
      message: "Job applied successfully",
      application: newApplication,
    });
  } catch (error) {
    console.error(
      "Error applying job:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};


// Other functions like getAllJobs, getJobById, etc.
/** get all jobs for home page in stream manner like
this controller does not return all jobs at once. Instead, it uses streaming to send jobs to the client incrementally, which is particularly useful when dealing with large datasets. */
export const getAllJobs = async (req, res) => {
  try {
    const isProduction = process.env.NODE_ENV === "production";

    let query = {};

    if (isProduction) {
      const verifiedCompanyIds = await Company.find({
        isActive: true,
      }).distinct("_id");

      console.log("VERIFIED COMPANY IDS:", verifiedCompanyIds);
      console.log("VERIFIED COMPANY COUNT:", verifiedCompanyIds.length);

      query = {
        "jobDetails.isActive": true,
        company: { $in: verifiedCompanyIds },
      };
    } else {
      query = {};
    }

    const jobs = await Job.find(query)
      .sort({ createdAt: -1 })
      .populate("application")
      .lean();

    console.log("NODE_ENV:", process.env.NODE_ENV);
    console.log("JOBS RETURNED:", jobs.length);

    return res.status(200).json(jobs);

  } catch (error) {
    console.error("Error fetching jobs:", error);
    return res.status(500).json({
      message: "Internal server error",
      error: error.message,
    });
  }
};



// Get latest 20 jobs for slider/carousel - lightweight function
export const getLatestJobsForSlider = async (req, res) => {
  try {
    const verifiedCompanyIds = await Company.find({ isActive: true }).distinct("_id");

    const latestJobs = await Job.find({
      "jobDetails.isActive": true,
      company: { $in: verifiedCompanyIds },
    })
      .select("jobDetails company created_by createdAt saveJob")
      .populate("company", "name logo")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    return res.status(200).json({ success: true, jobs: latestJobs, count: latestJobs.length });
  } catch (error) {
    console.error("Error fetching latest jobs for slider:", error);
    return res.status(500).json({ success: false, message: "Error fetching jobs for slider", error: error.message });
  }
};

//get job by recruiter id...
// export const getJobByRecruiterId = async (req, res) => {
//   try {
//     const recruiterId = req.params.id;
//     // const page = parseInt(req.query.page, 10) || 1; // Default to page 1
//     // const limit = parseInt(req.query.limit, 10) || 10; // Default to 10 items per page

//     const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

// const limit = Math.min(
//   Math.max(parseInt(req.query.limit, 10) || 10, 1),
//   100
// );

//     if (!recruiterId || !/^[0-9a-fA-F]{24}$/.test(recruiterId)) {
//   return res.status(400).json({
//     success: false,
//     message: "Invalid recruiter ID",
//   });
// }

// if (recruiterId !== req.id.toString()) {
//       return res.status(403).json({
//         success: false,
//         message: "You are not authorized to view these jobs",
//       });
//     }


//     // Calculate the number of documents to skip
//     const skip = (page - 1) * limit;

//     // Fetch paginated jobs
//     const jobs = await Job.find({ created_by: recruiterId })
//       .select(
//         "jobDetails.companyName jobDetails.title jobDetails.location jobDetails.jobType jobDetails.isActive"
//       )
//       .sort({ createdAt: -1 })
//       .skip(skip) // for skipped the document
//       .limit(limit); // return only limited document

//     // Total job count for the recruiter
//     const totalJobs = await Job.countDocuments({ created_by: recruiterId });

//     // Total pages
//     const totalPages = Math.ceil(totalJobs / limit);

//     // Return paginated response
//     return res.status(200).json({
//       jobs,
//       totalJobs,
//       totalPages,
//       currentPage: page,
//       success: true,
//     });
//   } catch (error) {
//     console.error("Error fetching jobs by recruiter ID:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Internal server error.",
//     });
//   }
// };

export const getJobByRecruiterId = async (req, res) => {
  try {
    const recruiterId = req.params.id;

    if (!recruiterId || !/^[0-9a-fA-F]{24}$/.test(recruiterId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recruiter ID",
      });
    }

    const isOwnRecruiter = recruiterId === req.id.toString();
    const isPlatformAdmin = Boolean(
      req.user &&
      (req.user.role === "admin" || req.user.role === "Owner") &&
      (await Admin.exists({ _id: req.id }))
    );
    const companyAdminEmail = req.user?.role === "recruiter"
      ? req.user?.emailId?.email
      : null;
    const companyAdminAccess = !isOwnRecruiter && !isPlatformAdmin && companyAdminEmail
      ? await Company.exists({
        adminEmail: companyAdminEmail,
        userId: { $elemMatch: { user: recruiterId } },
      })
      : false;

    if (!isOwnRecruiter && !isPlatformAdmin && !companyAdminAccess) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view these jobs",
      });
    }

    const page = Math.max(
      parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(
        parseInt(req.query.limit, 10) || 10,
        1
      ),
      100
    );

    const skip = (page - 1) * limit;

    const jobs = await Job.find({
      created_by: recruiterId,
    })
      .select(
        "jobDetails.companyName jobDetails.title jobDetails.location jobDetails.jobType jobDetails.isActive"
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const totalJobs = await Job.countDocuments({
      created_by: recruiterId,
    });

    return res.status(200).json({
      success: true,
      jobs,
      totalJobs,
      currentPage: page,
      totalPages: Math.ceil(totalJobs / limit),
    });
  } catch (error) {
    console.error("Error fetching recruiter jobs:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

//get job by id...
// export const getJobById = async (req, res) => {
//   try {
//     const jobId = req.params.id;
//     const job = await Job.findById(jobId);
//     if (!job) {
//       return res.status(404).json({
//         message: "Jobs not found.",
//         success: false,
//       });
//     }
// return res.status(200).json(job);

//   } catch (error) {
//     console.log(error);
//   }
// };


// get job by id...
export const getJobById = async (req, res) => {
  try {
    const jobId = req.params.id;

    console.log("🔎 GET JOB BY ID:", jobId);

    if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid job ID.",
      });
    }

    const job = await Job.findById(jobId)
      .populate("company")

    if (!job) {
      console.log("❌ JOB DOES NOT EXIST:", jobId);

      return res.status(404).json({
        success: false,
        message: "Job not found.",
      });
    }

    // console.log("✅ JOB FOUND:", job._id);
    // console.log(
    //   "🏢 COMPANY ACTIVE:",
    //   job.company?.isActive
    // );
    // console.log(
    //   "💼 JOB ACTIVE:",
    //   job.jobDetails?.isActive
    // );
    // console.log(
    //   "📌 JOB STATUS:",
    //   job.jobDetails?.status
    // );

    // In production, enforce that company and job are active. In development / testing, allow viewing any existing job.
    const isProduction = process.env.NODE_ENV === "production";
    if (isProduction) {
      if (
        (job.company && job.company.isActive === false) ||
        job.jobDetails?.isActive === false
      ) {
        console.log(
          "❌ JOB BLOCKED BECAUSE COMPANY/JOB IS INACTIVE"
        );

        return res.status(404).json({
          success: false,
          message: "Job not found.",
        });
      }
    }

    return res.status(200).json({
      success: true,
      job,
    });

  } catch (error) {
    console.error("❌ Error fetching job by id:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};


// help to fecth all job of a particular company
export const getJobByCompanyId = async (req, res) => {
  try {
    const companyId = req.params.id;
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }
    const userId = req.id;

    if (!(await isUserAssociated(companyId, userId))) {
      return res.status(403).json({
        message: "You are not authorized.",
        success: false,
      });
    }

    // Fetch jobs by company ID
    const jobs = await Job.find({ company: companyId })
      .select("jobDetails.title jobDetails.isActive jobDetails.companyName created_by createdAt")
      .sort({ createdAt: -1 });

    if (jobs.length === 0) {
      return res
        .status(404)
        .json({ message: "No jobs found for this company" });
    }
    return res.status(200).json({ jobs, success: true });
  } catch (err) {
    return res
      .status(500)
      .json({ message: "Server error", error: err.message });
  }
};

// job can be deleted either by recruiter or admin
// export const deleteJobById = [
//   // Input validation
//   // check("id").isMongoId().withMessage("Invalid job ID"),
//   // check("companyId").isMongoId().withMessage("Invalid company ID"),

//   check("companyId")
//   .notEmpty()
//   .withMessage("Company ID is required")
//   .isMongoId()
//   .withMessage("Invalid company ID"),

//   async (req, res) => {
//     try {
//       const errors = validationResult(req);
//       if (!errors.isEmpty()) {
//         return res.status(400).json({ errors: errors.array() });
//       }

//       const jobId = req.params.id;
//       const { companyId } = req.body;
//       const userId = req.id;

//       if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
//   return res.status(400).json({
//     success: false,
//     message: "Invalid job ID",
//   });
// }

//       // const admin = await Admin.findById(userId); // Check if user is an admin

//       // // If the user is neither an admin nor a valid recruiter, deny access
//       // if (!admin && !(await isUserAssociated(companyId, userId))) {
//       //   return res.status(403).json({
//       //     message: "You are not authorized",
//       //     success: false,
//       //   });
//       // }

//       // // Check if the job exists
//       // const job = await Job.findById(jobId);
//       // if (!job) {
//       //   return res.status(404).json({
//       //     success: false,
//       //     message: "Job not found.",
//       //   });
//       // }

//       const job = await Job.findById(jobId);

// if (!job) {
//   return res.status(404).json({
//     success: false,
//     message: "Job not found.",
//   });
// }

// const admin = await Admin.findById(userId);

// if (!admin) {
//   const jobCompanyId = job.company?.toString();

//   if (!jobCompanyId || jobCompanyId !== companyId.toString()) {
//     return res.status(403).json({
//       message: "You are not authorized",
//       success: false,
//     });
//   }

//   if (!(await isUserAssociated(jobCompanyId, userId))) {
//     return res.status(403).json({
//       message: "You are not authorized",
//       success: false,
//     });
//   }
// }

//       // Delete the job
//       await Job.findByIdAndDelete(jobId);

//       // Delete all applications related to this job
//       await Application.deleteMany({ job: jobId });

//       // Respond with success message
//       return res.status(200).json({
//         success: true,
//         message: "Job and related applications deleted successfully.",
//       });
//     } catch (error) {
//       console.error("Error deleting job:", error);
//       return res.status(500).json({
//         success: false,
//         message: "Internal server error.",
//       });
//     }
//   }
// ];

export const deleteJobById = [
  check("companyId")
    .notEmpty()
    .withMessage("Company ID is required")
    .isMongoId()
    .withMessage("Invalid company ID"),

  async (req, res) => {
    try {
      const errors = validationResult(req);

      if (!errors.isEmpty()) {
        return res.status(400).json({
          errors: errors.array(),
        });
      }

      const jobId = req.params.id;
      const { companyId } = req.body;
      const userId = req.id;

      // Validate Job ID
      if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid job ID",
        });
      }

      // Find the actual job first
      const job = await Job.findById(jobId);

      if (!job) {
        return res.status(404).json({
          success: false,
          message: "Job not found.",
        });
      }

      // Check if user is an admin
      const admin = await Admin.findById(userId);

      // Non-admin users must be associated with the job's actual company
      if (!admin) {
        const jobCompanyId = job.company?.toString();

        if (!jobCompanyId || jobCompanyId !== companyId.toString()) {
          return res.status(403).json({
            message: "You are not authorized",
            success: false,
          });
        }

        if (!(await isUserAssociated(jobCompanyId, userId))) {
          return res.status(403).json({
            message: "You are not authorized",
            success: false,
          });
        }
      }

      // Delete the job
      await Job.findByIdAndDelete(jobId);

      // Delete related applications
      await Application.deleteMany({ job: jobId });

      return res.status(200).json({
        success: true,
        message: "Job and related applications deleted successfully.",
      });
    } catch (error) {
      console.error("Error deleting job:", error);

      return res.status(500).json({
        success: false,
        message: "Internal server error.",
      });
    }
  },
];

// bookmark the job
export const bookmarkJob = async (req, res) => {
  try {
    const { jobId } = req.params;

    if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid job ID",
      });
    }

    const userId = req.id; // Assuming req.id is the authenticated user's ID

    // Find the job by ID
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    // Check if user already bookmarked the job
    // const isBookmarked = job.saveJob.includes(userId);
    const isBookmarked = job.saveJob.some(
      (id) => id.toString() === userId.toString()
    );

    // Update saveJob field (add or remove user ID)
    if (isBookmarked) {
      job.saveJob = job.saveJob.filter(
        (id) => id.toString() !== userId.toString()
      );
    } else {
      job.saveJob.push(userId);
    }

    await job.save();

    res.status(200).json({
      message: !isBookmarked
        ? "Saved successfully"
        : "Removed from the saved job successfully",
      success: true,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

// this controller active or de-active the job
// export const toggleActive = async (req, res) => {
//   try {
//     const { jobId, isActive, companyId } = req.body;
//     const userId = req.id;

//     if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
//   return res.status(400).json({
//     success: false,
//     message: "Invalid job ID",
//   });
// }

// if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
//   return res.status(400).json({
//     success: false,
//     message: "Invalid company ID",
//   });
// }

// if (typeof isActive !== "boolean") {
//   return res.status(400).json({
//     success: false,
//     message: "isActive must be true or false",
//   });
// }

//     const admin = await Admin.findById(userId); // Check if user is an admin

//     // If the user is neither an admin nor a valid recruiter, deny access
//     if (!admin && !(await isUserAssociated(companyId, userId))) {
//       return res.status(403).json({
//         message: "You are not authorized",
//         success: false,
//       });
//     }

//     // Find the job by its ID and update the isActive field
//     const job = await Job.findByIdAndUpdate(
//       jobId,
//       { "jobDetails.isActive": isActive },
//       { new: true } // Return the updated document
//     );

//     if (!job) {
//       return res.status(404).json({
//         success: false,
//         message: "Job not found.",
//       });
//     }
//     job.jobDetails.isActive = isActive;
// await job.save();

// // console.log("🔥 JOB ACTIVATION CHECK");
// // console.log("isActive:", isActive);
// // console.log("jobId:", jobId);

//     if (isActive === true) {
//   try {
//     console.log("🔥 CALLING AUTO APPLY FROM JOB ACTIVATION:", jobId);

//     await autoApply(jobId);

//     console.log("✅ Auto Apply triggered on job activation:", jobId);

//   } catch (autoApplyError) {
//     console.error("Auto Apply on activation failed:", autoApplyError.message);
//   }
// }

//     return res.status(200).json({
//       success: true,
//       message: "Job status updated successfully.",
//       job,
//     });
//   } catch (error) {
//     console.error("Error toggling job status:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Internal server error.",
//     });
//   }
// };

export const toggleActive = async (req, res) => {
  try {
    const { jobId, isActive, companyId } = req.body;
    const userId = req.id;

    // Validate Job ID
    if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid job ID",
      });
    }

    // Validate Company ID
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    // Validate isActive
    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false",
      });
    }

    // Find the actual job first
    const existingJob = await Job.findById(jobId);

    if (!existingJob) {
      return res.status(404).json({
        success: false,
        message: "Job not found.",
      });
    }

    // Check if user is an admin
    const admin = await Admin.findById(userId);

    // Non-admin users must be associated with the job's actual company
    if (!admin) {
      const jobCompanyId = existingJob.company?.toString();

      if (!jobCompanyId || jobCompanyId !== companyId.toString()) {
        return res.status(403).json({
          message: "You are not authorized",
          success: false,
        });
      }

      if (!(await isUserAssociated(jobCompanyId, userId))) {
        return res.status(403).json({
          message: "You are not authorized",
          success: false,
        });
      }
    }

    // Update the job active status
    const job = await Job.findByIdAndUpdate(
      jobId,
      { "jobDetails.isActive": isActive },
      { new: true }
    );

    if (!job) {
      return res.status(404).json({
        success: false,
        message: "Job not found.",
      });
    }

    job.jobDetails.isActive = isActive;
    await job.save();

    // Auto Apply only when job becomes active
    if (isActive === true) {
      try {
        console.log("🔥 CALLING AUTO APPLY FROM JOB ACTIVATION:", jobId);

        await autoApply(jobId);

        console.log(
          "✅ Auto Apply triggered on job activation:",
          jobId
        );
      } catch (autoApplyError) {
        console.error(
          "Auto Apply on activation failed:",
          autoApplyError.message
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Job status updated successfully.",
      job,
    });
  } catch (error) {
    console.error("Error toggling job status:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

// update the deatils of job
// export const updateJob = async (req, res) => {
//   try {
//     const { jobId } = req.params;
//     const jobData = req.body;
//     const userId = req.id;
//     const companyId = jobData.companyId;

//     if (!jobData.editedJob || typeof jobData.editedJob !== "object") {
//   return res.status(400).json({
//     success: false,
//     message: "Job data is required",
//   });
// }

// const requiredFields = [
//   "details",
//   "experience",
//   "salary",
//   "jobType",
//   "location",
//   "numberOfOpening",
//   "respondTime",
//   "duration",
//   "workPlaceFlexibility",
// ];

// for (const field of requiredFields) {
//   if (
//     jobData.editedJob[field] === undefined ||
//     jobData.editedJob[field] === null ||
//     String(jobData.editedJob[field]).trim() === ""
//   ) {
//     return res.status(400).json({
//       success: false,
//       message: `${field} is required`,
//     });
//   }
// }

//     if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
//   return res.status(400).json({
//     success: false,
//     message: "Invalid job ID",
//   });
// }

// if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
//   return res.status(400).json({
//     success: false,
//     message: "Invalid company ID",
//   });
// }

//     if (!(await isUserAssociated(companyId, userId))) {
//       return res.status(403).json({
//         message: "You are not authorized",
//         success: false,
//       });
//     }

// const skills = jobData.editedJob.skills;

// if (
//   (Array.isArray(skills) &&
//     skills.filter(
//       (skill) => typeof skill === "string" && skill.trim() !== ""
//     ).length === 0) ||
//   (!Array.isArray(skills) &&
//     (typeof skills !== "string" || !skills.trim()))
// ) {
//   return res.status(400).json({
//     success: false,
//     message: "Skills are required",
//   });
// }

//     // Normalize skills input: If it's a string, split it into an array; otherwise, use it as is
//     // const skillsArray = Array.isArray(jobData.editedJob.skills)
//     //   ? jobData.editedJob.skills
//     //   : jobData.editedJob.skills.split(",").map((skill) => skill.trim());

//     const skillsArray = Array.isArray(skills)
//   ? skills.filter(
//       (skill) => typeof skill === "string" && skill.trim() !== ""
//     )
//   : skills
//       .split(",")
//       .map((skill) => skill.trim())
//       .filter(Boolean);

//     // Remove empty values from arrays (benefits, qualifications, responsibilities)
//     const cleanArray = (arr) =>
//   Array.isArray(arr)
//     ? arr.filter(
//         (item) => typeof item === "string" && item.trim() !== ""
//       )
//     : [];

//     // Find the job by its ID and update
//     const updatedJob = await Job.findByIdAndUpdate(
//       jobId,
//       {
//         $set: {
//           "jobDetails.details": jobData.editedJob.details,
//           "jobDetails.skills": skillsArray, // Convert to an array
//           "jobDetails.qualifications": cleanArray(
//             jobData.editedJob.qualifications
//           ),
//           "jobDetails.benefits": cleanArray(jobData.editedJob.benefits), // Remove empty values
//           "jobDetails.responsibilities": cleanArray(
//             jobData.editedJob.responsibilities
//           ),
//           "jobDetails.experience": jobData.editedJob.experience,
//           "jobDetails.salary": jobData.editedJob.salary,
//           "jobDetails.jobType": jobData.editedJob.jobType,
//           "jobDetails.location": jobData.editedJob.location,
//           "jobDetails.numberOfOpening": jobData.editedJob.numberOfOpening,
//           "jobDetails.respondTime": jobData.editedJob.respondTime,
//           "jobDetails.duration": jobData.editedJob.duration,
//           "jobDetails.shift": jobData.editedJob.shift,
//           "jobDetails.workPlaceFlexibility": jobData.editedJob.workPlaceFlexibility,
//         },
//       },
//       { new: true, runValidators: true }
//     );

//     if (!updatedJob) {
//       return res.status(404).json({ message: "Job not found" });
//     }

//     res.status(200).json({
//       success: true,
//       message: "Job updated successfully",
//       updatedJob,
//     });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: "Error updating job", error: err.message });
//   }
// };

export const updateJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const jobData = req.body;
    const userId = req.id;
    const companyId = jobData.companyId;

    if (!jobData.editedJob || typeof jobData.editedJob !== "object") {
      return res.status(400).json({
        success: false,
        message: "Job data is required",
      });
    }

    const requiredFields = [
      "details",
      "experience",
      "salary",
      "jobType",
      "location",
      "numberOfOpening",
      "respondTime",
      "duration",
      "workPlaceFlexibility",
    ];

    for (const field of requiredFields) {
      if (
        jobData.editedJob[field] === undefined ||
        jobData.editedJob[field] === null ||
        String(jobData.editedJob[field]).trim() === ""
      ) {
        return res.status(400).json({
          success: false,
          message: `${field} is required`,
        });
      }
    }

    if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid job ID",
      });
    }

    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    // Find the actual job first
    const existingJob = await Job.findById(jobId);

    if (!existingJob) {
      return res.status(404).json({
        success: false,
        message: "Job not found",
      });
    }

    // Check actual company of the job
    const jobCompanyId = existingJob.company?.toString();

    if (!jobCompanyId || jobCompanyId !== companyId.toString()) {
      return res.status(403).json({
        message: "You are not authorized",
        success: false,
      });
    }

    // Check if user is associated with the actual job company
    if (!(await isUserAssociated(jobCompanyId, userId))) {
      return res.status(403).json({
        message: "You are not authorized",
        success: false,
      });
    }

    const skills = jobData.editedJob.skills;

    if (
      (Array.isArray(skills) &&
        skills.filter(
          (skill) =>
            typeof skill === "string" && skill.trim() !== ""
        ).length === 0) ||
      (!Array.isArray(skills) &&
        (typeof skills !== "string" || !skills.trim()))
    ) {
      return res.status(400).json({
        success: false,
        message: "Skills are required",
      });
    }

    const skillsArray = Array.isArray(skills)
      ? skills.filter(
        (skill) =>
          typeof skill === "string" && skill.trim() !== ""
      )
      : skills
        .split(",")
        .map((skill) => skill.trim())
        .filter(Boolean);

    const cleanArray = (arr) =>
      Array.isArray(arr)
        ? arr.filter(
          (item) =>
            typeof item === "string" && item.trim() !== ""
        )
        : [];

    const toQualificationArray = (value) => {
      if (Array.isArray(value)) return cleanArray(value);
      return String(value || "")
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean);
    };

    const updatedJob = await Job.findByIdAndUpdate(
      jobId,
      {
        $set: {
          "jobDetails.details": jobData.editedJob.details,
          "jobDetails.skills": skillsArray,
          "jobDetails.qualifications": toQualificationArray(
            jobData.editedJob.qualifications
          ),
          "jobDetails.benefits": cleanArray(
            jobData.editedJob.benefits
          ),
          "jobDetails.responsibilities": cleanArray(
            jobData.editedJob.responsibilities
          ),
          "jobDetails.experience": jobData.editedJob.experience,
          "jobDetails.salary": jobData.editedJob.salary,
          "jobDetails.jobType": jobData.editedJob.jobType,
          "jobDetails.location": jobData.editedJob.location,
          "jobDetails.numberOfOpening":
            jobData.editedJob.numberOfOpening,
          "jobDetails.respondTime":
            jobData.editedJob.respondTime,
          "jobDetails.duration": jobData.editedJob.duration,
          "jobDetails.shift": jobData.editedJob.shift,
          "jobDetails.workPlaceFlexibility":
            jobData.editedJob.workPlaceFlexibility,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedJob) {
      return res.status(404).json({
        message: "Job not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Job updated successfully",
      updatedJob,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: "Error updating job",
      error: err.message,
    });
  }
};

// this will return stats of job
export const getJobsStatistics = async (req, res) => {
  try {
    const companyId = req.params.id; // Accessing companyId from the URL params
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }
    const userId = req.id; // Assuming the user ID is stored in req.id after authentication

    if (!(await isUserAssociated(companyId, userId))) {
      return res.status(403).json({
        message: "You are not authorized",
        success: false,
      });
    }

    // Get all job IDs associated with the company
    const jobs = await Job.find({ company: companyId }, { _id: 1 });
    const jobIds = jobs.map((job) => job._id);

    // Get the total number of jobs posted by the company
    const totalJobs = jobs.length;

    // Get the number of active jobs posted by the company
    const activeJobs = await Job.countDocuments({
      company: companyId,
      "jobDetails.isActive": true,
    });

    // Get the number of inactive jobs posted by the company
    const inactiveJobs = await Job.countDocuments({
      company: companyId,
      "jobDetails.isActive": false,
    });

    // Get the total number of applicants for the company's jobs
    const totalApplicants = await Application.countDocuments({
      job: { $in: jobIds },
    });

    // Get the number of selected candidates for the company's jobs
    const selectedCandidates = await Application.countDocuments({
      job: { $in: jobIds },
      status: "Shortlisted",
    });

    // Format the response
    const statistics = {
      totalJobs,
      activeJobs,
      inactiveJobs,
      totalApplicants,
      selectedCandidates,
    };

    return res.status(200).json({
      message: "Statistics fetched successfully",
      success: true,
      statistics,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Server error",
      success: false,
      error: err.message,
    });
  }
};

// // Helper function to find and notify matching candidates
async function findAndNotifyMatchingCandidates(job) {
  try {
    const jobSkills = job.jobDetails.skills || [];
    const jobLocation = job.jobDetails.location;
    const MAX_NOTIFICATIONS = 50; // Limit notifications to prevent timeout

    // Find users with matching skills, location, or category preferences
    const matchingUsers = await User.find({
      $or: [
        { "profile.skills": { $in: jobSkills } },
        { "address.city": { $regex: jobLocation, $options: 'i' } },
        { "profile.category": { $in: jobSkills } }
      ]
    }).limit(MAX_NOTIFICATIONS).select('_id profile.skills profile.category address.city');

    if (matchingUsers.length === 0) return;

    // Process notifications asynchronously without blocking
    setImmediate(async () => {
      try {
        const notifications = matchingUsers.map((user) => {
          const userSkills = user.profile?.skills || [];
          const userCategories = user.profile?.category || [];

          const matchingSkills = jobSkills.filter(skill =>
            userSkills.some(userSkill =>
              userSkill.toLowerCase().includes(skill.toLowerCase())
            ) || userCategories.some(category =>
              category.toLowerCase().includes(skill.toLowerCase())
            )
          );

          let matchScore = 30;
          if (matchingSkills.length > 0) {
            matchScore = Math.min(
              Math.round((matchingSkills.length / Math.max(jobSkills.length, 1)) * 100),
              95
            );
          }

          if (user.address?.city &&
            user.address.city.toLowerCase().includes(jobLocation.toLowerCase())) {
            matchScore += 10;
          }



          return {
            recipient: user._id,
            recipientModel: 'User',
            type: 'job-recommendation',
            title: 'New Job Match Found!',
            message: `${job.jobDetails.title} at ${job.jobDetails.companyName} matches your profile (${Math.min(matchScore, 95)}% match)`,
            relatedEntity: job._id,
            relatedEntityModel: 'Job',
            priority: matchScore >= 70 ? 'high' : 'medium',
            actionUrl: `/jobs/${job._id}`,
            metadata: { jobTitle: job.jobDetails.title, companyName: job.jobDetails.companyName, matchScore: Math.min(matchScore, 95), location: job.jobDetails.location, salary: job.jobDetails.salary }
          };
        });

        // Bulk insert notifications
        await Notification.insertMany(notifications);
        console.log(`✅ Notified ${notifications.length} candidates`);
      } catch (error) {
        console.error("Error sending notifications:", error.message);
      }
    });
  } catch (error) {
    console.error("Error finding matching candidates:", error.message);
  }
}

// Helper function to find candidates with 65% or higher job match
// async function findAndNotifyMatchingCandidates(job) {
//   try {
//     const jobSkills = (job.jobDetails.skills || [])
//       .map(skill => String(skill).trim().toLowerCase())
//       .filter(Boolean);

//     const jobLocation = String(job.jobDetails.location || "")
//       .trim()
//       .toLowerCase();

//     const MAX_CANDIDATES = 50;
//     const MATCH_THRESHOLD = 65;

//     console.log("========================================");
//     console.log("🔎 MATCHING CANDIDATES FOR NEW JOB");
//     console.log("Job ID:", job._id);
//     console.log("Job Title:", job.jobDetails.title);
//     console.log("Job Skills:", jobSkills);
//     console.log("Required Match:", `${MATCH_THRESHOLD}%`);
//     console.log("========================================");

//     if (jobSkills.length === 0) {
//       console.log("⚠️ No job skills found. Matching skipped.");
//       return;
//     }

//     // Find possible candidates first
//     const matchingUsers = await User.find({
//       $or: [
//         { "profile.skills": { $exists: true, $ne: [] } },
//         { "profile.category": { $exists: true, $ne: [] } }
//       ]
//     })
//       .limit(MAX_CANDIDATES)
//       .select("_id fullname phone email profile.skills profile.category address.city");

//     if (matchingUsers.length === 0) {
//       console.log("⚠️ No candidates found.");
//       return;
//     }

//     const notifications = [];

//     for (const user of matchingUsers) {
//       const userSkills = (user.profile?.skills || [])
//         .map(skill => String(skill).trim().toLowerCase())
//         .filter(Boolean);

//       const userCategories = Array.isArray(user.profile?.category)
//         ? user.profile.category
//             .map(category => String(category).trim().toLowerCase())
//             .filter(Boolean)
//         : [];

//       const candidateSkills = [
//         ...userSkills,
//         ...userCategories
//       ];

//       if (candidateSkills.length === 0) {
//         continue;
//       }

//       // Find matching skills
//       const matchingSkills = jobSkills.filter(jobSkill =>
//         candidateSkills.some(candidateSkill =>
//           candidateSkill === jobSkill ||
//           candidateSkill.includes(jobSkill) ||
//           jobSkill.includes(candidateSkill)
//         )
//       );

//       // Remove duplicate matches
//       const uniqueMatchingSkills = [...new Set(matchingSkills)];

//       // Calculate skill match percentage
//       let matchScore = Math.round(
//         (uniqueMatchingSkills.length / jobSkills.length) * 100
//       );

//       // Location bonus
//       const candidateCity = String(user.address?.city || "")
//         .trim()
//         .toLowerCase();

//       if (
//         jobLocation &&
//         candidateCity &&
//         candidateCity.includes(jobLocation)
//       ) {
//         matchScore += 10;
//       }

//       // Never allow score above 100
//       matchScore = Math.min(matchScore, 100);

//       console.log(
//         `👤 ${user.fullname || user.email || user._id} → ${matchScore}%`
//       );

//       // ==========================================
//       // ONLY 65% OR ABOVE CANDIDATES ARE SELECTED
//       // ==========================================
//       if (matchScore < MATCH_THRESHOLD) {
//         console.log(
//           `❌ ${user.fullname || user.email || user._id} skipped - ${matchScore}%`
//         );
//         continue;
//       }

//       console.log(
//         `✅ ${user.fullname || user.email || user._id} MATCHED - ${matchScore}%`
//       );

//       notifications.push({
//         recipient: user._id,
//         recipientModel: "User",
//         type: "job-recommendation",
//         title: "New Job Match Found!",
//         message: `${job.jobDetails.title} at ${job.jobDetails.companyName} matches your profile (${matchScore}% match)`,
//         relatedEntity: job._id,
//         relatedEntityModel: "Job",
//         priority: matchScore >= 70 ? "high" : "medium",
//         actionUrl: `/jobs/${job._id}`,
//         metadata: {
//           jobTitle: job.jobDetails.title,
//           companyName: job.jobDetails.companyName,
//           matchScore: matchScore,
//           location: job.jobDetails.location,
//           salary: job.jobDetails.salary,
//           matchingSkills: uniqueMatchingSkills
//         }
//       });

//       // ==========================================
//       // WHATSAPP WILL BE CALLED HERE
//       // ==========================================
//       //
//       // IMPORTANT:
//       // Candidate has passed 65% threshold.
//       // This is the exact place where WhatsApp
//       // message should be sent.
//       //
//       // We will connect your existing WhatsApp
//       // service here after checking its code.
//       //
//       // ==========================================
//     }

//     // No candidate >= 65%
//     if (notifications.length === 0) {
//       console.log("❌ No candidates matched 65% or above.");
//       return;
//     }

//     // Save GreatHire bell notifications
//     await Notification.insertMany(notifications);

//     console.log(
//       `✅ ${notifications.length} candidates matched 65%+ and were notified.`
//     );

//   } catch (error) {
//     console.error(
//       "❌ Error finding matching candidates:",
//       error.message
//     );
//   }
// }

// Helper function to send general job alerts to recent active users
async function sendGeneralJobAlert(job) {
  // Removed to prevent timeout - only skill-based matching is used
}

function computeMatchScore(query, job) {
  if (!query) return null;
  const keywords = query.toLowerCase().split(/\s+/).filter(Boolean);
  const fields = [
    job.jobDetails?.title || "",
    (job.jobDetails?.skills || []).join(" "),
    job.jobDetails?.details || "",
    job.jobDetails?.experience || "",
    job.jobDetails?.location || "",
    job.jobDetails?.companyName || "",
    job.company?.companyName || "",
    job.company?.name || "",
  ].join(" ").toLowerCase();
  const matched = keywords.filter(k => fields.includes(k)).length;
  let score = Math.min(Math.round((matched / keywords.length) * 70) + 20, 95);
  const trimmedLower = query.trim().toLowerCase();
  if (trimmedLower && fields.includes(trimmedLower)) {
    score = Math.min(score + 5, 95);
  }
  return score;
}

export const searchJobs = async (req, res) => {
  try {
    const { query, location, experience, workPlaceFlexibility, jobType, company, page = 1, limit = 20 } = req.query;

    const escapeRegex = (value) =>
      value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const safeQuery =
      typeof query === "string" ? escapeRegex(query.trim()) : "";

    const safeLocation =
      typeof location === "string" ? escapeRegex(location.trim()) : "";

    const safeExperience =
      typeof experience === "string" ? escapeRegex(experience.trim()) : "";

    const safeWorkPlaceFlexibility =
      typeof workPlaceFlexibility === "string"
        ? escapeRegex(workPlaceFlexibility.trim())
        : "";

    const safeJobType =
      typeof jobType === "string" ? escapeRegex(jobType.trim()) : "";

    const isProduction = process.env.NODE_ENV === "production";
    const filter = isProduction ? { "jobDetails.isActive": true } : {};

    if (isProduction) {
      const verifiedIds = await Company.find({ isActive: true }).distinct("_id");
      filter.company = { $in: verifiedIds };
    }
    if (safeQuery) {
      const queryRegex = new RegExp(safeQuery, "i");
      const matchingCompanyIds = await Company.find({
        $or: [
          { companyName: queryRegex },
          { name: queryRegex },
        ],
      }).distinct("_id");

      const orConditions = [
        { "jobDetails.title": { $regex: safeQuery, $options: "i" } },
        { "jobDetails.skills": { $regex: safeQuery, $options: "i" } },
        { "jobDetails.details": { $regex: safeQuery, $options: "i" } },
        { "jobDetails.companyName": { $regex: safeQuery, $options: "i" } },
      ];

      if (matchingCompanyIds && matchingCompanyIds.length > 0) {
        orConditions.push({
          company: {
            $in: matchingCompanyIds,
          },
        });
      }

      const words = query.trim().split(/\s+/).filter(Boolean);
      if (words.length > 1) {
        const wordConditions = await Promise.all(
          words.map(async (word) => {
            const escapedWord = escapeRegex(word);
            const wordRegex = new RegExp(escapedWord, "i");
            const compIds = await Company.find({
              $or: [
                { companyName: wordRegex },
                { name: wordRegex },
              ],
            }).distinct("_id");

            const wordOr = [
              { "jobDetails.title": { $regex: escapedWord, $options: "i" } },
              { "jobDetails.skills": { $regex: escapedWord, $options: "i" } },
              { "jobDetails.details": { $regex: escapedWord, $options: "i" } },
              { "jobDetails.companyName": { $regex: escapedWord, $options: "i" } },
            ];
            if (compIds && compIds.length > 0) {
              wordOr.push({ company: { $in: compIds } });
            }
            return { $or: wordOr };
          })
        );

        orConditions.push({ $and: wordConditions });
      }

      filter.$or = orConditions;
    }

    if (company && typeof company === "string" && company.trim()) {
      const safeCompany = escapeRegex(company.trim());
      const companyRegex = new RegExp(safeCompany, "i");
      const compIds = await Company.find({
        $or: [
          { companyName: companyRegex },
          { name: companyRegex },
        ],
      }).distinct("_id");

      const companyOr = [
        { "jobDetails.companyName": { $regex: safeCompany, $options: "i" } },
      ];
      if (compIds && compIds.length > 0) {
        companyOr.push({ company: { $in: compIds } });
      }

      if (filter.$and) {
        filter.$and.push({ $or: companyOr });
      } else {
        filter.$and = [{ $or: companyOr }];
      }
    }

    if (safeLocation) {
      filter["jobDetails.location"] = {
        $regex: safeLocation,
        $options: "i",
      };
    }

    if (safeWorkPlaceFlexibility) {
      filter["jobDetails.workPlaceFlexibility"] = {
        $regex: safeWorkPlaceFlexibility,
        $options: "i",
      };
    }

    if (safeJobType) {
      filter["jobDetails.jobType"] = {
        $regex: safeJobType,
        $options: "i",
      };
    }

    if (safeExperience) {
      filter["jobDetails.experience"] = {
        $regex: safeExperience,
        $options: "i",
      };
    }

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);

    const currentLimit = Math.min(
      Math.max(parseInt(limit, 10) || 20, 1),
      100
    );

    const skip = (currentPage - 1) * currentLimit;

    const [jobs, total] = await Promise.all([
      Job.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(currentLimit)
        .populate("company", "companyName name logo isActive")
        .populate("application", "applicant autoApplied isAutoApplied matchPercentage")
        .lean(),

      Job.countDocuments(filter),
    ]);

    const results = jobs.map(job => ({
      ...job,
      matchScore: safeQuery
        ? computeMatchScore(query, job)
        : null
    }));
    if (query) results.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));

    return res.status(200).json({
      success: true, total,
      // page: parseInt(page),
      // totalPages: Math.ceil(total / parseInt(limit)),
      page: currentPage,
      totalPages: Math.ceil(total / currentLimit),
      count: results.length, query: query || null, jobs: results,
    });
  } catch (error) {
    console.error("Error searching jobs:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const testAutoApply = async (req, res) => {
  try {
    const { jobId } = req.params;

    if (!jobId || !/^[0-9a-fA-F]{24}$/.test(jobId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid job ID",
      });
    }

    console.log("🧪 Testing Auto Apply for Job:", jobId);

    await autoApply(jobId);

    return res.status(200).json({
      success: true,
      message: "Auto Apply process completed",
      jobId,
    });
  } catch (error) {
    console.error("❌ Test Auto Apply Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
