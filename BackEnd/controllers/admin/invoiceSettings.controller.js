
import InvoiceSettings from "../../models/invoiceSettings.model.js";

// GET: Admin Invoice Settings
export const getInvoiceSettings = async (req, res) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access required.",
      });
    }

    let settings = await InvoiceSettings.findOne({ isActive: true });

    if (!settings) {
      return res.status(200).json({
        success: true,
        settings: null,
        message: "Invoice settings not configured yet.",
      });
    }

    return res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    console.error("Get invoice settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch invoice settings.",
    });
  }
};

// CREATE / UPDATE: Admin Invoice Settings
export const saveInvoiceSettings = async (req, res) => {
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access required.",
      });
    }

    const {
      businessName,
      gstin,
      registeredAddress,
      state,
      stateCode,
      email,
      phone,
      invoicePrefix,
      gstRate,
    } = req.body;

    if (
      !businessName?.trim() ||
      !gstin?.trim() ||
      !registeredAddress?.trim() ||
      !state?.trim() ||
      !stateCode?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required business and GST details.",
      });
    }

    if (
      gstRate !== null &&
      gstRate !== undefined &&
      (!Number.isFinite(Number(gstRate)) ||
        Number(gstRate) < 0 ||
        Number(gstRate) > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "GST rate must be between 0 and 100.",
      });
    }

    const updateData = {
      businessName: businessName.trim(),
      gstin: gstin.trim().toUpperCase(),
      registeredAddress: registeredAddress.trim(),
      state: state.trim(),
      stateCode: stateCode.trim(),
      email: email?.trim() || "",
      phone: phone?.trim() || "",
      invoicePrefix: invoicePrefix?.trim().toUpperCase() || "GH",
      gstRate:
        gstRate === "" || gstRate === undefined
          ? null
          : gstRate === null
            ? null
            : Number(gstRate),
    };

    let settings = await InvoiceSettings.findOne({ isActive: true });

    if (settings) {
      settings.set(updateData);
      await settings.save();
    } else {
      settings = await InvoiceSettings.create(updateData);
    }

    return res.status(200).json({
      success: true,
      message: "Invoice settings saved successfully.",
      settings,
    });
  } catch (error) {
    console.error("Save invoice settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save invoice settings.",
    });
  }
};
