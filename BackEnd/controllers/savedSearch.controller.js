import SavedSearch from "../models/savedSearch.model.js";
import { Job } from "../models/job.model.js";

const buildJobMatchQuery = (filters = {}) => {
  const query = { "jobDetails.isActive": true };
  const andConditions = [];

  if (filters.keyword) {
    const regex = new RegExp(filters.keyword, "i");
    andConditions.push({
      $or: [
        { "jobDetails.title": regex },
        { "jobDetails.skills": regex },
        { "jobDetails.companyName": regex },
      ],
    });
  }

  if (filters.location) {
    andConditions.push({
      "jobDetails.location": new RegExp(filters.location, "i"),
    });
  }

  if (filters.jobType) {
    andConditions.push({
      "jobDetails.jobType": new RegExp(filters.jobType, "i"),
    });
  }

  if (filters.experience) {
    andConditions.push({
      "jobDetails.experience": new RegExp(filters.experience, "i"),
    });
  }

  if (andConditions.length > 0) {
    query.$and = andConditions;
  }

  return query;
};

export const createSavedSearch = async (req, res) => {
  try {
    const userId = req.id;
    const { name, filters, frequency } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Search name is required",
      });
    }

    const savedSearch = await SavedSearch.create({
      user: userId,
      name: name.trim(),
      filters: {
        keyword: filters?.keyword || "",
        location: filters?.location || "",
        experience: filters?.experience || "",
        salary: filters?.salary || "",
        jobType: filters?.jobType || "",
      },
      frequency: ["Instant", "Daily", "Weekly"].includes(frequency)
        ? frequency
        : "Daily",
    });

    return res.status(201).json({
      success: true,
      message: "Search saved successfully",
      savedSearch,
    });
  } catch (error) {
    console.error("Error creating saved search:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save search",
    });
  }
};

export const getMySavedSearches = async (req, res) => {
  try {
    const savedSearches = await SavedSearch.find({ user: req.id }).sort({
      createdAt: -1,
    });
    return res.status(200).json({
      success: true,
      savedSearches,
    });
  } catch (error) {
    console.error("Error fetching saved searches:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch saved searches",
    });
  }
};

export const updateSavedSearch = async (req, res) => {
  try {
    const { id } = req.params;
    const { frequency, isActive, name } = req.body;

    const savedSearch = await SavedSearch.findOne({ _id: id, user: req.id });
    if (!savedSearch) {
      return res.status(404).json({
        success: false,
        message: "Saved search not found",
      });
    }

    if (frequency && ["Instant", "Daily", "Weekly"].includes(frequency)) {
      savedSearch.frequency = frequency;
    }
    if (typeof isActive === "boolean") {
      savedSearch.isActive = isActive;
    }
    if (name && name.trim()) {
      savedSearch.name = name.trim();
    }

    await savedSearch.save();

    return res.status(200).json({
      success: true,
      message: "Saved search updated",
      savedSearch,
    });
  } catch (error) {
    console.error("Error updating saved search:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update saved search",
    });
  }
};

export const deleteSavedSearch = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await SavedSearch.findOneAndDelete({
      _id: id,
      user: req.id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Saved search not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Saved search deleted",
    });
  } catch (error) {
    console.error("Error deleting saved search:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete saved search",
    });
  }
};

export const checkMatchingJobs = async (req, res) => {
  try {
    const { id } = req.params;
    const savedSearch = await SavedSearch.findOne({ _id: id, user: req.id });
    if (!savedSearch) {
      return res.status(404).json({
        success: false,
        message: "Saved search not found",
      });
    }

    const query = buildJobMatchQuery(savedSearch.filters);
    const jobs = await Job.find(query)
      .sort({ createdAt: -1 })
      .limit(20)
      .select("jobDetails createdAt company");

    savedSearch.lastNotifiedAt = new Date();
    await savedSearch.save();

    return res.status(200).json({
      success: true,
      count: jobs.length,
      jobs,
    });
  } catch (error) {
    console.error("Error checking matching jobs:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to check matching jobs",
    });
  }
};
