
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../../utils/api.js";
import Navbar from "@/components/admin/Navbar";

const formatPrice = (price) =>
  `₹${Number(price || 0).toLocaleString("en-IN")}`;

const StatusBadge = ({ status }) => {
  const styles = {
    Pending: "bg-yellow-100 text-yellow-700",
    "In Progress": "bg-blue-100 text-blue-700",
    Agreed: "bg-green-100 text-green-700",
    Rejected: "bg-red-100 text-red-700",
    Paid: "bg-green-100 text-green-700",
    Approved: "bg-green-100 text-green-700",
    Active: "bg-green-100 text-green-700",
    Generated: "bg-green-100 text-green-700",
    "Not Generated": "bg-gray-100 text-gray-700",
    "Under Verification": "bg-blue-100 text-blue-700",
    Failed: "bg-red-100 text-red-700",
  };

  return (
    <span
      className={`px-3 py-1 rounded-full text-xs font-semibold ${styles[status] || "bg-gray-100 text-gray-700"
        }`}
    >
      {status || "Pending"}
    </span>
  );
};

const DetailItem = ({ label, value }) => (
  <div className="border-b border-gray-100 dark:border-gray-700 py-3">
    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">
      {label}
    </p>

    <p className="text-sm font-medium text-gray-800 dark:text-gray-200 break-words">
      {value ?? "Not provided"}
    </p>
  </div>
);

const AdminCustomPlanRequestDetails = () => {
  const { requestId } = useParams();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Send Offer states
  const [offerAmount, setOfferAmount] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [sendingOffer, setSendingOffer] = useState(false);
  const [offerError, setOfferError] = useState("");
  const [offerSuccess, setOfferSuccess] = useState("");

  // Invoice states
  const [generatingInvoice, setGeneratingInvoice] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const [invoiceSuccess, setInvoiceSuccess] = useState("");

  // Manual Payment Verification states
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState("");

  // Custom Plan Approval states
  const [durationInMonths, setDurationInMonths] = useState("12");
  const [approvalRemarks, setApprovalRemarks] = useState("");
  const [processingApproval, setProcessingApproval] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const [approvalSuccess, setApprovalSuccess] = useState("");

  // Fetch request details
  const fetchRequest = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await API.get(
        `/v1/custom-plan-requests/admin/${requestId}`,
        { withCredentials: true }
      );

      const data = response.data;
      setRequest(data.request || data.data || data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load custom plan request."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequest();
  }, [requestId]);

  // Send price offer
  const handleSendOffer = async (e) => {
    e.preventDefault();

    setOfferError("");
    setOfferSuccess("");

    const amount = Number(offerAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setOfferError("Please enter a valid offer amount.");
      return;
    }

    if (!offerMessage.trim()) {
      setOfferError("Please enter an offer message.");
      return;
    }

    try {
      setSendingOffer(true);

      await API.post(
        `/v1/custom-plan-requests/admin/${requestId}/offers`,
        {
          amount,
          message: offerMessage.trim(),
        },
        { withCredentials: true }
      );

      setOfferSuccess(
        "Price offer sent successfully to the recruiter."
      );

      setOfferAmount("");
      setOfferMessage("");

      await fetchRequest();
    } catch (err) {
      setOfferError(
        err.response?.data?.message ||
        "Unable to send price offer. Please try again."
      );
    } finally {
      setSendingOffer(false);
    }
  };

  // Generate invoice
  const handleGenerateInvoice = async () => {
    if (
      !window.confirm(
        "Are you sure you want to generate this invoice?"
      )
    ) {
      return;
    }

    setInvoiceError("");
    setInvoiceSuccess("");

    try {
      setGeneratingInvoice(true);

      const response = await API.post(
        `/v1/custom-plan-requests/admin/${requestId}/generate-invoice`,
        {},
        { withCredentials: true }
      );

      setInvoiceSuccess(
        response.data?.message ||
        "Invoice generated successfully."
      );

      await fetchRequest();
    } catch (err) {
      setInvoiceError(
        err.response?.data?.message ||
        "Unable to generate invoice."
      );
    } finally {
      setGeneratingInvoice(false);
    }
  };

  // Secure invoice PDF download
  const handleDownloadInvoice = async () => {
    setInvoiceError("");

    try {
      setDownloadingInvoice(true);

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
      link.download = `${request?.invoice?.invoiceNumber || "GreatHire-Invoice"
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

  // Verify manual Bank Transfer / UPI payment
  const handleVerifyManualPayment = async (status) => {
    const action = status === "Paid" ? "approve" : "reject";

    if (
      !window.confirm(
        `Are you sure you want to ${action} this manual payment?`
      )
    ) {
      return;
    }

    setPaymentError("");
    setPaymentSuccess("");

    try {
      setVerifyingPayment(true);

      const response = await API.post(
        `/v1/custom-plan-requests/admin/${requestId}/payment/verify-manual`,
        { status },
        { withCredentials: true }
      );

      setPaymentSuccess(
        response.data?.message ||
        `Manual payment marked as ${status}.`
      );

      await fetchRequest();
    } catch (err) {
      setPaymentError(
        err.response?.data?.message ||
        "Unable to verify manual payment."
      );
    } finally {
      setVerifyingPayment(false);
    }
  };

  // Approve Custom Plan
  const handleApproveCustomPlan = async () => {
    const duration = Number(durationInMonths);

    if (!Number.isInteger(duration) || duration < 1) {
      setApprovalError("Please enter a valid duration in months.");
      return;
    }

    if (
      !window.confirm(
        `Are you sure you want to approve this Custom Plan for ${duration} months?`
      )
    ) {
      return;
    }

    setApprovalError("");
    setApprovalSuccess("");

    try {
      setProcessingApproval(true);

      const response = await API.post(
        `/v1/custom-plan-requests/admin/${requestId}/approve`,
        {
          durationInMonths: duration,
          remarks: approvalRemarks.trim(),
        },
        { withCredentials: true }
      );

      setApprovalSuccess(
        response.data?.message || "Custom Plan approved successfully."
      );

      await fetchRequest();
    } catch (err) {
      setApprovalError(
        err.response?.data?.message ||
        "Unable to approve Custom Plan."
      );
    } finally {
      setProcessingApproval(false);
    }
  };

  // Reject Custom Plan
  const handleRejectCustomPlan = async () => {
    if (!approvalRemarks.trim()) {
      setApprovalError("Please enter a reason for rejection.");
      return;
    }

    if (
      !window.confirm(
        "Are you sure you want to reject this Custom Plan request?"
      )
    ) {
      return;
    }

    setApprovalError("");
    setApprovalSuccess("");

    try {
      setProcessingApproval(true);

      const response = await API.post(
        `/v1/custom-plan-requests/admin/${requestId}/reject`,
        {
          remarks: approvalRemarks.trim(),
        },
        { withCredentials: true }
      );

      setApprovalSuccess(
        response.data?.message || "Custom Plan rejected successfully."
      );

      await fetchRequest();
    } catch (err) {
      setApprovalError(
        err.response?.data?.message ||
        "Unable to reject Custom Plan."
      );
    } finally {
      setProcessingApproval(false);
    }
  };

  if (loading) {
    return (
      <>
        <Navbar linkName={"Custom Plan Requests"} />
        <div className="flex justify-center items-center min-h-[50vh]">
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
        </div>
      </>
    );
  }

  if (error || !request) {
    return (
      <>
        <Navbar linkName={"Custom Plan Requests"} />
        <div className="p-6">
          <p className="text-red-600 mb-4">
            {error || "Request not found."}
          </p>

          <button
            onClick={() => navigate("/admin/custom-plan-requests")}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg"
          >
            Back to Requests
          </button>
        </div>
      </>
    );
  }

  const recruiter = request.recruiter || {};
  const company = request.company || {};
  const plan = request.requestedPlan || {};

  const negotiationStatus =
    request.negotiation?.status || "Pending";

  return (
      <>
    <Navbar linkName={"Custom Plan Requests"} />
    <div className="max-w-6xl mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Custom Plan Request Details
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Request ID: {request._id}
          </p>
        </div>

        <button
          onClick={() => navigate("/admin/custom-plan-requests")}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm"
        >
          Back to Requests
        </button>
      </div>

      {/* Recruiter and Company */}
      <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
          Recruiter & Company Information
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
          <DetailItem
            label="Recruiter Name"
            value={
              recruiter.fullName ||
              recruiter.fullname ||
              recruiter.name
            }
          />

          <DetailItem
            label="Recruiter Email"
            value={
              recruiter.emailId?.email || recruiter.email
            }
          />

          <DetailItem
            label="Company Name"
            value={company.companyName || company.name}
          />

          <DetailItem
            label="Company Email"
            value={company.adminEmail}
          />
        </div>
      </section>

      {/* Requested Plan */}
      <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
          Requested Plan Details
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
          <DetailItem label="Plan Name" value={plan.planName} />

          <DetailItem
            label="Current Plan"
            value={request.currentPlan?.planName}
          />

          <DetailItem
            label="Job Credits"
            value={plan.jobCredits}
          />

          <DetailItem
            label="Candidate Credits"
            value={plan.candidateCredits}
          />

          <DetailItem
            label="Maximum Job Posts"
            value={plan.maxJobPosts}
          />

          <DetailItem
            label="AI Sourcing Credits"
            value={plan.aiSourcingCredits}
          />

          <DetailItem
            label="Team User Limit"
            value={plan.teamUserLimit}
          />

          <DetailItem
            label="Expected Price"
            value={formatPrice(request.expectedPrice)}
          />
        </div>

        <div className="mt-4">
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">
            Requested Features
          </p>

          {plan.features?.length ? (
            <ul className="list-disc pl-5 space-y-1 text-sm text-gray-600 dark:text-gray-300">
              {plan.features.map((feature, index) => (
                <li key={index}>{feature}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">
              No additional features.
            </p>
          )}
        </div>

        <div className="mt-4">
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">
            Requirements Message
          </p>

          <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">
            {request.requirementsMessage || "No message provided."}
          </p>
        </div>
      </section>

      {/* Admin Send Offer */}
      <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
          Send Price Offer
        </h2>

        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          Enter the final price you want to offer to this recruiter.
          An email notification will be sent automatically.
        </p>

        {negotiationStatus === "Agreed" ? (
          <div className="rounded-lg bg-green-50 dark:bg-green-900/20 p-4 text-sm text-green-700 dark:text-green-300">
            Price has already been agreed:{" "}
            <strong>
              {formatPrice(request.agreedPrice)}
            </strong>
          </div>
        ) : (
          <form onSubmit={handleSendOffer} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Offered Amount (₹)
              </label>

              <input
                type="number"
                min="1"
                step="0.01"
                value={offerAmount}
                onChange={(e) =>
                  setOfferAmount(e.target.value)
                }
                placeholder="Enter offered amount"
                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 bg-white dark:bg-gray-900 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Offer Message
              </label>

              <textarea
                rows="4"
                value={offerMessage}
                onChange={(e) =>
                  setOfferMessage(e.target.value)
                }
                placeholder="Write offer details for the recruiter..."
                maxLength={2000}
                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 bg-white dark:bg-gray-900 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                required
              />
            </div>

            {offerError && (
              <p className="text-sm text-red-600">
                {offerError}
              </p>
            )}

            {offerSuccess && (
              <p className="text-sm text-green-600">
                {offerSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={sendingOffer}
              className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {sendingOffer
                ? "Sending Offer..."
                : "Send Offer to Recruiter"}
            </button>
          </form>
        )}
      </section>

      {/* Negotiation */}
      <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
          Negotiation Details
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
          <DetailItem
            label="Negotiation Status"
            value={<StatusBadge status={negotiationStatus} />}
          />

          <DetailItem
            label="Agreed Price"
            value={formatPrice(request.agreedPrice)}
          />
        </div>

        <h3 className="font-semibold text-sm mt-5 mb-3 text-gray-800 dark:text-gray-200">
          Offer History
        </h3>

        {request.negotiation?.offers?.length ? (
          <div className="space-y-3">
            {request.negotiation.offers.map((offer, index) => (
              <div
                key={offer._id || index}
                className="border border-gray-200 dark:border-gray-700 rounded-lg p-4"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-sm font-semibold capitalize">
                    {offer.offeredBy}
                  </span>

                  <span className="font-semibold text-blue-600">
                    {formatPrice(offer.amount)}
                  </span>
                </div>

                <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
                  {offer.message || "No message"}
                </p>

                <p className="text-xs text-gray-400 mt-2">
                  {offer.offeredAt
                    ? new Date(offer.offeredAt).toLocaleString("en-IN")
                    : ""}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500">
            No offers yet.
          </p>
        )}
      </section>

      {/* Invoice and Payment */}
      <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
          Invoice & Payment
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
          <DetailItem
            label="Invoice Status"
            value={
              <StatusBadge status={request.invoice?.status} />
            }
          />

          <DetailItem
            label="Invoice Number"
            value={request.invoice?.invoiceNumber}
          />

          <DetailItem
            label="Invoice Date"
            value={
              request.invoice?.invoiceDate
                ? new Date(
                  request.invoice.invoiceDate
                ).toLocaleDateString("en-IN")
                : "Not generated"
            }
          />

          <DetailItem
            label="Taxable Amount"
            value={formatPrice(request.invoice?.baseAmount)}
          />

          <DetailItem
            label="GST Amount"
            value={formatPrice(request.invoice?.gstAmount)}
          />

          <DetailItem
            label="Invoice Total"
            value={formatPrice(request.invoice?.totalAmount)}
          />

          <DetailItem
            label="Payment Method"
            value={request.payment?.method}
          />

          <DetailItem
            label="Payment Status"
            value={
              <StatusBadge status={request.payment?.status} />
            }
          />

          <DetailItem
            label="UTR / Reference Number"
            value={request.payment?.utrNumber}
          />
        </div>

        {invoiceError && (
          <p className="mt-4 text-sm text-red-600">
            {invoiceError}
          </p>
        )}

        {invoiceSuccess && (
          <p className="mt-4 text-sm text-green-600">
            {invoiceSuccess}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          {request.invoice?.status === "Generated" ? (
            <button
              type="button"
              onClick={handleDownloadInvoice}
              disabled={downloadingInvoice}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {downloadingInvoice
                ? "Downloading..."
                : "Download Invoice PDF"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerateInvoice}
              disabled={
                generatingInvoice ||
                negotiationStatus !== "Agreed"
              }
              className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generatingInvoice
                ? "Generating Invoice..."
                : "Generate Invoice"}
            </button>
          )}
        </div>

        {negotiationStatus !== "Agreed" && (
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
            Invoice can only be generated after the recruiter accepts the price offer.
          </p>
        )}

        {/* Manual Payment Verification */}
        {request.payment?.status === "Under Verification" &&
          ["Bank Transfer", "UPI"].includes(request.payment?.method) && (
            <div className="mt-6 border border-blue-200 dark:border-blue-800 rounded-xl p-5 bg-blue-50 dark:bg-blue-900/10">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Manual Payment Verification
              </h3>

              <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                Recruiter has submitted a manual payment. Verify the
                transaction against your actual bank or UPI statement
                before marking it as Paid.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                <DetailItem
                  label="Payment Method"
                  value={request.payment.method}
                />

                <DetailItem
                  label="UTR / Reference Number"
                  value={request.payment.utrNumber}
                />

                <DetailItem
                  label="Payment Amount"
                  value={formatPrice(request.invoice?.totalAmount)}
                />

                <DetailItem
                  label="Payment Status"
                  value={<StatusBadge status={request.payment.status} />}
                />
              </div>

              {paymentError && (
                <p className="text-sm text-red-600 mb-3">
                  {paymentError}
                </p>
              )}

              {paymentSuccess && (
                <p className="text-sm text-green-600 mb-3">
                  {paymentSuccess}
                </p>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleVerifyManualPayment("Paid")}
                  disabled={verifyingPayment}
                  className="px-5 py-2.5 rounded-lg bg-green-600 hover:bg-green-700 text-white font-semibold disabled:opacity-50"
                >
                  {verifyingPayment ? "Processing..." : "Verify & Mark Paid"}
                </button>

                <button
                  type="button"
                  onClick={() => handleVerifyManualPayment("Failed")}
                  disabled={verifyingPayment}
                  className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
                >
                  {verifyingPayment ? "Processing..." : "Reject Payment"}
                </button>
              </div>
            </div>
          )}

      </section>

      {/* Approval and Activation */}

      {/* Approval and Activation */}
      <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
          Approval & Activation
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
          <DetailItem
            label="Approval Status"
            value={
              <StatusBadge status={request.approval?.status} />
            }
          />

          <DetailItem
            label="Admin Remarks"
            value={request.approval?.remarks}
          />

          <DetailItem
            label="Activation Status"
            value={
              <StatusBadge status={request.activation?.status} />
            }
          />

          <DetailItem
            label="Subscription Duration"
            value={
              request.activation?.durationInMonths
                ? `${request.activation.durationInMonths} Months`
                : "Not set"
            }
          />

          <DetailItem
            label="Activation Date"
            value={
              request.activation?.activatedAt
                ? new Date(
                  request.activation.activatedAt
                ).toLocaleDateString("en-IN")
                : "Not activated"
            }
          />

          <DetailItem
            label="Expiry Date"
            value={
              request.activation?.expiryDate
                ? new Date(
                  request.activation.expiryDate
                ).toLocaleDateString("en-IN")
                : "Not activated"
            }
          />

          <DetailItem
            label="Created At"
            value={
              request.createdAt
                ? new Date(request.createdAt).toLocaleString("en-IN")
                : "Not available"
            }
          />
        </div>

        {
          request.approval?.status === "Pending" &&
          request.activation?.status !== "Active" &&
          negotiationStatus === "Agreed" &&
          request.invoice?.status === "Generated" && (
            <div className="mt-6 border border-gray-200 dark:border-gray-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
                Admin Approval Action
              </h3>

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Subscription Duration
                </label>

                <select
                  value={durationInMonths}
                  onChange={(e) => setDurationInMonths(e.target.value)}
                  disabled={processingApproval}
                  className="w-full md:w-1/2 border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
                >
                  <option value="1">1 Month</option>
                  <option value="3">3 Months</option>
                  <option value="6">6 Months</option>
                  <option value="12">12 Months</option>
                  <option value="24">24 Months</option>
                </select>
              </div>

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Admin Remarks / Rejection Reason
                </label>

                <textarea
                  rows="3"
                  value={approvalRemarks}
                  onChange={(e) => setApprovalRemarks(e.target.value)}
                  disabled={processingApproval}
                  placeholder="Enter approval remarks or rejection reason..."
                  maxLength={2000}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 bg-white dark:bg-gray-900 text-gray-900 dark:text-white resize-y"
                />
              </div>

              {approvalError && (
                <p className="text-sm text-red-600 mb-3">
                  {approvalError}
                </p>
              )}

              {approvalSuccess && (
                <p className="text-sm text-green-600 mb-3">
                  {approvalSuccess}
                </p>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleApproveCustomPlan}
                  disabled={processingApproval}
                  className="px-5 py-3 rounded-lg bg-green-600 hover:bg-green-700 text-white font-semibold disabled:opacity-50"
                >
                  {processingApproval
                    ? "Processing..."
                    : "Approve Custom Plan"}
                </button>

                <button
                  type="button"
                  onClick={handleRejectCustomPlan}
                  disabled={processingApproval}
                  className="px-5 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
                >
                  {processingApproval
                    ? "Processing..."
                    : "Reject Request"}
                </button>
              </div>
            </div>
          )}

        {request.approval?.status === "Approved" && (
          <div className="mt-5 rounded-lg bg-green-50 dark:bg-green-900/20 p-4">
            <p className="text-sm font-semibold text-green-700 dark:text-green-300">
              Custom Plan has been approved.
            </p>

            <p className="text-sm text-green-700 dark:text-green-300 mt-1">
              {request.payment?.status === "Paid"
                ? request.activation?.status === "Active"
                  ? "Payment verified and Custom Plan activated."
                  : "Payment is verified. Activation is pending."
                : "Waiting for verified payment before activation."}
            </p>
          </div>
        )}

        {request.approval?.status === "Rejected" && (
          <div className="mt-5 rounded-lg bg-red-50 dark:bg-red-900/20 p-4">
            <p className="text-sm font-semibold text-red-700 dark:text-red-300">
              This Custom Plan request has been rejected.
            </p>
          </div>
        )}
      </section>

    </div>
      </>
  );
};

export default AdminCustomPlanRequestDetails;
