
import mongoose from "mongoose";
import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { CustomPlanRequest } from "../models/customPlanRequest.model.js";
import InvoiceSettings from "../models/invoiceSettings.model.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// BackEnd/uploads/invoices
const invoiceDirectory = path.resolve(
  __dirname,
  "../uploads/invoices"
);

// Currency formatter
const formatCurrency = (amount) =>
  `Rs. ${Number(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// State comparison helper
const normalizeState = (state) =>
  String(state || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

// Generate sequential invoice number
const generateInvoiceNumber = async (settings) => {
  const updatedSettings = await InvoiceSettings.findOneAndUpdate(
    {
      _id: settings._id,
      isActive: true,
    },
    {
      $inc: {
        nextInvoiceNumber: 1,
      },
    },
    {
      new: false,
    }
  );

  if (!updatedSettings) {
    throw new Error("Unable to generate invoice number.");
  }

  const sequenceNumber = Number(
    updatedSettings.nextInvoiceNumber
  );

  if (
    !Number.isInteger(sequenceNumber) ||
    sequenceNumber < 1
  ) {
    throw new Error("Invalid invoice sequence number.");
  }

  const prefix = updatedSettings.invoicePrefix || "GH";

  return `${prefix}-${String(sequenceNumber).padStart(4, "0")}`;
};

// PDF line helper
const addLine = (doc, label, value) => {
  doc
    .font("Helvetica-Bold")
    .text(`${label}: `, {
      continued: true,
    });

  doc
    .font("Helvetica")
    .text(
      value !== null && value !== undefined && value !== ""
        ? String(value)
        : "N/A"
    );

  doc.moveDown(0.5);
};

// Generate invoice PDF
const createInvoicePdf = async ({
  request,
  settings,
  invoiceNumber,
  invoiceDate,
  baseAmount,
  gstAmount,
  totalAmount,
  taxType,
  cgst,
  sgst,
  igst,
}) => {
  await fs.promises.mkdir(invoiceDirectory, {
    recursive: true,
  });

  const filename = `${invoiceNumber.replace(
    /[^a-zA-Z0-9-]/g,
    "_"
  )}.pdf`;

  const filePath = path.join(invoiceDirectory, filename);

  const pdfUrl = `/uploads/invoices/${filename}`;

  const doc = new PDFDocument({
    size: "A4",
    margin: 50,
  });

  try {
    await new Promise((resolve, reject) => {
      const stream = fs.createWriteStream(filePath);

      stream.on("finish", resolve);
      stream.on("error", reject);
      doc.on("error", reject);

      doc.pipe(stream);

      // Invoice heading
      doc
        .fontSize(22)
        .font("Helvetica-Bold")
        .text("TAX INVOICE", {
          align: "center",
        });

      doc.moveDown(1);

      // Seller details
      doc
        .fontSize(16)
        .font("Helvetica-Bold")
        .text(settings.businessName || "GreatHire");

      doc.fontSize(9).font("Helvetica");

      doc.text(settings.registeredAddress || "");

      doc.text(`GSTIN: ${settings.gstin || "N/A"}`);

      if (settings.state) {
        doc.text(
          `State: ${settings.state} (${settings.stateCode || "N/A"})`
        );
      }

      if (settings.email) {
        doc.text(`Email: ${settings.email}`);
      }

      if (settings.phone) {
        doc.text(`Phone: ${settings.phone}`);
      }

      doc.moveDown(1);

      doc
        .moveTo(50, doc.y)
        .lineTo(545, doc.y)
        .stroke();

      doc.moveDown(1);

      // Invoice information
      doc.fontSize(10);

      addLine(doc, "Invoice Number", invoiceNumber);

      addLine(
        doc,
        "Invoice Date",
        invoiceDate.toLocaleDateString("en-IN")
      );

      addLine(
        doc,
        "Request ID",
        request._id.toString()
      );

      doc.moveDown(1);

      // Buyer details
      doc
        .fontSize(13)
        .font("Helvetica-Bold")
        .text("Bill To");

      doc.moveDown(0.5);

      doc.fontSize(10).font("Helvetica");

      const company = request.company;
      const recruiter = request.recruiter;

      doc
        .font("Helvetica-Bold")
        .text(company.companyName || "Company");

      const buyerAddress = [
        company.address?.streetAddress,
        company.address?.city,
        company.address?.state,
        company.address?.country,
        company.address?.postalCode,
      ]
        .filter(Boolean)
        .join(", ");

      doc
        .font("Helvetica")
        .text(buyerAddress || "Address not provided");

      doc.text(
        `Company Email: ${company.email || company.adminEmail || "N/A"}`
      );

      doc.text(
        `Contact Person: ${recruiter.fullname || "N/A"}`
      );

      doc.text(
        `Contact Email: ${recruiter.emailId?.email || "N/A"}`
      );

      if (recruiter.phoneNumber?.number) {
        doc.text(
          `Contact Phone: ${recruiter.phoneNumber.number}`
        );
      }

      // Company model currently has no dedicated GSTIN field.
      doc.text(
        `Buyer GSTIN: ${company.gstin || "Not provided"}`
      );

      doc.moveDown(1);

      // Plan details
      doc
        .fontSize(13)
        .font("Helvetica-Bold")
        .text("Plan Details");

      doc.moveDown(0.5);

      doc.fontSize(10).font("Helvetica");

      doc.text(
        `Custom Plan: ${
          request.requestedPlan?.planName || "Custom Plan"
        }`
      );

      doc.text(
        `Job Credits: ${request.requestedPlan?.jobCredits ?? "N/A"}`
      );

      doc.text(
        `Candidate Credits: ${
          request.requestedPlan?.candidateCredits ?? "N/A"
        }`
      );

      doc.text(
        `Maximum Job Posts: ${
          request.requestedPlan?.maxJobPosts ?? "N/A"
        }`
      );

      doc.text(
        `AI Sourcing Credits: ${
          request.requestedPlan?.aiSourcingCredits ?? "N/A"
        }`
      );

      doc.text(
        `Team User Limit: ${
          request.requestedPlan?.teamUserLimit ?? "N/A"
        }`
      );

      if (request.requirementsMessage) {
        doc.moveDown(0.5);

        doc
          .font("Helvetica-Bold")
          .text("Additional Requirements:");

        doc
          .font("Helvetica")
          .text(request.requirementsMessage);
      }

      doc.moveDown(1);

      doc
        .moveTo(50, doc.y)
        .lineTo(545, doc.y)
        .stroke();

      doc.moveDown(1);

      // Tax and amount details
      doc
        .fontSize(12)
        .font("Helvetica-Bold")
        .text("Amount Details");

      doc.moveDown(0.5);

      doc.fontSize(10).font("Helvetica");

      addLine(
        doc,
        "Taxable Amount",
        formatCurrency(baseAmount)
      );

      if (taxType === "INTRA_STATE") {
        addLine(doc, "CGST", formatCurrency(cgst));
        addLine(doc, "SGST", formatCurrency(sgst));
      } else {
        addLine(doc, "IGST", formatCurrency(igst));
      }

      addLine(
        doc,
        "Total GST",
        formatCurrency(gstAmount)
      );

      doc.moveDown(0.5);

      doc
        .fontSize(14)
        .font("Helvetica-Bold")
        .text(
          `Grand Total: ${formatCurrency(totalAmount)}`,
          {
            align: "right",
          }
        );

      doc.moveDown(2);

      // Footer
      doc
        .fontSize(9)
        .font("Helvetica")
        .text(
          "This invoice is generated electronically by GreatHire.",
          {
            align: "center",
          }
        );

      doc.text(
        "Please contact GreatHire for invoice-related queries.",
        {
          align: "center",
        }
      );

      doc.end();
    });

    return {
      filePath,
      pdfUrl,
    };
  } catch (error) {
    // Remove incomplete PDF if generation fails.
    await fs.promises.unlink(filePath).catch(() => {});

    throw error;
  }
};

// Generate and save Custom Plan Invoice
export const generateCustomPlanInvoice = async (requestId) => {
  let generatedPdfPath = null;

  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new Error("Invalid Custom Plan Request ID.");
  }

  try {
    const request = await CustomPlanRequest.findById(requestId)
      .populate("recruiter")
      .populate("company");

    if (!request) {
      throw new Error("Custom Plan Request not found.");
    }

    if (request.negotiation?.status !== "Agreed") {
      throw new Error(
        "Recruiter must accept the price before invoice generation."
      );
    }

    const baseAmount = Number(request.agreedPrice);

    if (
      !Number.isFinite(baseAmount) ||
      baseAmount <= 0
    ) {
      throw new Error("Valid agreed price is required.");
    }

    if (request.invoice?.status === "Generated") {
      throw new Error("Invoice has already been generated.");
    }

    if (!request.company || !request.recruiter) {
      throw new Error(
        "Company or recruiter details are missing."
      );
    }

    const settings = await InvoiceSettings.findOne({
      isActive: true,
    });

    if (!settings) {
      throw new Error(
        "Admin must configure Invoice Settings first."
      );
    }

    // Validate seller details
    if (
      !settings.businessName ||
      !settings.gstin ||
      !settings.registeredAddress ||
      !settings.state ||
      !settings.stateCode
    ) {
      throw new Error(
        "Complete seller business details are required."
      );
    }

    // GST rate must be configured by the company.
    if (
      settings.gstRate === null ||
      settings.gstRate === undefined ||
      settings.gstRate === ""
    ) {
      throw new Error(
        "GST rate must be confirmed and configured first."
      );
    }

    const gstRate = Number(settings.gstRate);

    if (
      !Number.isFinite(gstRate) ||
      gstRate < 0 ||
      gstRate > 100
    ) {
      throw new Error("Invalid GST rate configured.");
    }

    // Buyer state validation
    const buyerState = request.company.address?.state;

    if (!buyerState) {
      throw new Error(
        "Company registered state is required for GST calculation."
      );
    }

    // Calculate GST
    const gstAmount = Number(
      ((baseAmount * gstRate) / 100).toFixed(2)
    );

    const isSameState =
      normalizeState(settings.state) ===
      normalizeState(buyerState);

    const taxType = isSameState
      ? "INTRA_STATE"
      : "INTER_STATE";

    const cgst = isSameState
      ? Number((gstAmount / 2).toFixed(2))
      : 0;

    const sgst = isSameState
      ? Number((gstAmount - cgst).toFixed(2))
      : 0;

    const igst = isSameState ? 0 : gstAmount;

    const totalAmount = Number(
      (baseAmount + gstAmount).toFixed(2)
    );

    // Generate invoice number and date
    const invoiceNumber = await generateInvoiceNumber(settings);

    const invoiceDate = new Date();

    // Generate PDF
    const pdf = await createInvoicePdf({
      request,
      settings,
      invoiceNumber,
      invoiceDate,
      baseAmount,
      gstAmount,
      totalAmount,
      taxType,
      cgst,
      sgst,
      igst,
    });

    generatedPdfPath = pdf.filePath;

    // Update invoice subdocument safely
    request.invoice.status = "Generated";
    request.invoice.invoiceNumber = invoiceNumber;
    request.invoice.invoiceDate = invoiceDate;
    request.invoice.pdfUrl = pdf.pdfUrl;
    request.invoice.baseAmount = baseAmount;
    request.invoice.gstAmount = gstAmount;
    request.invoice.totalAmount = totalAmount;

    await request.save();

    return {
      invoiceNumber,
      invoiceDate,
      baseAmount,
      gstAmount,
      totalAmount,
      taxType,
      cgst,
      sgst,
      igst,
      pdfUrl: pdf.pdfUrl,
    };
  } catch (error) {
    // If database save fails after PDF creation,
    // remove the orphan PDF.
    if (generatedPdfPath) {
      await fs.promises
        .unlink(generatedPdfPath)
        .catch(() => {});
    }

    throw error;
  }
};
