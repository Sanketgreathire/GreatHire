
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import API from "../../utils/api.js";
import CustomPlanPayment from "./CustomPlanPayment";

const CustomPlanRequestDetails = () => {
  const { requestId } = useParams();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Offer decision states
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState("");
  const [decisionSuccess, setDecisionSuccess] = useState("");

  // Invoice download states
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");

  // Fetch request details
  const fetchRequestDetails = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await API.get(
        `/v1/custom-plan-requests/recruiter/my-requests/${requestId}`,
        { withCredentials: true }
      );

      const data = response.data;
      setRequest(data.request || data.data || data);
    } catch (err) {
      console.error("Custom plan request details error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load request details."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (requestId) {
      fetchRequestDetails();
    }
  }, [requestId]);

  // Accept or reject admin offer
  const handleOfferDecision = async (decision) => {
    const action =
      decision === "accept" ? "accept-offer" : "reject-offer";

    const confirmed = window.confirm(
      decision === "accept"
        ? "Are you sure you want to accept this price offer?"
        : "Are you sure you want to reject this price offer?"
    );

    if (!confirmed) return;

    try {
      setDecisionLoading(true);
      setDecisionError("");
      setDecisionSuccess("");

      await API.post(
        `/v1/custom-plan-requests/recruiter/my-requests/${requestId}/${action}`,
        {},
        { withCredentials: true }
      );

      setDecisionSuccess(
        decision === "accept"
          ? "Offer accepted successfully."
          : "Offer rejected. The admin has been notified."
      );

      await fetchRequestDetails();
    } catch (err) {
      setDecisionError(
        err.response?.data?.message ||
          "Unable to submit your decision. Please try again."
      );
    } finally {
      setDecisionLoading(false);
    }
  };

  // Secure Invoice PDF Download
  const handleDownloadInvoice = async () => {
    try {
      setDownloadingInvoice(true);
      setInvoiceError("");

      const response = await API.get(
        `/v1/custom-plan-requests/${requestId}/invoice/download`,
        {
          responseType: "blob",
          withCredentials: true,
        }
      );

      const blob = new Blob([response.data], {
        type: "application/pdf",
      });

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = downloadUrl;

      link.download = `${
        request?.invoice?.invoiceNumber || "GreatHire-Invoice"
      }.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error("Invoice Download Error:", err);

      setInvoiceError(
        "Invoice download failed. Please try again."
      );
    } finally {
      setDownloadingInvoice(false);
    }
  };

  // Formatting helpers
  const formatPrice = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (date) =>
    date ? new Date(date).toLocaleString("en-IN") : "—";

  // Status badge
  const Status = ({ value }) => {
    const status = value || "Pending";
    const normalized = status.toLowerCase();

    let color =
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400";

    if (
      ["approved", "active", "paid", "agreed"].includes(normalized)
    ) {
      color =
        "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
    } else if (
      ["rejected", "failed", "expired", "cancelled"].includes(normalized)
    ) {
      color =
        "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
    } else if (
      [
        "in progress",
        "under verification",
        "generated",
      ].includes(normalized)
    ) {
      color =
        "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
    }

    return (
      <span
        className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${color}`}
      >
        {status}
      </span>
    );
  };

  // Information display
  const Info = ({ label, value }) => (
    <div>
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {label}
      </p>

      <p className="mt-1 font-semibold text-gray-800 dark:text-white break-words">
        {value ?? "—"}
      </p>
    </div>
  );

  // Loading
  if (loading) {
    return (
      <div className="p-6 text-center text-gray-600 dark:text-gray-300">
        Loading request details...
      </div>
    );
  }

  // Error
  if (error || !request) {
    return (
      <div className="p-6">
        <div className="bg-red-100 text-red-700 p-4 rounded-lg">
          {error || "Request not found."}
        </div>

        <button
          onClick={() =>
            navigate("/recruiter/dashboard/custom-plan-requests")
          }
          className="mt-4 text-blue-600 font-semibold"
        >
          Back to My Requests
        </button>
      </div>
    );
  }

  const plan = request.requestedPlan || {};
  const negotiation = request.negotiation || {};
  const invoice = request.invoice || {};
  const payment = request.payment || {};
  const approval = request.approval || {};
  const activation = request.activation || {};

  const offers = negotiation.offers || [];

  const latestOffer = offers.length
    ? offers[offers.length - 1]
    : null;

  // Only latest Admin offer can be accepted or rejected.
  const canRespondToOffer =
  latestOffer?.offeredBy?.toLowerCase() === "admin" &&
  ["Pending", "In Progress"].includes(negotiation.status);

  return (
    <div className="p-4 md:p-6 space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
            Custom Plan Request Details
          </h1>

          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Request ID: {request._id}
          </p>
        </div>

        <button
          onClick={() =>
            navigate("/recruiter/dashboard/custom-plan-requests")
          }
          className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
        >
          Back to My Requests
        </button>
      </div>

      {/* Requested Plan */}
      <section className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm border border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-5">
          Requested Plan
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <Info label="Plan Name" value={plan.planName} />

          <Info label="Job Credits" value={plan.jobCredits} />

          <Info
            label="Candidate Credits"
            value={plan.candidateCredits}
          />

          <Info
            label="Maximum Job Posts"
            value={plan.maxJobPosts}
          />

          <Info
            label="AI Sourcing Credits"
            value={plan.aiSourcingCredits}
          />

          <Info
            label="Team User Limit"
            value={plan.teamUserLimit}
          />

          <Info
            label="Expected Price"
            value={formatPrice(request.expectedPrice)}
          />

          <Info
            label="Agreed Price"
            value={
              request.agreedPrice != null
                ? formatPrice(request.agreedPrice)
                : "Not agreed yet"
            }
          />

          <Info
            label="Submitted On"
            value={formatDate(request.createdAt)}
          />
        </div>

        {plan.features?.length > 0 && (
          <div className="mt-6">
            <h3 className="font-semibold text-gray-800 dark:text-white mb-3">
              Requested Features
            </h3>

            <ul className="list-disc pl-5 space-y-2 text-gray-600 dark:text-gray-300">
              {plan.features.map((feature, index) => (
                <li key={index}>{feature}</li>
              ))}
            </ul>
          </div>
        )}

        {request.requirementsMessage && (
          <div className="mt-6">
            <h3 className="font-semibold text-gray-800 dark:text-white mb-2">
              Additional Requirements
            </h3>

            <p className="text-gray-600 dark:text-gray-300 whitespace-pre-wrap">
              {request.requirementsMessage}
            </p>
          </div>
        )}
      </section>

      {/* Negotiation */}
      <section className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm border border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-4">
          Negotiation
        </h2>

        <div className="flex flex-wrap items-center gap-3 mb-4">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Status:
          </span>

          <Status value={negotiation.status} />
        </div>

        {offers.length > 0 ? (
          <div className="space-y-3">
            {offers.map((offer, index) => (
              <div
                key={offer._id || index}
                className="border border-gray-200 dark:border-gray-700 rounded-lg p-4"
              >
                <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                  <p className="font-semibold text-gray-800 dark:text-white">
                    Offer by {offer.offeredBy || "—"}
                  </p>

                  <p className="font-bold text-gray-800 dark:text-white">
                    {formatPrice(offer.amount)}
                  </p>
                </div>

                {offer.message && (
                  <p className="text-sm text-gray-600 dark:text-gray-300 mt-2 whitespace-pre-wrap">
                    {offer.message}
                  </p>
                )}

                <p className="text-xs text-gray-400 mt-2">
                  {formatDate(offer.offeredAt)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            No negotiation offers yet.
          </p>
        )}

        {/* Accept / Reject Offer */}
        {canRespondToOffer && (
          <div className="mt-6 border-t border-gray-200 dark:border-gray-700 pt-5">
            <h3 className="font-semibold text-gray-800 dark:text-white mb-2">
              Admin Price Offer
            </h3>

            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
              Admin has offered{" "}
              <strong>{formatPrice(latestOffer.amount)}</strong>.
              Please review the offer and select your decision.
            </p>

            {decisionError && (
              <p className="text-sm text-red-600 mb-3">
                {decisionError}
              </p>
            )}

            {decisionSuccess && (
              <p className="text-sm text-green-600 mb-3">
                {decisionSuccess}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleOfferDecision("accept")}
                disabled={decisionLoading}
                className="px-6 py-3 rounded-lg bg-green-600 hover:bg-green-700 text-white font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {decisionLoading
                  ? "Please wait..."
                  : "Accept Offer"}
              </button>

              <button
                type="button"
                onClick={() => handleOfferDecision("reject")}
                disabled={decisionLoading}
                className="px-6 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {decisionLoading
                  ? "Please wait..."
                  : "Reject Offer"}
              </button>
            </div>
          </div>
        )}

        {negotiation.status === "Agreed" && (
          <div className="mt-5 rounded-lg bg-green-50 dark:bg-green-900/20 p-4 text-sm text-green-700 dark:text-green-300">
            You have accepted the offer. Agreed Price:{" "}
            <strong>{formatPrice(request.agreedPrice)}</strong>
          </div>
        )}
      </section>

      {/* Invoice & Payment */}
      <section className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm border border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-5">
          Invoice & Payment
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Invoice Status
            </p>
            <div className="mt-1">
              <Status value={invoice.status} />
            </div>
          </div>

          <Info
            label="Invoice Number"
            value={invoice.invoiceNumber || "Not generated"}
          />

          <Info
            label="Invoice Date"
            value={formatDate(invoice.invoiceDate)}
          />

          <Info
            label="Taxable Amount"
            value={
              invoice.baseAmount != null
                ? formatPrice(invoice.baseAmount)
                : "—"
            }
          />

          <Info
            label="GST Amount"
            value={
              invoice.gstAmount != null
                ? formatPrice(invoice.gstAmount)
                : "—"
            }
          />

          <Info
            label="Invoice Total"
            value={
              invoice.totalAmount != null
                ? formatPrice(invoice.totalAmount)
                : "—"
            }
          />

          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Payment Status
            </p>
            <div className="mt-1">
              <Status value={payment.status} />
            </div>
          </div>

          <Info
            label="Payment Method"
            value={payment.method || "Not selected"}
          />

          <Info
            label="UTR / Reference Number"
            value={payment.utrNumber || "—"}
          />
        </div>

        {/* Invoice Download */}
        {invoiceError && (
          <p className="mt-4 text-sm text-red-600">
            {invoiceError}
          </p>
        )}

        {invoice.status === "Generated" && (
          <div className="mt-6 border-t border-gray-200 dark:border-gray-700 pt-5">
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
              Your invoice has been generated. You can securely download your PDF copy here.
            </p>

            <button
              type="button"
              onClick={handleDownloadInvoice}
              disabled={downloadingInvoice}
              className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {downloadingInvoice
                ? "Downloading Invoice..."
                : "Download Invoice PDF"}
            </button>
          </div>
        )}

        {invoice.status !== "Generated" && (
          <p className="mt-5 text-sm text-gray-500 dark:text-gray-400">
            Invoice will be available here after the admin generates it.
          </p>
        )}
      </section>

            {/* Custom Plan Payment Component */}
      {invoice.status === "Generated" && (
        <CustomPlanPayment
          request={request}
          onPaymentUpdated={fetchRequestDetails}
        />
      )}

      {/* Approval & Activation */}
      <section className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm border border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-5">
          Admin Approval & Plan Activation
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Approval Status
            </p>
            <div className="mt-1">
              <Status value={approval.status} />
            </div>
          </div>

          <Info
            label="Admin Remarks"
            value={approval.remarks || "No remarks"}
          />

          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Activation Status
            </p>
            <div className="mt-1">
              <Status value={activation.status} />
            </div>
          </div>

          <Info
            label="Activated On"
            value={formatDate(activation.activatedAt)}
          />

          <Info
            label="Expiry Date"
            value={formatDate(activation.expiryDate)}
          />
        </div>
      </section>
    </div>
  );
};

export default CustomPlanRequestDetails;
