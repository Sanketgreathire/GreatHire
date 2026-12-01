
export const validateCustomPlanRequest = (req, res, next) => {
  try {
    const {
      requestedPlan,
      expectedPrice,
      requirementsMessage,
    } = req.body || {};

    // Requested plan validation
    if (
      !requestedPlan ||
      typeof requestedPlan !== "object" ||
      Array.isArray(requestedPlan)
    ) {
      return res.status(400).json({
        success: false,
        message: "Requested plan details are required.",
      });
    }

    if (
      typeof requestedPlan.planName !== "string" ||
      !requestedPlan.planName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Plan name is required.",
      });
    }

    if (requestedPlan.planName.trim().length > 100) {
      return res.status(400).json({
        success: false,
        message: "Plan name cannot exceed 100 characters.",
      });
    }

    // Numeric field validation
    const numericFields = [
      "jobCredits",
      "candidateCredits",
      "maxJobPosts",
      "aiSourcingCredits",
      "teamUserLimit",
    ];

    for (const field of numericFields) {
      if (requestedPlan[field] !== undefined) {
        const value = requestedPlan[field];

        if (
          typeof value !== "number" ||
          !Number.isFinite(value) ||
          value < 0
        ) {
          return res.status(400).json({
            success: false,
            message: `${field} must be a valid non-negative number.`,
          });
        }

        if (!Number.isInteger(value)) {
          return res.status(400).json({
            success: false,
            message: `${field} must be a whole number.`,
          });
        }
      }
    }

    if (
      requestedPlan.teamUserLimit !== undefined &&
      requestedPlan.teamUserLimit < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Team user limit must be at least 1.",
      });
    }

    // Features validation
    if (requestedPlan.features !== undefined) {
      if (
        !Array.isArray(requestedPlan.features) ||
        !requestedPlan.features.every(
          (feature) =>
            typeof feature === "string" &&
            feature.trim().length > 0 &&
            feature.length <= 150
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Features must be an array of valid text values.",
        });
      }

      if (requestedPlan.features.length > 30) {
        return res.status(400).json({
          success: false,
          message: "Maximum 30 features are allowed.",
        });
      }
    }

    // Expected price validation
    if (
      typeof expectedPrice !== "number" ||
      !Number.isFinite(expectedPrice) ||
      expectedPrice < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Expected price must be a valid non-negative number.",
      });
    }

    // Requirements message validation
    if (requirementsMessage !== undefined) {
      if (
        typeof requirementsMessage !== "string" ||
        requirementsMessage.length > 2000
      ) {
        return res.status(400).json({
          success: false,
          message: "Requirements message cannot exceed 2000 characters.",
        });
      }
    }

    next();
  } catch (error) {
    console.error("Custom Plan Request Validation Error:", error);

    return res.status(500).json({
      success: false,
      message: "Request validation failed.",
    });
  }
};
