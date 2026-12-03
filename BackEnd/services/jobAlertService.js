import SavedSearch from "../models/savedSearch.model.js";
import Notification from "../models/notification.model.js";

/**
 * Matches a newly posted job against active "Instant" saved searches
 * and creates in-app notifications for matching job seekers.
 * Runs non-blocking so job posting is never slowed down or failed.
 */
export const notifyInstantJobAlerts = async (job) => {
  try {
    if (!job || !job.jobDetails) return;

    const instantSearches = await SavedSearch.find({
      isActive: true,
      frequency: "Instant",
    }).lean();

    if (!instantSearches.length) return;

    const title = (job.jobDetails.title || "").toLowerCase();
    const location = (job.jobDetails.location || "").toLowerCase();
    const jobType = (job.jobDetails.jobType || "").toLowerCase();
    const skills = Array.isArray(job.jobDetails.skills)
      ? job.jobDetails.skills.join(" ").toLowerCase()
      : "";
    const companyName = (job.jobDetails.companyName || "").toLowerCase();

    const notifications = [];
    const matchedSearchIds = [];

    for (const search of instantSearches) {
      const f = search.filters || {};
      const kw = (f.keyword || "").trim().toLowerCase();
      const loc = (f.location || "").trim().toLowerCase();
      const jt = (f.jobType || "").trim().toLowerCase();

      const kwMatch =
        !kw ||
        title.includes(kw) ||
        skills.includes(kw) ||
        companyName.includes(kw);
      const locMatch = !loc || location.includes(loc);
      const jtMatch = !jt || jobType.includes(jt);

      if (kwMatch && locMatch && jtMatch) {
        matchedSearchIds.push(search._id);
        notifications.push({
          recipient: search.user,
          recipientModel: "User",
          type: "new-job-match",
          title: `New Job Alert: ${job.jobDetails.title}`,
          message: `${job.jobDetails.companyName} posted a matching job in ${job.jobDetails.location} (${search.name})`,
          relatedEntity: job._id,
          relatedEntityModel: "Job",
        });
      }
    }

    if (notifications.length > 0) {
      await Notification.insertMany(notifications, { ordered: false }).catch(
        () => {}
      );
      await SavedSearch.updateMany(
        { _id: { $in: matchedSearchIds } },
        { $set: { lastNotifiedAt: new Date() } }
      ).catch(() => {});
    }
  } catch (err) {
    console.error("Instant job alert error (non-blocking):", err.message);
  }
};
