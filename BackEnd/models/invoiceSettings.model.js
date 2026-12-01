
import mongoose from "mongoose";

const invoiceSettingsSchema = new mongoose.Schema(
  {
    businessName: {
      type: String,
      required: true,
      trim: true,
    },

    gstin: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    registeredAddress: {
      type: String,
      required: true,
      trim: true,
    },

    state: {
      type: String,
      required: true,
      trim: true,
    },

    stateCode: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    invoicePrefix: {
      type: String,
      default: "GH",
      trim: true,
      uppercase: true,
    },

    nextInvoiceNumber: {
      type: Number,
      default: 1,
      min: 1,
    },

    gstRate: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

const InvoiceSettings = mongoose.model(
  "InvoiceSettings",
  invoiceSettingsSchema
);

export default InvoiceSettings;
