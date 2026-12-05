import nodemailer from "nodemailer";
import OutreachLog from "../models/outreachLog.model.js";
import RecruiterMessageTemplate from "../models/recruiterMessageTemplate.model.js";
import Notification from "../models/notification.model.js";
import { User } from "../models/user.model.js";
import { Conversation } from "../models/conversation.model.js";
import { Message } from "../models/message.model.js";
import { Company } from "../models/company.model.js";
import { Application } from "../models/application.model.js";
import { Job } from "../models/job.model.js";
import { getIO } from "../utils/socket.js";
import { sendWhatsAppTemplate } from "../utils/whatsapp.js";

const isValidObjectId = (value) => /^[0-9a-f]{24}$/i.test(String(value || ""));

const isCandidateAuthorizedForCompany = async (candidateId, company) => {
  const isUnlocked = (company.unlockedCandidateIds || []).some(
    (id) => id.toString() === candidateId
  );
  if (isUnlocked) {
    return true;
  }

  const companyJobIds = await Job.find({ company: company._id }).distinct("_id");
  if (companyJobIds.length === 0) {
    return false;
  }

  return Boolean(
    await Application.exists({
      applicant: candidateId,
      job: { $in: companyJobIds },
    })
  );
};

const PREDEFINED_TEMPLATES = [
  {
    _id: "preset-shortlisted",
    isPreset: true,
    name: "Shortlisted Notification",
    category: "Shortlisted",
    subject: "Update on your application for {{jobTitle}}",
    body: "Hello {{candidateName}}, your resume has been shortlisted for the {{jobTitle}} position at {{companyName}}. Please check your interview details on GreatHire.",
  },
  {
    _id: "preset-interview",
    isPreset: true,
    name: "Interview Invitation",
    category: "Interview",
    subject: "Interview Invitation: {{jobTitle}} at {{companyName}}",
    body: "Hi {{candidateName}}, we would like to invite you for an interview for the {{jobTitle}} role at {{companyName}}. Please reply or check your GreatHire calendar for the schedule.",
  },
  {
    _id: "preset-followup",
    isPreset: true,
    name: "Application Follow-up",
    category: "Follow-up",
    subject: "Following up on your {{jobTitle}} application",
    body: "Hi {{candidateName}}, just following up regarding your application for {{jobTitle}} at {{companyName}}. Let us know your availability this week for a quick discussion.",
  },
  {
    _id: "preset-offer",
    isPreset: true,
    name: "Offer Discussion",
    category: "Offer",
    subject: "Exciting news regarding {{jobTitle}} at {{companyName}}",
    body: "Congratulations {{candidateName}}! We are pleased to move forward with an offer for the {{jobTitle}} position at {{companyName}}. Let's connect to discuss the offer details.",
  },
];

const decodeSecret = (val) => {
  if (!val) return "";
  const trimmed = val.replace(/^["']|["']$/g, "").trim();
  if (trimmed.startsWith("base64:")) {
    try {
      return Buffer.from(trimmed.slice(7), "base64").toString("utf8");
    } catch (_) {
      return trimmed;
    }
  }
  return trimmed;
};

const sendSimpleEmail = async ({ to, subject, text }) => {
  const user = (process.env.EMAIL_USER || "").replace(/^["']|["']$/g, "").trim();
  const pass = decodeSecret(process.env.EMAIL_PASS);

  if (!user || !pass) {
    return { status: "skipped", detail: "Email credentials not configured" };
  }
  if (!to) {
    return { status: "skipped", detail: "Candidate email missing" };
  }

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: user,
      to,
      subject: subject || "Message from Recruiter on GreatHire",
      text,
    });
    return { status: "sent", detail: `Delivered to ${to}` };
  } catch (err) {
    return { status: "failed", detail: err.message };
  }
};

export const sendUnifiedMessage = async (req, res) => {
  try {
    const recruiterId = req.id;
    const {
      candidateId,
      companyId,
      applicationId,
      jobId,
      channels = ["in_app"],
      subject,
      message,
      templateName,
      followUpDate,
    } = req.body;

    if (!candidateId || !message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "candidateId and message are required",
      });
    }
    if (
      !isValidObjectId(candidateId) ||
      (companyId && !isValidObjectId(companyId)) ||
      (applicationId && !isValidObjectId(applicationId)) ||
      (jobId && !isValidObjectId(jobId))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid candidate, company, application, or job ID",
      });
    }

    if (!Array.isArray(channels) || channels.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Select at least one communication channel",
      });
    }

    const recruiterCompanies = await Company.find({ "userId.user": recruiterId })
      .select("_id unlockedCandidateIds")
      .lean();
    const company = companyId
      ? recruiterCompanies.find((item) => item._id.toString() === companyId)
      : recruiterCompanies.length === 1
        ? recruiterCompanies[0]
        : null;

    if (!company) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to the selected company",
      });
    }

    const candidateUser = await User.findOne({ _id: candidateId, role: "student" })
      .select("fullname emailId phoneNumber whatsappOptIn")
      .lean();
    if (!candidateUser) {
      return res.status(404).json({
        success: false,
        message: "Candidate not found",
      });
    }

    let authorizedApplication = null;
    let authorizedJob = null;
    if (jobId) {
      authorizedJob = await Job.findOne({
        _id: jobId,
        company: company._id,
      })
        .select("jobDetails.title")
        .lean();
      if (!authorizedJob) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to the selected job",
        });
      }
    }

    if (applicationId) {
      authorizedApplication = await Application.findOne({
        _id: applicationId,
        applicant: candidateId,
      })
        .select("job")
        .lean();
      if (!authorizedApplication) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to the selected application",
        });
      }

      const applicationJob = await Job.findOne({
        _id: authorizedApplication.job,
        company: company._id,
      })
        .select("jobDetails.title")
        .lean();
      if (!applicationJob || (jobId && authorizedApplication.job.toString() !== jobId)) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to the selected application",
        });
      }

      authorizedJob = authorizedJob || applicationJob;
    }

    const candidateIsAuthorized =
      Boolean(authorizedApplication) ||
      (await isCandidateAuthorizedForCompany(candidateId, company));
    if (!candidateIsAuthorized) {
      return res.status(403).json({
        success: false,
        message: "Unlock this candidate or confirm they applied to one of your jobs",
      });
    }

    const resolvedEmail = candidateUser.emailId?.email || "";
    const resolvedPhone = candidateUser.phoneNumber?.number || "";
    const resolvedName = candidateUser.fullname || "Candidate";
    const resolvedJobTitle = authorizedJob?.jobDetails?.title || "Open Role";

    const channelResults = [];

    // 1. In-App Notification + Direct Message (visible in Jobseeker's Bell & /messages)
    if (channels.includes("in_app")) {
      try {
        await Notification.create({
          recipient: candidateId,
          recipientModel: "User",
          sender: recruiterId,
          senderModel: "Recruiter",
          type: "new-message",
          title: subject?.trim() || "New Message from Recruiter",
          message: message.trim(),
          actionUrl: "/messages",
          relatedEntity: applicationId || jobId || undefined,
          relatedEntityModel: applicationId ? "Application" : jobId ? "Job" : undefined,
        });

        // Also save to Conversation + Message so it appears in the jobseeker's /messages inbox
        let conversation = await Conversation.findOne({
          participants: { $all: [recruiterId, candidateId] },
          isGroup: false,
        });
        if (!conversation) {
          conversation = new Conversation({
            participants: [recruiterId, candidateId],
            isActive: true,
            unreadCounts: new Map([
              [String(recruiterId), 0],
              [String(candidateId), 0],
            ]),
          });
        }

        const formattedText = subject?.trim()
          ? `${subject.trim()}\n\n${message.trim()}`
          : message.trim();

        const chatMsg = await Message.create({
          conversation: conversation._id,
          sender: recruiterId,
          content: formattedText,
          messageType: "text",
        });

        conversation.lastMessage = chatMsg._id;
        conversation.lastMessageTime = new Date();
        if (typeof conversation.incrementUnreadCount === "function") {
          await conversation.incrementUnreadCount(candidateId);
        }
        await conversation.save();

        try {
          const io = getIO();
          io?.to(`user_${candidateId}`).emit("newMessage", {
            message: {
              _id: chatMsg._id,
              conversation: chatMsg.conversation,
              content: chatMsg.content,
              messageType: chatMsg.messageType,
              createdAt: chatMsg.createdAt,
              sender: { _id: recruiterId, fullname: "Recruiter" },
            },
          });
        } catch (_) {
          // Socket emit is optional
        }

        channelResults.push({
          channel: "in_app",
          status: "sent",
          detail: "Delivered to jobseeker's Notifications & Messages",
        });
      } catch (err) {
        channelResults.push({
          channel: "in_app",
          status: "failed",
          detail: err.message,
        });
      }
    }

    // 2. Email
    if (channels.includes("email")) {
      const emailRes = await sendSimpleEmail({
        to: resolvedEmail,
        subject: subject?.trim() || "Message from Recruiter on GreatHire",
        text: message.trim(),
      });
      channelResults.push({ channel: "email", ...emailRes });
    }

    // 3. WhatsApp (if enabled/available)
    if (channels.includes("whatsapp")) {
      if (!resolvedPhone) {
        channelResults.push({
          channel: "whatsapp",
          status: "skipped",
          detail: "Candidate phone number unavailable",
        });
      } else {
        const waRes = await sendWhatsAppTemplate({
          phone: resolvedPhone,
          templateName: process.env.WHATSAPP_OUTREACH_TEMPLATE || "job_status_update",
          params: [resolvedName, resolvedJobTitle, message.trim().slice(0, 200)],
        });
        channelResults.push({
          channel: "whatsapp",
          status: waRes.success ? "sent" : waRes.reason === "missing_credentials" ? "skipped" : "failed",
          detail: waRes.success
            ? `WhatsApp sent to ${resolvedPhone}`
            : waRes.reason || "WhatsApp send failed",
        });
      }
    }

    const log = await OutreachLog.create({
      recruiter: recruiterId,
      company: company._id,
      candidate: candidateId,
      application: applicationId || null,
      job: jobId || null,
      candidateName: resolvedName,
      candidateEmail: resolvedEmail,
      candidatePhone: resolvedPhone,
      jobTitle: resolvedJobTitle,
      subject: subject?.trim() || "",
      message: message.trim(),
      templateName: templateName || "Custom",
      followUpDate: followUpDate ? new Date(followUpDate) : null,
      channels: channelResults,
    });

    return res.status(201).json({
      success: true,
      message: "Message processed",
      log,
      channelResults,
    });
  } catch (error) {
    console.error("Error in sendUnifiedMessage:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to send message",
    });
  }
};

export const getCandidatesList = async (req, res) => {
  try {
    const search = (req.query.search || "").trim();
    const companies = await Company.find({ "userId.user": req.id })
      .select("_id unlockedCandidateIds")
      .lean();
    const companyIds = companies.map((company) => company._id);
    const companyJobIds = companyIds.length
      ? await Job.find({ company: { $in: companyIds } }).distinct("_id")
      : [];
    const applicants = companyJobIds.length
      ? await Application.find({ job: { $in: companyJobIds } }).distinct("applicant")
      : [];
    const authorizedCandidateIds = [
      ...new Set([
        ...companies.flatMap((company) =>
          (company.unlockedCandidateIds || []).map((id) => id.toString())
        ),
        ...applicants.map((id) => id.toString()),
      ]),
    ];

    if (authorizedCandidateIds.length === 0) {
      return res.status(200).json({ success: true, candidates: [] });
    }

    const query = {
      role: "student",
      _id: { $in: authorizedCandidateIds },
    };

    if (search) {
      const regex = new RegExp(search, "i");
      query.$or = [
        { fullname: regex },
        { "emailId.email": regex },
        { "profile.skills": regex },
        { "address.city": regex },
      ];
    }

    const candidates = await User.find(query)
      .select("fullname emailId phoneNumber profile address whatsappOptIn createdAt")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    return res.status(200).json({
      success: true,
      candidates,
    });
  } catch (error) {
    console.error("Error fetching candidates list:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch candidates",
    });
  }
};

export const getOutreachHistory = async (req, res) => {
  try {
    const recruiterId = req.id;
    const { candidateId } = req.params;

    const filter = { recruiter: recruiterId };
    if (candidateId) {
      filter.candidate = candidateId;
    }

    const logs = await OutreachLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      success: true,
      logs,
    });
  } catch (error) {
    console.error("Error fetching outreach history:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch communication history",
    });
  }
};

export const getTemplates = async (req, res) => {
  try {
    const customTemplates = await RecruiterMessageTemplate.find({
      recruiter: req.id,
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      templates: [...PREDEFINED_TEMPLATES, ...customTemplates],
    });
  } catch (error) {
    console.error("Error fetching templates:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch templates",
    });
  }
};

export const createTemplate = async (req, res) => {
  try {
    const { name, category, subject, body } = req.body;
    if (!name?.trim() || !body?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Template name and body are required",
      });
    }

    const template = await RecruiterMessageTemplate.create({
      recruiter: req.id,
      name: name.trim(),
      category: category || "General",
      subject: subject?.trim() || "",
      body: body.trim(),
    });

    return res.status(201).json({
      success: true,
      template,
    });
  } catch (error) {
    console.error("Error creating template:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save template",
    });
  }
};

export const deleteTemplate = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await RecruiterMessageTemplate.findOneAndDelete({
      _id: id,
      recruiter: req.id,
    });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Template not found",
      });
    }
    return res.status(200).json({ success: true, message: "Template deleted" });
  } catch (error) {
    console.error("Error deleting template:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete template",
    });
  }
};
