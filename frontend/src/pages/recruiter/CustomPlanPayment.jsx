
import React, { useState } from "react";
import API from "../../utils/api.js";

const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";

    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
};

const CustomPlanPayment = ({ request, onPaymentUpdated }) => {
  const [method, setMethod] = useState("Razorpay");
  const [utrNumber, setUtrNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!request) return null;

  const payment = request.payment || {};
  const invoice = request.invoice || {};

  const formatPrice = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const canPay =
    request.negotiation?.status === "Agreed" &&
    invoice.status === "Generated" &&
    payment.status !== "Paid";

  const handleRazorpayPayment = async () => {
    try {
      setLoading(true);
      setError("");
      setMessage("");

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded) {
        throw new Error("Unable to load Razorpay checkout. Please try again.");
      }

      // Create order using the backend invoice amount.
      const orderResponse = await API.post(
        `/v1/custom-plan-requests/${request._id}/payment/create-order`
      );

      const orderData = orderResponse.data?.data;

      if (!orderData?.orderId || !orderData?.keyId) {
        throw new Error("Invalid payment order response from server.");
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "GreatHire",
        description: `Custom Plan Invoice ${orderData.invoiceNumber || ""}`,
        order_id: orderData.orderId,

        handler: async (response) => {
          try {
            setLoading(true);

            await API.post(
              `/v1/custom-plan-requests/${request._id}/payment/verify`,
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }
            );

            setMessage("Payment completed and verified successfully.");
            await onPaymentUpdated?.();
          } catch (verificationError) {
            setError(
              verificationError.response?.data?.message ||
                "Payment verification failed. Please contact GreatHire support."
            );
          } finally {
            setLoading(false);
          }
        },

        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },

        theme: {
          color: "#2563eb",
        },
      };

      const checkout = new window.Razorpay(options);

      checkout.on("payment.failed", (response) => {
        setError(
          response.error?.description || "Payment failed. Please try again."
        );
        setLoading(false);
      });

      checkout.open();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to start payment."
      );
      setLoading(false);
    }
  };

  const handleManualPayment = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);
      setError("");
      setMessage("");

      await API.post(
        `/v1/custom-plan-requests/${request._id}/payment/manual`,
        {
          method,
          utrNumber: utrNumber.trim(),
        }
      );

      setMessage(
        "Payment reference submitted successfully. Admin will verify your payment."
      );

      setUtrNumber("");
      await onPaymentUpdated?.();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to submit payment details."
      );
    } finally {
      setLoading(false);
    }
  };

  const statusStyles = {
    Pending: "bg-yellow-100 text-yellow-800",
    "Under Verification": "bg-blue-100 text-blue-800",
    Paid: "bg-green-100 text-green-800",
    Failed: "bg-red-100 text-red-800",
  };

  return (
    <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-gray-900">
        Custom Plan Payment
      </h2>

      <div className="mt-4 rounded-lg bg-gray-50 p-4">
        <p className="text-sm text-gray-600">Invoice Amount</p>

        <p className="mt-1 text-2xl font-bold text-gray-900">
          {formatPrice(invoice.totalAmount)}
        </p>

        <p className="mt-1 text-sm text-gray-500">
          Invoice: {invoice.invoiceNumber || "Not available"}
        </p>

        <div className="mt-3">
          <span
            className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
              statusStyles[payment.status] ||
              "bg-gray-100 text-gray-700"
            }`}
          >
            Payment: {payment.status || "Pending"}
          </span>
        </div>
      </div>

      {payment.status === "Paid" && (
        <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="font-semibold text-green-800">
            Payment successfully verified.
          </p>
          <p className="mt-1 text-sm text-green-700">
            Your Custom Plan is awaiting the required Admin approval and
            activation process.
          </p>
        </div>
      )}

      {payment.status === "Under Verification" && (
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
          <p className="font-semibold text-blue-800">
            Manual payment verification is pending.
          </p>
          <p className="mt-1 text-sm text-blue-700">
            UTR / Reference: {payment.utrNumber}
          </p>
        </div>
      )}

      {canPay && (
        <>
          <div className="mt-5">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Select Payment Method
            </label>

            <div className="flex flex-wrap gap-4">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="Razorpay"
                  checked={method === "Razorpay"}
                  onChange={(e) => setMethod(e.target.value)}
                />
                <span className="text-sm">Online Payment (Razorpay)</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="Bank Transfer"
                  checked={method === "Bank Transfer"}
                  onChange={(e) => setMethod(e.target.value)}
                />
                <span className="text-sm">Bank Transfer</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="UPI"
                  checked={method === "UPI"}
                  onChange={(e) => setMethod(e.target.value)}
                />
                <span className="text-sm">UPI</span>
              </label>
            </div>
          </div>

          {method === "Razorpay" ? (
            <button
              type="button"
              onClick={handleRazorpayPayment}
              disabled={loading}
              className="mt-5 w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Processing..." : `Pay ${formatPrice(invoice.totalAmount)}`}
            </button>
          ) : (
            <form onSubmit={handleManualPayment} className="mt-5">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                UTR / Transaction Reference Number
              </label>

              <input
                type="text"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="Enter your UTR / transaction reference"
                minLength={6}
                maxLength={40}
                required
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-blue-500"
              />

              <button
                type="submit"
                disabled={loading || utrNumber.trim().length < 6}
                className="mt-4 w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Submitting..." : "Submit Payment Reference"}
              </button>
            </form>
          )}
        </>
      )}

      {message && (
        <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {message}
        </p>
      )}

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
};

export default CustomPlanPayment;
