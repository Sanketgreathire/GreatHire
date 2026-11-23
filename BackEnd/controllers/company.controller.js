// this file help to perform operation upon company
import { Company } from "../models/company.model.js";
import { User } from "../models/user.model.js";
import { Recruiter } from "../models/recruiter.model.js";
import { Job } from "../models/job.model.js";
import { Application } from "../models/application.model.js";
import cloudinary from "../utils/cloudinary.js";
import getDataUri from "../utils/dataUri.js";
import mongoose from "mongoose";
import { BlacklistedCompany } from "../models/blacklistedCompany.model.js";
import { JobSubscription } from "../models/jobSubscription.model.js";
import JobReport from "../models/jobReport.model.js";
import Notification from "../models/notification.model.js";
import {
  isStarterCompany,
  starterUnlimitedJobsUntilDate,
} from "../utils/starterPlan.js";

// this function authenticate a recruiter by a company id mean is recruiter belong to particular company
export const getCandidateInformation = async (req, res) => {
  try {
    // Recruiter id set by the isAuthenticated middleware.
    const userId = req.id;
    const candidateId = req.params.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    if (!candidateId || !/^[0-9a-fA-F]{24}$/.test(candidateId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // ── Server-side access control ──────────────────────────────────────
    // This endpoint returns full candidate PII, so it must never be
    // reachable for free. Exactly two legitimate bases for access:
    //   (1) one of the recruiter's companies spent a credit to unlock this
    //       candidate — ledger written atomically by deductCandidateCredit; or
    //   (2) the candidate applied to a job owned by one of those companies —
    //       the applicant flows are free by design (shouldDeductCredit={false}).
    // The browser's localStorage unlock list is a UI hint only and is never
    // trusted here.
    const companies = await Company.find({ "userId.user": userId })
      .select("_id unlockedCandidateIds")
      .lean();

    const companyIds = companies.map((c) => c._id);
    const unlocked =
      companies.length > 0 &&
      companies.some((c) =>
        (c.unlockedCandidateIds || []).some((id) => id.toString() === candidateId)
      );

    let authorized = unlocked;

    if (!authorized && companyIds.length > 0) {
      const ownJobIds = (
        await Job.find({ company: { $in: companyIds } }).select("_id").lean()
      ).map((j) => j._id);

      if (ownJobIds.length > 0) {
        authorized = Boolean(
          await Application.exists({
            applicant: candidateId,
            job: { $in: ownJobIds },
          })
        );
      }
    }

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "Unlock this candidate with a credit first.",
      });
    }

    const user = await User.findById(candidateId).select("-password");

    if (!user) {
      return res.status(404).json({ success: false, message: "Candidate not found" });
    }

    return res.status(200).json({ success: true, candidate: user });
  } catch (error) {
    console.error("Error fetching candidate information:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const isUserAssociated = async (companyId, userId) => {
  try {
    // Find the company by its ID
    const company = await Company.findById(companyId);
    if (!company) {
      // Return false instead of throwing error
      return false;
    }

    // Check if the user is associated with the company.
    // company.userId is expected to be an array of objects where each object has a `user` field.
    const isAssociated = company.userId.some(
      (userObj) => userObj.user.toString() === userId
    );
    if (!isAssociated) {
      // The user is not associated with the company.
      return false;
    }

    // Now, check if the recruiter (user) is active.
    const recruiter = await Recruiter.findById(userId);
    if (!recruiter) {
      return false;
    }

    // Return true only if the recruiter is active.
    return recruiter.isActive;
  } catch (err) {
    console.error("Error in recruiter validation:", err);
    return false;
  }
};

// Membership-only check — does NOT require isActive.
// Used for plan purchase so unverified recruiters can still buy a plan.
export const isUserAssociatedForPlan = async (companyId, userId) => {
  try {
    const company = await Company.findById(companyId);
    if (!company) return false;

    const isAssociated = company.userId.some(
      (userObj) => userObj.user.toString() === userId
    );
    if (!isAssociated) return false;

    const recruiter = await Recruiter.findById(userId);
    return !!recruiter;
  } catch (err) {
    console.error("Error in plan association check:", err);
    return false;
  }
};

// this controller create the company
export const registerCompany = async (req, res) => {
  try {
    const {
      companyName,
      companyWebsite,
      industry,
      streetAddress,
      city,
      state,
      country,
      postalCode,
      email,
      phone,
      CIN,
      recruiterPosition,
      userEmail,
    } = req.body;
    //  Added validations here for create company fields

    if (!companyName || companyName.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: "Company name must be at least 2 characters long.",
      });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "A valid company email is required.",
      });
    }

    if (!phone || !/^\d{10}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "Phone number must be exactly 10 digits.",
      });
    }

    // if (!CIN) {
    // return res.status(400).json({
    //   success: false,
    //   message: "CIN is required.",
    // });
    // }

    // CIN Optional Validation
    if (CIN && CIN.trim() !== "") {
      const cinPattern = /^[A-Z]{1}\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;

      if (!cinPattern.test(CIN)) {
        let errorMessage = "Invalid CIN format. ";

        if (CIN.length !== 21) {
          errorMessage += `CIN must be exactly 21 characters long (you entered ${CIN.length}). `;
        }
        if (!/^[A-Z]/.test(CIN)) {
          errorMessage += "First character must be an uppercase letter. ";
        }
        if (!/^[A-Z]\d{5}/.test(CIN)) {
          errorMessage += "Characters 2–6 must be digits. ";
        }
        if (!/^[A-Z]\d{5}[A-Z]{2}/.test(CIN)) {
          errorMessage += "Characters 7–8 must be uppercase letters (state code). ";
        }
        if (!/^[A-Z]\d{5}[A-Z]{2}\d{4}/.test(CIN)) {
          errorMessage += "Characters 9–12 must be digits (incorporation year). ";
        }
        if (!/^[A-Z]\d{5}[A-Z]{2}\d{4}[A-Z]{3}/.test(CIN)) {
          errorMessage += "Characters 13–15 must be uppercase letters (company type). ";
        }
        if (!/^[A-Z]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(CIN)) {
          errorMessage += "Characters 16–21 must be digits (registration number). ";
        }

        return res.status(400).json({
          success: false,
          message: errorMessage.trim(),
        });
      }

      // Check uniqueness only if CIN provided
      const existingCIN = await Company.findOne({ CIN });
      if (existingCIN) {
        return res.status(400).json({
          message: "CIN is already registered.",
          success: false,
        });
      }
    }

    if (companyWebsite && !/^https?:\/\/.+\..+/.test(companyWebsite)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid website URL (e.g. https://example.com).",
      });
    }

    if (!industry) {
      return res.status(400).json({
        success: false,
        message: "Industry is required.",
      });
    }

    if (!streetAddress || !city || !state || !country || !postalCode) {
      return res.status(400).json({
        success: false,
        message: "Complete company address is required.",
      });
    }

    //console.log(req.body);   //for testing purpose

    const adminEmail = userEmail;
    // CIN validation function
    // const  isValidCIN = (cin) => {
    //   const cinRegex = /^[A-Z]{1}\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
    //   return cinRegex.test(cin);
    // };

    //console.log("is valid true otherwise false :"+isValidCIN(CIN));             //for testing purpose

    // CIN is unique number of a any bussiness
    // if (!isValidCIN(CIN)) {
    //   return res.status(400).json({
    //     message: "Invalid CIN format.",
    //     success: false,
    //   });
    // }

    // Check if any unique field exists in the BlacklistedCompany collection
    const blacklistQuery = {
      $or: [{ companyName }, { email }, { adminEmail }],
    };

    if (CIN && CIN.trim() !== "") {
      blacklistQuery.$or.push({ CIN });
    }

    const isBlacklisted = await BlacklistedCompany.findOne(blacklistQuery);


    //console.log("is blacklisted true otherwise false :"+isBlacklisted);             //for testing purpose

    if (isBlacklisted) {
      return res.status(400).json({
        message: "Company Blacklisted",
        success: false,
      });
    }

    // Check if a company already exists with this email and CIN
    let company = await Company.findOne({ email, adminEmail, CIN });

    //console.log("is company already existed true otherwise false :"+company);             //for testing purpose
    const existingEmail = await Company.findOne({ email });
    if (existingEmail) {
      return res.status(400).json({
        message: "Email is already used by another company.",
        success: false,
      });
    }

    const existingPhone = await Company.findOne({ phone });
    if (existingPhone) {
      return res.status(400).json({
        message: "Phone number is already used by another company.",
        success: false,
      });
    }
    // Check if company name already exists
    const existingCompanyName = await Company.findOne({ companyName });
    if (existingCompanyName) {
      return res.status(400).json({
        message: "Company name is already registered.",
        success: false,
      });
    }

    // Check if company website already exists (only if provided)
    if (companyWebsite) {
      const existingWebsite = await Company.findOne({ companyWebsite });
      if (existingWebsite) {
        return res.status(400).json({
          message: "Company website is already registered.",
          success: false,
        });
      }
    }

    // Check if industry already exists
    // const existingIndustry = await Company.findOne({ industry });
    // if (existingIndustry) {
    //   return res.status(400).json({
    //     message: "Industry is already registered with another company.",
    //     success: false,
    //   });
    // }

    // Check if a recruiter exists with this email
    let recruiter = await Recruiter.findOne({ "emailId.email": userEmail });

    //console.log("is recruiter not found true otherwise false :"+recruiter);             //for testing purpose

    if (!recruiter) {
      return res.status(404).json({
        message: "Recruiter not found.",
        success: false,
      });
    }

    recruiter.position = recruiterPosition;
    recruiter.isCompanyCreated = true;
    recruiter.isCompanyDetailsCompleted = true;
    recruiter.reminderEmailSent = true; // Stop further reminders
    await recruiter.save();

    let cloudResponse;
    const { businessFile } = req.files;
    if (businessFile && businessFile.length > 0) {
      // Convert file to a URI
      const fileUri = getDataUri(businessFile[0]);

      // Upload to Cloudinary
      cloudResponse = await cloudinary.uploader.upload(fileUri.content);
    }
    // Create a new company if it doesn't exist
    company = await Company.create({
      companyName,
      companyWebsite,
      industry,
      email,
      adminEmail: userEmail,
      phone,
      CIN: CIN && CIN.trim() !== "" ? CIN : undefined,
      userId: [{ user: recruiter._id, isVerified: 0 }], // Add recruiter with `isVerified: false`
      address: {
        streetAddress,
        city,
        state,
        country,
        postalCode,
      },
      businessFile: cloudResponse ? cloudResponse.secure_url : undefined,
      businessFileName: businessFile ? businessFile[0].originalname : undefined,
      maxJobPosts: null,
      freePlanExpiry: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      starterUnlimitedJobsUntil: starterUnlimitedJobsUntilDate(),
    });

    return res.status(201).json({
      message: "Company registered successfully.",
      // company,
      // recruiter,
      success: true,
    });
  } catch (error) {
    console.error("Error in registering company:", error);
    return res.status(500).json({
      message: "Internal Server Error",
      success: false,
    });
  }
};


//get  company by company id ...
// export const getCompanyById = async (req, res) => {
//   try {
//     const { companyId } = req.body;
//     // find company by company id
//     const company = await Company.findById(companyId);
//     if (!company) {
//       return res.status(404).json({
//         message: "Company not found.",
//         Success: false,
//       });
//     }
//     company.hasSubscription = true;
//     await company.save();

//     res.status(200).json({ message: "Subscription activated successfully" });
//   } catch (error) {
//     console.log(error);
//   }
// };

// Fixed version - Just fetch company details
export const getCompanyById = async (req, res) => {
  try {
    const { companyId } = req.body;

    // Validate companyId
    if (!companyId) {
      return res.status(400).json({
        message: "Company ID is required.",
        success: false,
      });
    }

    if (!/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        message: "Invalid company ID.",
        success: false,
      });
    }

    // Find company by ID
    const company = await Company.findById(companyId);

    if (!company) {
      return res.status(404).json({
        message: "Company not found.",
        success: false,
      });
    }

    // Apply custom credits if they exist
    const companyData = company.toObject();
    if (companyData.customCreditsForJobs !== null && companyData.customCreditsForJobs !== undefined) {
      companyData.creditedForJobs = companyData.customCreditsForJobs;
    }
    if (companyData.customCreditsForCandidates !== null && companyData.customCreditsForCandidates !== undefined) {
      companyData.creditedForCandidates = companyData.customCreditsForCandidates;
    }
    if (companyData.customMaxJobPosts !== null && companyData.customMaxJobPosts !== undefined) {
      companyData.maxJobPosts = companyData.customMaxJobPosts;
    }

    if (isStarterCompany(company) && !company.starterUnlimitedJobsUntil) {
      const until = starterUnlimitedJobsUntilDate();
      company.starterUnlimitedJobsUntil = until;
      await company.save();
      companyData.starterUnlimitedJobsUntil = until;
    }

    // Return company details
    return res.status(200).json({
      success: true,
      company: companyData,
      message: "Company details fetched successfully",
    });

  } catch (error) {
    console.error("Error fetching company by ID:", error);
    return res.status(500).json({
      message: "Internal Server Error",
      success: false,
    });
  }
};

// Separate controller for activating subscription
export const activateCompanySubscription = async (req, res) => {
  try {
    const { companyId } = req.body;

    if (!companyId) {
      return res.status(400).json({
        message: "Company ID is required.",
        success: false,
      });
    }

    const company = await Company.findById(companyId);

    if (!company) {
      return res.status(404).json({
        message: "Company not found.",
        success: false,
      });
    }

    company.hasSubscription = true;
    await company.save();

    return res.status(200).json({
      success: true,
      message: "Subscription activated successfully",
    });

  } catch (error) {
    console.error("Error activating subscription:", error);
    return res.status(500).json({
      message: "Internal Server Error",
      success: false,
    });
  }
};

// Activate the 3-day free trial for a Starter (FREE) plan company.
// Unlocks paid-tier limits (unlimited jobs, advanced/location filters, AI
// auto-scoring, etc.) for 3 days — no card required. AI Sourcing is
// intentionally excluded: it stays gated on `hasSubscription`, which this
// never touches. One trial per company, ever.
export const activateTrial = async (req, res) => {
  try {
    const userId = req.id;
    const company = await Company.findOne({
      userId: { $elemMatch: { user: userId } },
    });

    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    if (company.hasSubscription) {
      return res.status(400).json({
        success: false,
        message: "You already have a paid plan — the trial is only for Starter plan companies.",
      });
    }

    if (company.hasUsedTrial) {
      return res.status(400).json({
        success: false,
        message: "You have already used your free trial.",
      });
    }

    const now = new Date();
    company.trialActive = true;
    company.trialStartedAt = now;
    company.trialExpiresAt = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    company.hasUsedTrial = true;
    await company.save();

    return res.status(200).json({
      success: true,
      message: "Your 10-day free trial is now active. Enjoy all premium features!",
      company,
    });
  } catch (error) {
    console.error("Error activating trial:", error);
    return res.status(500).json({ success: false, message: "Failed to activate trial." });
  }
};

// this controller return the company according to recruiter id mean which recruiter belong to which recruiter
export const companyByUserId = async (req, res) => {
  const { userId } = req.body; // recrutier id

  try {
    // Validate userId
    if (!userId) {
      return res.status(400).json({ message: "User ID is required." });
    }

    if (!/^[0-9a-fA-F]{24}$/.test(userId)) {
      return res.status(400).json({
        message: "Invalid user ID.",
        success: false,
      });
    }

    // Query the company where userId matches
    const company = await Company.findOne({
      userId: { $elemMatch: { user: new mongoose.Types.ObjectId(userId) } },
    });

    if (company) {
      if (isStarterCompany(company) && !company.starterUnlimitedJobsUntil) {
        company.starterUnlimitedJobsUntil = starterUnlimitedJobsUntilDate();
        await company.save();
      }
      return res.status(200).json({ success: true, company });
    } else {
      return res.status(404).json({
        success: false,
        message: "Company not found for the given user ID.",
      });
    }
  } catch (err) {
    console.error(`Error in fetching company by user ID: ${err}`);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error." });
  }
};
//update company details
export const updateCompany = async (req, res) => {
  try {
    const { companyWebsite, address, industry, email, phone } = req.body;
    const companyId = req.params.id;
    const userId = req.id;

    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    if (!(await isUserAssociated(companyId, userId))) {
      return res
        .status(403)
        .json({ message: "You are not authorized", success: false });
    }

    const company = await Company.findById(companyId);
    // Update only provided fields
    if (companyWebsite !== undefined) company.companyWebsite = companyWebsite;
    if (address !== undefined) company.address = address;
    if (industry !== undefined) company.industry = industry;
    if (email !== undefined) company.email = email;
    if (phone !== undefined) company.phone = phone;

    // Save the updated company document
    const updatedCompany = await company.save();

    return res.status(200).json({
      company: updatedCompany,
      message: "Company information updated.",
      success: true,
    });
  } catch (error) {
    console.error("Error updating company:", error);
    return res.status(500).json({
      message: "An error occurred while updating the company.",
      success: false,
    });
  }
};

// this controller update the admin of a company. There is be a single admin of a company always and only admin can select a recruiter as admin from his / her company
// export const changeAdmin = async (req, res) => {
//   const { email, companyId, adminEmail } = req.body;
//   const userId = req.id;

//   if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
//   return res.status(400).json({
//     success: false,
//     message: "Invalid company ID",
//   });
// }

//   try {
//     // Find the company by ID
//     const company = await Company.findById(companyId);

//     if (!company) {
//       return res.status(404).json({
//         message: "Company not found.",
//         success: false,
//       });
//     }

//     // Check if the userEmail is equal to the company's admin email
//     if (email !== company.adminEmail) {
//       return res.status(403).json({
//         message: "You are not authorized to change the admin.",
//         success: false,
//       });
//     }

//     // Check if the userId exists in the company's userId array
//     const userExists = company.userId.some(
//       (user) => user.user.toString() === userId
//     );

//     if (!userExists) {
//       return res.status(404).json({
//         message: "You are not found in the company.",
//         success: false,
//       });
//     }

//     // Change the company's admin email
//     company.adminEmail = adminEmail;
//     await company.save();

//     return res.status(200).json({
//       message: "Admin email changed successfully.",
//       success: true,
//     });
//   } catch (error) {
//     console.error("Error changing admin:", error);
//     return res.status(500).json({
//       message: "Internal Server Error",
//       success: false,
//     });
//   }
// };

export const changeAdmin = async (req, res) => {
  try {
    const { companyId, adminEmail } = req.body;
    const userId = req.id;

    // Validate company ID
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    // Validate new admin email
    if (
      !adminEmail ||
      typeof adminEmail !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid admin email",
      });
    }

    const company = await Company.findById(companyId).select(
      "userId adminEmail"
    );

    if (!company) {
      return res.status(404).json({
        message: "Company not found.",
        success: false,
      });
    }

    // Find currently logged-in recruiter
    const currentRecruiter = await Recruiter.findById(userId).select(
      "emailId"
    );

    if (!currentRecruiter) {
      return res.status(404).json({
        message: "Current recruiter not found.",
        success: false,
      });
    }

    const currentAdminEmail = currentRecruiter.emailId?.email;

    // Verify logged-in user is the current company admin
    if (
      !currentAdminEmail ||
      currentAdminEmail.toLowerCase() !== company.adminEmail?.toLowerCase()
    ) {
      return res.status(403).json({
        message: "Only the current admin can change the admin.",
        success: false,
      });
    }

    // Find new admin
    const newAdmin = await Recruiter.findOne({
      "emailId.email": adminEmail.trim(),
    }).select("_id emailId");

    if (!newAdmin) {
      return res.status(404).json({
        message: "New admin recruiter not found.",
        success: false,
      });
    }

    // Verify new admin belongs to this company
    const newAdminBelongsToCompany = company.userId.some(
      (user) => user.user.toString() === newAdmin._id.toString()
    );

    if (!newAdminBelongsToCompany) {
      return res.status(403).json({
        message: "New admin must belong to this company.",
        success: false,
      });
    }

    // Change admin
    company.adminEmail = newAdmin.emailId.email;
    await company.save();

    return res.status(200).json({
      message: "Admin email changed successfully.",
      success: true,
    });
  } catch (error) {
    console.error("Error changing admin:", error);

    return res.status(500).json({
      message: "Internal Server Error",
      success: false,
    });
  }
};

// return current job plan if company purchased
export const getCurrentPlan = async (req, res) => {
  try {
    const companyId = req.params.id;
    const userId = req.id;

    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    const company = await Company.findById(companyId).select("userId").lean();
    if (!company) return res.status(404).json({ message: "Company not found", success: false });
    const belongs = company.userId.some(u => u.user.toString() === userId);
    if (!belongs) return res.status(403).json({ message: "You are not authorized", success: false });

    const currentPlan = await JobSubscription.findOne({
      company: companyId,
      status: "Active",
    }).sort({ purchaseDate: -1 })
      .select("jobBoost expiryDate planName price gstAmount totalPaid status purchaseDate creditedForJobs creditedForCandidates")
      .lean();

    res.status(200).json({
      success: true,
      message: "Current active plan retrieved successfully",
      plan: currentPlan,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// This controller will help to get candidate data — recruiter can find users/candidates
// Common English stopwords excluded from job-description keyword extraction
const JD_STOPWORDS = new Set([
  "the", "and", "for", "are", "with", "you", "your", "will", "have", "has",
  "this", "that", "from", "our", "who", "able", "can", "must", "should",
  "work", "working", "role", "job", "team", "years", "year", "experience",
  "strong", "good", "excellent", "knowledge", "skills", "skill", "using",
  "well", "into", "such", "than", "they", "them", "also", "not", "any",
  "all", "etc", "including", "responsible", "responsibilities", "requirements",
]);

const extractKeywords = (text) =>
  [...new Set(
    (text || "")
      .toLowerCase()
      .split(/[^a-z0-9+.#]+/)
      .filter((w) => w.length >= 3 && !JD_STOPWORDS.has(w))
  )];

export const getCandidateData = async (req, res) => {
  try {
    const {
      jobTitle, experience, salaryBudget, gender, qualification,
      lastActive, location, skills, companyId,
      designation, minExp, maxExp, jobDescription,
    } = req.body;

    const userId = req.id;

    // Validate authenticated user
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // Validate company ID
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    // Validate experience range
    if (minExp !== undefined && minExp !== null) {
      const min = Number(minExp);
      if (!Number.isFinite(min) || min < 0) {
        return res.status(400).json({ success: false, message: "Invalid minimum experience" });
      }
    }

    if (maxExp !== undefined && maxExp !== null) {
      const max = Number(maxExp);
      if (!Number.isFinite(max) || max < 0) {
        return res.status(400).json({ success: false, message: "Invalid maximum experience" });
      }
    }

    if (minExp !== undefined && maxExp !== undefined && Number(minExp) > Number(maxExp)) {
      return res.status(400).json({ success: false, message: "Minimum experience cannot be greater than maximum experience" });
    }

    // Validate last active days
    if (lastActive !== undefined && lastActive !== null) {
      const days = Number(lastActive);
      if (!Number.isInteger(days) || days < 0) {
        return res.status(400).json({ success: false, message: "Invalid last active value" });
      }
    }

    // Validate job description
    if (jobDescription !== undefined && jobDescription !== null) {
      if (typeof jobDescription !== "string") {
        return res.status(400).json({ success: false, message: "Job description must be a string" });
      }
      if (jobDescription.length > 5000) {
        return res.status(400).json({ success: false, message: "Job description must be within 5000 characters" });
      }
    }

    // Fast auth check
    const company = await Company.findById(companyId).select("userId hasSubscription").lean();
    if (!company) return res.status(403).json({ message: "Company not found", success: false });
    const belongs = company.userId.some(u => u.user.toString() === userId);
    if (!belongs) return res.status(403).json({ message: "You are not authorized", success: false });

    const escapeRegex = (str) =>
      typeof str === "string" ? str.replace(/[-[\]{}()*+?.,\\^$|#\s><]/g, "\\$&") : "";

    const query = {};
    const orConditions = []; // 👈 We use this to group Title + Skills + Location

    // ── Job Title / Designation ─────────────────────────────────────────
    // Job Title is a universal search: the candidate's name, their current /
    // most-recent role, the role they applied with (the legacy
    // profile.experience.jobProfile written by the apply form), their skills,
    // and — crucially — anyone who APPLIED to a matching-titled job. The role
    // applied for is never written to the candidate profile (ApplyForm
    // prefills jobTitle from the candidate's own profile, not from the job),
    // so it only exists on jobs + applications. Designation stays profile-
    // only. Every clause is OR'd inside $and so it composes safely with the
    // location filter's top-level $or below.
    const titleRegex = jobTitle?.trim()
      ? new RegExp(escapeRegex(jobTitle.trim()), "i")
      : null;
    const designationRegex = designation?.trim()
      ? new RegExp(escapeRegex(designation.trim()), "i")
      : null;

    // Significant words of a term: 3+ chars only, so a stray "AI" or "C#"
    // never becomes an over-broad alternation. A term made only of short
    // words yields [] and falls back to the plain phrase regex below.
    const significantWords = (text) =>
      text.trim().split(/\s+/).filter((word) => word.length > 2);

    // Fields a Job Title may match on a candidate, and the narrower set a
    // Designation may match (profile-only by design).
    const titleFields = [
      "fullname",
      "profile.experiences.jobProfile",
      "profile.experience.jobProfile",
      "profile.skills",
    ];
    const designationFields = [
      "profile.experiences.jobProfile",
      "profile.experience.jobProfile",
    ];

    // Word-AND matching — the same shape searchJobs uses in
    // job.controller.js ("update candidate search to match job"): every word
    // must be present, but each word may sit in a different field, so
    // "Frontend React Developer" still finds a "React Developer" who lists
    // "Frontend" as a skill instead of demanding the exact contiguous
    // phrase. A single word reduces to the previous phrase match, and the
    // phrase is always a subset of this, so nothing previously matched is
    // lost. Kept in $and (not the location filter's top-level $or) so a
    // title never overrides the location filter.
    const wordsClause = (words, fields) => ({
      $and: words.map((word) => {
        const wordRegex = new RegExp(escapeRegex(word), "i");
        return { $or: fields.map((field) => ({ [field]: wordRegex })) };
      }),
    });

    const titleWords = significantWords(jobTitle || "");
    const designationWords = significantWords(designation || "");

    // Resolve "applied for this role" to candidate ids (two cheap distinct()
    // calls; empty when no job title matches, contributing no $and branch).
    // Job titles are matched word-by-word as well, so "Frontend React
    // Developer" also picks up applicants of a "React Developer" job.
    let appliedToRole = [];
    if (titleRegex) {
      const matchingJobIds = await Job.distinct(
        "_id",
        titleWords.length
          ? {
              $and: titleWords.map((word) => ({
                "jobDetails.title": new RegExp(escapeRegex(word), "i"),
              })),
            }
          : { "jobDetails.title": titleRegex }
      );
      if (matchingJobIds.length) {
        appliedToRole = await Application.distinct("applicant", {
          job: { $in: matchingJobIds },
        });
      }
    }

    if (titleRegex || designationRegex) {
      const titleClauses = [];

      if (titleRegex) {
        titleClauses.push({
          $or: [
            ...(titleWords.length
              ? [wordsClause(titleWords, titleFields)]
              : [
                  {
                    $or: titleFields.map((field) => ({ [field]: titleRegex })),
                  },
                ]),
            ...(appliedToRole.length ? [{ _id: { $in: appliedToRole } }] : []),
          ],
        });
      }

      if (designationRegex) {
        titleClauses.push(
          designationWords.length
            ? wordsClause(designationWords, designationFields)
            : {
                $or: designationFields.map((field) => ({
                  [field]: designationRegex,
                })),
              }
        );
      }

      query.$and = [...(query.$and || []), ...titleClauses];
    }

    // 2. Skills Matching
    if (skills) {
      const skillArray = (Array.isArray(skills) ? skills : skills.split(","))
        .map(s => s.trim()).filter(Boolean);
      if (skillArray.length > 0) {
        orConditions.push({
          "profile.skills": {
            $in: skillArray.map(s => new RegExp(`^${escapeRegex(s)}$`, "i")),
          },
        });
      }
    }

    // 3. Location Matching (Fixed: no longer overwrites the $or array)
    if (location) {
      const locationRegex = new RegExp(escapeRegex(location.trim()), "i");
      orConditions.push({ "address.city": locationRegex });
      orConditions.push({ "address.state": locationRegex });
    }

    // Combine all "OR" conditions
    if (orConditions.length > 0) {
      query.$or = orConditions;
    }

    // Apply strict AND filters
    if (experience) {
      query["profile.experiences.duration"] = experience;
    }

    // Note: profile.expectedCTC is not stored in the User schema;
    // skip this filter to avoid returning zero results.
    // if (salaryBudget) {
    //   query["profile.expectedCTC"] = salaryBudget;
    // }

    if (gender) {
      query["profile.gender"] = new RegExp(`^${escapeRegex(gender)}$`, "i");
    }

    if (qualification) {
      query["profile.qualification"] = new RegExp(
        `^${escapeRegex(qualification)}$`,
        "i"
      );
    }

    if (lastActive) {
      const daysAgo = parseInt(lastActive);
      if (!isNaN(daysAgo)) {
        const sinceDate = new Date();
        sinceDate.setDate(sinceDate.getDate() - daysAgo);
        query["updatedAt"] = { $gte: sinceDate };
      }
    }

    const LIMIT = 200;
    const now = new Date();
    const hasExpRange = minExp !== undefined || maxExp !== undefined;
    const jdTrimmed = company.hasSubscription ? jobDescription?.trim() : undefined;

    let candidates = await User.find(query)
      .select({
        fullname: 1,
        "profile.experiences": { $slice: 1 }, // only first experience
        "profile.skills": 1,
        "profile.expectedCTC": 1,
        "profile.profilePhoto": 1,
        "profile.qualification": 1,
        "profile.otherQualification": 1,
        collegeName: 1,
        updatedAt: 1,
        address: 1,
        isProfileBoosted: 1,
      })
      .sort({ isProfileBoosted: -1, updatedAt: -1 })
      .limit(hasExpRange || jdTrimmed ? LIMIT * 2 : LIMIT)
      .lean();

    // Min/Max Experience — filter in-memory
    if (hasExpRange) {
      const min = minExp !== undefined ? parseFloat(minExp) : null;
      const max = maxExp !== undefined ? parseFloat(maxExp) : null;
      candidates = candidates.filter((c) => {
        const raw = c.profile?.experiences?.[0]?.duration;
        const years = raw ? parseFloat(String(raw).match(/[\d.]+/)?.[0]) : NaN;
        if (Number.isNaN(years)) return false;
        if (min !== null && years < min) return false;
        if (max !== null && years > max) return false;
        return true;
      });
    }

    // Job Description — rank by keyword overlap
    let mode = "filter_matched";
    if (jdTrimmed) {
      const jdKeywords = extractKeywords(jdTrimmed);
      candidates = candidates
        .map((c) => {
          if (!jdKeywords.length) return { ...c, matchScore: null };
          const candidateSkills = (c.profile?.skills || []).map((s) => s.toLowerCase());
          const candidateTitle = (c.profile?.experiences?.[0]?.jobProfile || "").toLowerCase();
          const matched = jdKeywords.filter(
            (kw) => candidateSkills.some((s) => s.includes(kw) || kw.includes(s)) || candidateTitle.includes(kw)
          );
          const matchScore = Math.round((matched.length / jdKeywords.length) * 100);
          return { ...c, matchScore };
        })
        .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));
      mode = "jd_matched";
    }

    candidates = candidates.slice(0, LIMIT);

    const enhancedCandidates = candidates.map((candidate) => {
      const diffMs = now - new Date(candidate.updatedAt);
      const diffDays = Math.floor(diffMs / 86400000);
      const diffHours = Math.floor((diffMs % 86400000) / 3600000);
      return {
        ...candidate,
        daysAgoLastActive: diffDays,
        hoursAgoLastActive: diffHours,
        lastActiveAgo: `${diffDays} day${diffDays !== 1 ? "s" : ""} ${diffHours} hour${diffHours !== 1 ? "s" : ""} ago`,
      };
    });

    res.status(200).json({ success: true, candidates: enhancedCandidates, mode });
  } catch (error) {
    console.error("Error fetching candidate data:", error);
    res.status(500).json({ message: "Internal Server Error", error });
  }
};


// if recruiter viewing applicant details, deduct 1 credit
export const deductCandidateCredit = async (req, res) => {
  try {
    const { companyId, amount = 1, candidateId } = req.body;
    const userId = req.id;

    // Validate company ID
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    // Validate amount
    if (!Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Amount must be a positive integer",
      });
    }

    // Optional — the Find Candidates flow passes it so the unlock can be
    // recorded server-side; callers that don't simply deduct as before.
    const hasCandidate = Boolean(candidateId);
    if (hasCandidate && !/^[0-9a-fA-F]{24}$/.test(candidateId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid candidate ID",
      });
    }

    // Check company and user authorization
    const company = await Company.findById(companyId)
      .select("userId creditedForCandidates unlockedCandidateIds")
      .lean();

    if (!company) {
      return res.status(404).json({
        message: "Company not found",
        success: false,
      });
    }

    const belongs = company.userId.some(
      (u) => u.user.toString() === userId.toString()
    );

    if (!belongs) {
      return res.status(403).json({
        message: "You are not authorized",
        success: false,
      });
    }

    const alreadyUnlocked =
      hasCandidate &&
      (company.unlockedCandidateIds || []).some(
        (id) => id.toString() === candidateId
      );

    // Already unlocked → free. Never charge twice for the same candidate.
    if (alreadyUnlocked) {
      return res.status(200).json({
        success: true,
        alreadyUnlocked: true,
        remainingCredits: company.creditedForCandidates,
        message: "Candidate already unlocked",
      });
    }

    // Atomic credit deduction. When a candidateId is supplied the unlock is
    // recorded in the SAME update, guarded by $ne so two concurrent clicks
    // can only ever charge once.
    const filter = {
      _id: companyId,
      creditedForCandidates: { $gte: amount },
    };
    const update = { $inc: { creditedForCandidates: -amount } };

    if (hasCandidate) {
      filter.unlockedCandidateIds = { $ne: candidateId };
      update.$addToSet = { unlockedCandidateIds: candidateId };
    }

    const updatedCompany = await Company.findOneAndUpdate(filter, update, {
      new: true,
    }).select("creditedForCandidates unlockedCandidateIds");

    if (!updatedCompany) {
      // Either the balance is too low or a concurrent request already
      // unlocked this candidate — re-read to tell the two apart.
      if (hasCandidate) {
        const current = await Company.findById(companyId)
          .select("creditedForCandidates unlockedCandidateIds")
          .lean();
        const nowUnlocked =
          current &&
          (current.unlockedCandidateIds || []).some(
            (id) => id.toString() === candidateId
          );

        if (nowUnlocked) {
          return res.status(200).json({
            success: true,
            alreadyUnlocked: true,
            remainingCredits: current.creditedForCandidates,
            message: "Candidate already unlocked",
          });
        }
      }

      return res.status(400).json({
        message: "Insufficient candidate credits. Please purchase a plan.",
        success: false,
      });
    }

    return res.status(200).json({
      success: true,
      alreadyUnlocked: false,
      remainingCredits: updatedCompany.creditedForCandidates,
      message: "Credit deducted successfully",
    });
  } catch (error) {
    console.error("Error deducting candidate credit:", error);

    return res.status(500).json({
      message: "Internal Server Error",
      success: false,
    });
  }
};

// if recruiter finding the candidate and if they view the resume of candidate then one credit decrease
// export const decreaseCandidateCredits = async (req, res) => {
//   try {
//     const companyId = req.params.id;
//     const userId = req.id;

//     const company = await Company.findById(companyId).select("userId creditedForCandidates").lean();
//     if (!company) return res.status(404).json({ message: "Company not found", success: false });

//     const belongs = company.userId.some(u => u.user.toString() === userId);
//     if (!belongs) return res.status(403).json({ message: "You are not authorized", success: false });

//     if (company.creditedForCandidates <= 0) {
//       return res.status(400).json({ message: "Insufficient credits", success: false });
//     }

//     await Company.findByIdAndUpdate(companyId, { $inc: { creditedForCandidates: -1 } });

//     return res.status(200).json({ success: true, remainingCredits: company.creditedForCandidates - 1 });
//   } catch (error) {
//     console.error("Error decreasing candidate credits:", error);
//     res.status(500).json({ message: "Internal Server Error", success: false, error: error.message });
//   }
// };

export const decreaseCandidateCredits = async (req, res) => {
  try {
    const companyId = req.params.id;
    const userId = req.id;

    // Validate company ID
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    // Check company and authorization
    const company = await Company.findById(companyId)
      .select("userId")
      .lean();

    if (!company) {
      return res.status(404).json({
        message: "Company not found",
        success: false,
      });
    }

    const belongs = company.userId.some(
      (u) => u.user.toString() === userId.toString()
    );

    if (!belongs) {
      return res.status(403).json({
        message: "You are not authorized",
        success: false,
      });
    }

    // Atomic deduction: only deduct if at least 1 credit exists
    const updatedCompany = await Company.findOneAndUpdate(
      {
        _id: companyId,
        creditedForCandidates: { $gte: 1 },
      },
      {
        $inc: { creditedForCandidates: -1 },
      },
      {
        new: true,
      }
    ).select("creditedForCandidates");

    if (!updatedCompany) {
      return res.status(400).json({
        message: "Insufficient credits",
        success: false,
      });
    }

    return res.status(200).json({
      success: true,
      remainingCredits: updatedCompany.creditedForCandidates,
    });
  } catch (error) {
    console.error("Error decreasing candidate credits:", error);

    return res.status(500).json({
      message: "Internal Server Error",
      success: false,
      error: error.message,
    });
  }
};

// return all applicants of a company
export const getCompanyApplicants = async (req, res) => {
  try {
    const { companyId } = req.params;
    const userId = req.id;

    // Validate company ID
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    // Validate authenticated user
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // Pagination
    const page = Math.max(parseInt(req.query.page) || 1, 1);

    const limit = Math.min(
      Math.max(parseInt(req.query.limit) || 20, 1),
      100
    );

    const skip = (page - 1) * limit;



    if (!(await isUserAssociated(companyId, userId))) {
      return res.status(403).json({ message: "You are not authorized", success: false });
    }

    // Run both queries in parallel
    const jobIds = await Job.find({ company: companyId }).distinct("_id");

    // const applications = await Application.find({ job: { $in: jobIds } })
    //   .populate("applicant", "fullname emailId phoneNumber alternatePhone address profile isProfileBoosted")
    //   .populate({ path: "job", select: "jobDetails.title" })
    //   .sort({ createdAt: -1 })
    //   .lean();

    const totalApplications = await Application.countDocuments({
      job: { $in: jobIds },
    });

    const applications = await Application.find({
      job: { $in: jobIds },
    })
      .populate(
        "applicant",
        "fullname emailId phoneNumber alternatePhone address isProfileBoosted"
      )
      .populate({
        path: "job",
        select: "jobDetails.title",
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    // res.status(200).json({
    //   success: true,
    //   totalApplications: applications.length,
    //   applications,
    // });
    return res.status(200).json({
      success: true,
      totalApplications,
      currentPage: page,
      totalPages: Math.ceil(totalApplications / limit),
      limit,
      applications,
    });
  } catch (error) {
    console.error("Error fetching applicants:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// this controller report to a particular job by a user if a job found invalid 
export const reportJob = async (req, res) => {
  try {
    const { jobId, reportTitle, reportType, description, offensiveType, offensiveWhere,
      feeAmount, paymentMode, feeReason, didPay, wrongFields, correctInfo,
      sellingWhat, askedToBuy, otherCategory } = req.body;

    const userId = req.id;

    // Basic validation
    if (!jobId || !userId || !reportTitle) {

      return res
        .status(400)
        .json({ message: "Job ID, User ID, and Report Title are required." });
    }

    // Validate Job ID
    if (!/^[0-9a-fA-F]{24}$/.test(jobId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid job ID.",
      });
    }

    // Validate Report Title
    if (
      typeof reportTitle !== "string" ||
      reportTitle.trim().length < 3 ||
      reportTitle.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Report title must be between 3 and 100 characters.",
      });
    }

    // Validate Report Type
    if (typeof reportType !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid report type.",
      });
    }

    // Validate reportType is one of the allowed values
    const allowedTypes = ["offensive", "money", "incorrect", "selling", "other"];
    if (!allowedTypes.includes(reportType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report type.",
      });
    }

    // 'Other' requires a description
    if (reportType === "other" && (!description || description.trim() === "")) {
      return res.status(400).json({
        success: false,
        message: "Please provide a description for 'Other'.",
      });
    }

    // Description max length check


    if (description !== undefined && description !== null) {
      if (typeof description !== "string") {
        return res.status(400).json({
          success: false,
          message: "Description must be a string.",
        });
      }

      if (description.length > 300) {
        return res.status(400).json({
          success: false,
          message: "Description must be within 300 characters.",
        });
      }
    }

    // Add this AFTER the basic validation, BEFORE building reportData
    const existingReport = await JobReport.findOne({ userId, jobId });
    if (existingReport) {
      return res.status(400).json({
        success: false,
        message: "You have already reported this job.",
      });
    }

    // ── Fetch job to get recruiter + meta for notifications ───
    // Populate created_by so we have the recruiter's _id
    const job = await Job.findById(jobId).select(
      "jobDetails.title jobDetails.companyName created_by company"
    );

    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const jobTitle = job.jobDetails?.title || "this job";
    const companyName = job.jobDetails?.companyName || "the company";
    const recruiterId = job.created_by; // ObjectId ref → Recruiter

    // ── Fetch reporter (jobseeker) details ──  ✅ ADD HERE
    const reporter = await User.findById(userId).select("fullname emailId phoneNumber address");
    const reporterName = reporter?.fullname || "N/A";
    const reporterEmail = reporter?.emailId?.email || "N/A";
    const reporterPhone = reporter?.phoneNumber?.number || "N/A";

    // Build the report object
    const reportData = {
      userId,
      jobId,
      reportTitle,
      reportType,
      description: description || "",
    };

    // Attach only the relevant panel's details
    if (reportType === "offensive") {
      reportData.offensiveDetails = { offensiveType, offensiveWhere };
    }
    if (reportType === "money") {
      reportData.moneyDetails = { feeAmount, paymentMode, feeReason, didPay };
    }
    if (reportType === "incorrect") {
      reportData.incorrectDetails = {
        wrongFields: Array.isArray(wrongFields) ? wrongFields : wrongFields ? [wrongFields] : [],
        correctInfo,
      };
    }
    if (reportType === "selling") {
      reportData.sellingDetails = { sellingWhat, askedToBuy };
    }
    if (reportType === "other") {
      reportData.otherDetails = { otherCategory };
    }

    // ✅ NOW upload screenshots and attach to cloudinary — AFTER reportData exists
    const files = req.files?.screenshots || [];
    const screenshotUrls = [];
    for (const file of files) {
      const fileUri = getDataUri(file);
      const cloudRes = await cloudinary.uploader.upload(fileUri.content, { folder: "job_reports" });
      screenshotUrls.push(cloudRes.secure_url);
    }
    reportData.screenshots = screenshotUrls; // ✅ safe now

    // save report to DB
    const newReport = new JobReport(reportData);
    await newReport.save();

    // ── Send email to admin ──
    try {
      const nodemailer = await import("nodemailer");

      const transporter = nodemailer.default.createTransport({
        service: "gmail",
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });

      await transporter.sendMail({
        // from: process.env.EMAIL_USER,
        from: `"Great Hire" <${process.env.EMAIL_USER}>`,
        to: ["sanketbabde@greathire.in", "tanmai.dev077@greathire.in"],
        subject: `🚨 New Job Report: ${reportTitle}`,
        html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
</head>
<body style="margin:0; padding:0; background:#f1f5f9; font-family: Arial, sans-serif;">
  <div style="max-width:620px; margin:30px auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.1);">

    <!-- ═══ HEADER ═══ -->
    <div style="background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); padding:32px; text-align:center;">
      <div style="font-size:40px; margin-bottom:10px;">🚨</div>
      <h1 style="color:#ffffff; margin:0; font-size:24px; letter-spacing:0.5px;">New Job Report Submitted</h1>
      <p style="color:#fecaca; margin:8px 0 0; font-size:14px;">A user has flagged a job posting for your review</p>
      <div style="margin-top:16px; display:inline-block; background:rgba(255,255,255,0.2); border-radius:20px; padding:6px 18px;">
        <span style="color:#fff; font-size:13px; font-weight:700; letter-spacing:1px;">
          Report Type : ${reportType.toUpperCase()}
        </span>
      </div>
    </div>

    <div style="padding:28px 32px;">

      <!-- ═══ JOB DETAILS ═══ -->
      <div style="margin-bottom:24px;">
        <div style="display:flex; align-items:center; margin-bottom:14px;">
          <div style="width:4px; height:20px; background:#2563eb; border-radius:2px; margin-right:10px;"></div>
          <h2 style="margin:0; font-size:15px; color:#1e40af; text-transform:uppercase; letter-spacing:1px;">💼 Job Details</h2>
        </div>
        <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; overflow:hidden;">
          <table style="width:100%; border-collapse:collapse;">
            <tr style="border-bottom:1px solid #bfdbfe;">
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600; width:40%;">Job Title</td>
              <td style="padding:12px 16px; color:#1e3a8a; font-size:13px; font-weight:700;">${jobTitle}</td>
            </tr>
            <tr style="border-bottom:1px solid #bfdbfe;">
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600;">Company</td>
              <td style="padding:12px 16px; color:#1e3a8a; font-size:13px; font-weight:700;">${companyName}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600;">Job ID</td>
              <td style="padding:12px 16px; color:#6b7280; font-size:12px; font-family:monospace;">${jobId}</td>
            </tr>
          </table>
        </div>
      </div>

      <!-- ═══ REPORT INFORMATION ═══ -->
      <div style="margin-bottom:24px;">
        <div style="display:flex; align-items:center; margin-bottom:14px;">
          <div style="width:4px; height:20px; background:#dc2626; border-radius:2px; margin-right:10px;"></div>
          <h2 style="margin:0; font-size:15px; color:#991b1b; text-transform:uppercase; letter-spacing:1px;">📋 Report Information</h2>
        </div>
        <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:10px; overflow:hidden;">
          <table style="width:100%; border-collapse:collapse;">
            <tr style="border-bottom:1px solid #fecaca;">
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600; width:40%;">Report Type</td>
              <td style="padding:12px 16px;">
                <span style="background:#dc2626; color:#fff; font-size:11px; font-weight:700; padding:3px 10px; border-radius:12px; letter-spacing:0.5px;">
                  ${reportType.toUpperCase()}
                </span>
              </td>
            </tr>
            <tr ${description ? 'style="border-bottom:1px solid #fecaca;"' : ''}>
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600;">Report Title</td>
              <td style="padding:12px 16px; color:#991b1b; font-size:13px; font-weight:700;">${reportTitle}</td>
            </tr>
            ${description ? `
            <tr>
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600; vertical-align:top;">Description</td>
              <td style="padding:12px 16px; color:#7f1d1d; font-size:13px; line-height:1.6;">${description}</td>
            </tr>` : ""}
          </table>
        </div>
      </div>

      <!-- ═══ REPORTER ═══ -->
      <div style="margin-bottom:24px;">
        <div style="display:flex; align-items:center; margin-bottom:14px;">
          <div style="width:4px; height:20px; background:#059669; border-radius:2px; margin-right:10px;"></div>
          <h2 style="margin:0; font-size:15px; color:#065f46; text-transform:uppercase; letter-spacing:1px;">👤 Reporter</h2>
        </div>
        <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; overflow:hidden;">
          <table style="width:100%; border-collapse:collapse;">
            <tr style="border-bottom:1px solid #bbf7d0;">
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600; width:40%;">Name</td>
              <td style="padding:12px 16px; color:#065f46; font-size:13px; font-weight:700;">${reporterName}</td>
            </tr>
            <tr style="border-bottom:1px solid #bbf7d0;">
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600;">Email</td>
              <td style="padding:12px 16px; color:#047857; font-size:13px;">${reporterEmail}</td>
            </tr>
            <tr style="border-bottom:1px solid #bbf7d0;">
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600;">Phone</td>
              <td style="padding:12px 16px; color:#047857; font-size:13px;">${reporterPhone}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px; color:#6b7280; font-size:13px; font-weight:600;">User ID</td>
              <td style="padding:12px 16px; color:#6b7280; font-size:12px; font-family:monospace;">${userId}</td>
            </tr>
          </table>
        </div>
      </div>

      <!-- ═══ REPORTED AT ═══ -->
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 20px; margin-bottom:28px; text-align:center;">
        <span style="font-size:18px;">🕐</span>
        <span style="color:#64748b; font-size:13px; font-weight:600; margin-left:8px;">Reported At : </span>
        <span style="color:#0f172a; font-size:13px; font-weight:700;">
          ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
        </span>
      </div>

      <!-- ═══ ACTION BUTTONS ═══ -->
      <div style="text-align:center; margin-bottom:8px;">
        <a href="${process.env.ADMIN_PANEL_URL}/settings/reported-job-list"
           style="background:#2563eb; color:#ffffff; display:inline-block; padding:13px 30px; border-radius:8px; text-decoration:none; font-weight:700; font-size:14px; margin:0 8px; box-shadow:0 2px 8px rgba(37,99,235,0.4);">
          👁️ View Report
        </a>
        <a href="${process.env.ADMIN_PANEL_URL}"
           style="background:#ffffff; color:#374151; border:1.5px solid #d1d5db; display:inline-block; padding:13px 30px; border-radius:8px; text-decoration:none; font-weight:700; font-size:14px; margin:0 8px;">
          🏠 Admin Panel
        </a>
      </div>

    </div>

    <!-- ═══ FOOTER ═══ -->
    <div style="background:#f8fafc; padding:18px 32px; text-align:center; border-top:1px solid #e2e8f0;">
      <p style="margin:0; color:#94a3b8; font-size:12px;">
        This is an automated alert from <strong style="color:#64748b;">GreatHire</strong>. Do not reply to this email.
      </p>
    </div>

  </div>
</body>
</html>
`,
      });
    } catch (emailErr) {
      console.error("Email sending failed (non-critical):", emailErr.message);
    }

    // ── Fire all 3 notifications (non-blocking, won't fail the response) ──
    try {
      await Promise.all([

        // 1️⃣  JOBSEEKER — confirmation that their report was received
        Notification.create({
          recipient: userId,
          recipientModel: "User",
          sender: userId,
          senderModel: "User",
          type: "system-alert",
          title: "Report Submitted Successfully ✅",
          message: `Your report for the job "${jobTitle}" at ${companyName} has been received. Our team will review it shortly.`,
          relatedEntity: jobId,
          relatedEntityModel: "Job",
          priority: "medium",
          metadata: {
            reportId: newReport._id,
            reportType,
            jobTitle,
            companyName,
          },
        }),

        // 2️⃣  RECRUITER — alert that their job posting was reported
        Notification.create({
          recipient: recruiterId,
          recipientModel: "Recruiter",
          sender: userId,
          senderModel: "User",
          type: "system-alert",
          title: "⚠️ Your Job Posting Has Been Reported",
          message: `A candidate has reported your job posting "${jobTitle}" at ${companyName}. Reason: ${reportTitle}. Our admin team will review the report.`,
          relatedEntity: jobId,
          relatedEntityModel: "Job",
          priority: "high",
          metadata: {
            reportId: newReport._id,
            reportType,
            jobTitle,
            companyName,
          },
        }),
      ]);
    } catch (notifErr) {
      // Notifications failing should NOT affect the report submission response
      console.error("Notification error (non-critical):", notifErr.message);
    }

    // ── Success response ──────────────────────────────────────
    res.status(201).json({
      success: true,
      message: "Report submitted successfully.",
    });
  } catch (err) {
    console.error("Error reporting job:", err);
    res.status(500).json({ success: false, message: "Internal Server Error", error: err.message });
  }
};

// Deduct AI sourcing credits (1 per search)
export const deductAiSourcingCredit = async (req, res) => {
  try {
    const { companyId, amount = 1 } = req.body;
    const userId = req.id;

    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    if (!Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Amount must be a positive integer",
      });
    }

    const company = await Company.findById(companyId).select("userId aiSourcingCredits").lean();
    if (!company) return res.status(404).json({ success: false, message: "Company not found" });

    const belongs = company.userId.some(u => u.user.toString() === userId.toString());
    if (!belongs) return res.status(403).json({ success: false, message: "Not authorized" });

    if ((company.aiSourcingCredits || 0) < amount) {
      return res.status(402).json({ success: false, message: "Insufficient AI sourcing credits. Please upgrade your plan." });
    }

    const updated = await Company.findByIdAndUpdate(
      companyId,
      { $inc: { aiSourcingCredits: -amount } },
      { new: true }
    ).select("aiSourcingCredits");

    return res.json({ success: true, remainingCredits: updated.aiSourcingCredits });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
};

export const deleteJobReport = async (req, res) => {
  try {

    const { id } = req.params;

    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report ID",
      });
    }

    const deleted = await JobReport.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ success: false, message: "Report not found." });
    }

    return res.status(200).json({ success: true, message: "Report deleted successfully." });
  } catch (err) {
    console.error("Error deleting job report:", err);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};