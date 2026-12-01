
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../utils/api.js";

const MyCustomPlanRequests = () => {
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchRequests = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await API.get(
          "/v1/custom-plan-requests/recruiter/my-requests",
          { withCredentials: true }
        );

        const data = response.data;

        setRequests(
          Array.isArray(data)
            ? data
            : data.requests || data.data || []
        );
      } catch (err) {
        console.error("Fetch custom plan requests error:", err);
        setError(
          err.response?.data?.message ||
          "Unable to load your custom plan requests."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, []);

  const getStatusClass = (status) => {
    const value = String(status || "Pending").toLowerCase();

    if (["approved", "active", "paid", "agreed"].includes(value)) {
      return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
    }

    if (["rejected", "failed", "expired"].includes(value)) {
      return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
    }

    if (["in progress", "under verification"].includes(value)) {
      return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
    }

    return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400";
  };

  const Status = ({ value }) => (
    <span
      className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${getStatusClass(value)}`}
    >
      {value || "Pending"}
    </span>
  );

  if (loading) {
    return (
      <div className="p-6 text-center text-gray-600 dark:text-gray-300">
        Loading your custom plan requests...
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
            My Custom Plan Requests
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            View and track your custom plan requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            navigate("/recruiter/dashboard/custom-plan-request")
          }
          className="px-5 py-3 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition"
        >
          + New Custom Plan Request
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-100 text-red-700">
          {error}
        </div>
      )}

      {!error && requests.length === 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
            No custom plan requests yet
          </h2>
          <p className="text-gray-500 dark:text-gray-400 mt-2">
            You have not submitted any custom plan requests.
          </p>
          <button
            type="button"
            onClick={() =>
              navigate("/recruiter/dashboard/custom-plan-request")
            }
            className="mt-5 px-5 py-3 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
          >
            Request Custom Plan
          </button>
        </div>
      )}

      {requests.length > 0 && (
        <div className="grid grid-cols-1 gap-5">
          {requests.map((request) => (
            <div
              key={request._id}
              className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5"
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-gray-800 dark:text-white">
                    {request.requestedPlan?.planName || "Custom Plan"}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Request ID: {request._id}
                  </p>
                </div>

                <div className="text-sm text-gray-500 dark:text-gray-400">
                  Submitted:{" "}
                  {request.createdAt
                    ? new Date(request.createdAt).toLocaleDateString("en-IN")
                    : "—"}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Expected Price
                  </p>
                  <p className="font-semibold text-gray-800 dark:text-white mt-1">
                    ₹{Number(request.expectedPrice || 0).toLocaleString("en-IN")}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Negotiation
                  </p>
                  <div className="mt-1">
                    <Status value={request.negotiation?.status} />
                  </div>
                </div>

                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Payment
                  </p>
                  <div className="mt-1">
                    <Status value={request.payment?.status} />
                  </div>
                </div>

                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Approval
                  </p>
                  <div className="mt-1">
                    <Status value={request.approval?.status} />
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/recruiter/dashboard/custom-plan-requests/${request._id}`
                    )
                  }
                  className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                >
                  View Details →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyCustomPlanRequests;
