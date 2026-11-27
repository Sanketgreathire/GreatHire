
import crypto from "crypto";

const verifySheetsApiKey = (req, res, next) => {
  try {
    const configuredKey = process.env.GREAT_HIRE_SHEETS_API_KEY;
    const providedKey = req.get("x-greathire-sheet-key");

    if (!configuredKey) {
      console.error("GREAT_HIRE_SHEETS_API_KEY is not configured.");
      return res.status(503).json({
        success: false,
        message: "Google Sheets integration is not configured.",
      });
    }

    if (!providedKey) {
      return res.status(401).json({
        success: false,
        message: "API key is required.",
      });
    }

    const expected = Buffer.from(configuredKey);
    const received = Buffer.from(providedKey);

    if (
      expected.length !== received.length ||
      !crypto.timingSafeEqual(expected, received)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid API key.",
      });
    }

    next();
  } catch (error) {
    console.error("Google Sheets API authentication error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Authentication failed.",
    });
  }
};

export default verifySheetsApiKey;
