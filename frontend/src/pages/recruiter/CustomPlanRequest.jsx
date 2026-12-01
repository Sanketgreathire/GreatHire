
import  { useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../utils/api.js";

const CustomPlanRequest = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    planName: "Custom Enterprise Plan",
    jobCredits: 500,
    candidateCredits: 1000,
    maxJobPosts: 200,
    aiSourcingCredits: 300,
    teamUserLimit: 10,
    expectedPrice: "",
    features: [
      "AI Resume Screening",
      "Advanced Candidate Search",
      "Team Management",
    ],
    requirementsMessage: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleFeatureChange = (e) => {
    const features = e.target.value
      .split(",")
      .map((feature) => feature.trim())
      .filter(Boolean);

    setFormData((prev) => ({
      ...prev,
      features,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess(false);
    setLoading(true);

    try {
      const payload = {
        requestedPlan: {
          planName: formData.planName,
          jobCredits: Number(formData.jobCredits),
          candidateCredits: Number(formData.candidateCredits),
          maxJobPosts: Number(formData.maxJobPosts),
          aiSourcingCredits: Number(formData.aiSourcingCredits),
          teamUserLimit: Number(formData.teamUserLimit),
          features: formData.features,
        },
        expectedPrice: Number(formData.expectedPrice),
        requirementsMessage: formData.requirementsMessage,
      };

      await API.post(
        "/v1/custom-plan-requests/recruiter",
        payload,
        { withCredentials: true }
      );

      setSuccess(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to submit your custom plan request. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "mb-1.5 block text-sm font-medium text-gray-700";

  if (success) {
    return (
      <div className="mx-auto max-w-3xl p-4 md:p-8">
        <div className="rounded-2xl border border-green-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl text-green-600">
            ✓
          </div>

          <h2 className="text-2xl font-semibold text-gray-900">
            Request Submitted Successfully!
          </h2>

          <p className="mt-3 text-sm leading-6 text-gray-600">
            Your Custom Plan Request has been submitted to GreatHire.
            Our Admin team will review your requirements and contact
            you through email.
          </p>

          <button
            type="button"
            onClick={() =>
              navigate("/recruiter/dashboard/custom-plan-requests")
            }
            className="mt-6 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            View My Requests
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <div className="mb-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mb-4 text-sm font-medium text-blue-600 hover:text-blue-800"
        >
          ← Back
        </button>

        <h1 className="text-2xl font-bold text-gray-900 md:text-3xl">
          Request a Custom Plan
        </h1>

        <p className="mt-2 text-sm text-gray-600">
          Tell us what your recruitment team needs. GreatHire will
          review your requirements and contact you with an offer.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm md:p-8"
      >
        {/* Plan Information */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Plan Requirements
          </h2>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Requested Plan Name</label>
              <input
                name="planName"
                value={formData.planName}
                onChange={handleChange}
                className={inputClass}
                maxLength={100}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Number of Job Credits</label>
              <input
                type="number"
                name="jobCredits"
                min="0"
                step="1"
                value={formData.jobCredits}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Candidate Credits</label>
              <input
                type="number"
                name="candidateCredits"
                min="0"
                step="1"
                value={formData.candidateCredits}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Maximum Job Posts</label>
              <input
                type="number"
                name="maxJobPosts"
                min="0"
                step="1"
                value={formData.maxJobPosts}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>AI Sourcing Credits</label>
              <input
                type="number"
                name="aiSourcingCredits"
                min="0"
                step="1"
                value={formData.aiSourcingCredits}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Team User Limit</label>
              <input
                type="number"
                name="teamUserLimit"
                min="1"
                step="1"
                value={formData.teamUserLimit}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>
          </div>
        </section>

        <div className="border-t border-gray-200" />

        {/* Features */}
        <section>
          <h2 className="mb-2 text-lg font-semibold text-gray-900">
            Required Features
          </h2>

          <label className={labelClass}>
            Features (separate with commas)
          </label>

          <input
            type="text"
            value={formData.features.join(", ")}
            onChange={handleFeatureChange}
            className={inputClass}
            placeholder="AI Resume Screening, Team Management"
          />

          <p className="mt-1 text-xs text-gray-500">
            Enter the features your recruitment team needs.
          </p>
        </section>

        <div className="border-t border-gray-200" />

        {/* Price */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Expected Budget
          </h2>

          <label className={labelClass}>
            Your Expected Price (₹)
          </label>

          <input
            type="number"
            name="expectedPrice"
            min="0"
            step="0.01"
            value={formData.expectedPrice}
            onChange={handleChange}
            className={inputClass}
            placeholder="Enter your expected price"
            required
          />

          <p className="mt-1 text-xs text-gray-500">
            This is your expected budget. The final price will be
            confirmed after email negotiation with GreatHire.
          </p>
        </section>

        <div className="border-t border-gray-200" />

        {/* Additional Requirements */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Additional Requirements
          </h2>

          <label className={labelClass}>
            Tell us more about your requirements
          </label>

          <textarea
            name="requirementsMessage"
            value={formData.requirementsMessage}
            onChange={handleChange}
            rows={5}
            maxLength={2000}
            className={inputClass}
            placeholder="Describe your recruitment team's requirements..."
          />

          <p className="mt-1 text-right text-xs text-gray-500">
            {formData.requirementsMessage.length}/2000
          </p>
        </section>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-gray-200 pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-lg border border-gray-300 px-6 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Submitting..." : "Submit Custom Plan Request"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CustomPlanRequest;
