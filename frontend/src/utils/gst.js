// 18% GST is added on top of every plan base price at checkout.
// The backend (plans.config.js) is authoritative — these helpers are display-only.
export const GST_RATE = 0.18;

// Base price + 18% GST, rounded to 2 decimals (paise-safe for Razorpay)
export const withGst = (basePrice) =>
  Math.round(Number(basePrice || 0) * (1 + GST_RATE) * 100) / 100;

// Indian grouping with 2 decimals: 3538.82 -> "3,538.82"
export const formatInr = (amount) =>
  Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
