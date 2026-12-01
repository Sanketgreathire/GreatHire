
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../utils/api.js";
import Navbar from "@/components/admin/Navbar";

const CustomPlanRequests = () => {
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
          "/v1/custom-plan-requests/admin",
          { withCredentials: true }
        );

        const data = response.data;

        setRequests(
          Array.isArray(data)
            ? data
            : data.requests || data.data || []
        );
      } catch (err) {
        console.error("Admin custom plan requests error:", err);
        setError(
          err.response?.data?.message ||
          "Unable to load custom plan requests."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, []);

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
      ["rejected", "failed", "expired"].includes(normalized)
    ) {
      color =
        "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
    } else if (
      ["in progress", "under verification"].includes(normalized)
    ) {
      color =
        "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
    }

    return (
      <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${color}`}>
        {status}
      </span>
    );
  };

  const formatPrice = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  if (loading) {
  return (
    <>
      <Navbar linkName={"Custom Plan Requests"} />
      <div className="p-6 text-center text-gray-600 dark:text-gray-300">
        Loading custom plan requests...
      </div>
    </>
  );
}

  return (
    <div className="p-4 md:p-6 space-y-6">
      <Navbar linkName={"Custom Plan Requests"} />
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
         Custom Plan Management
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Manage and review custom plan requests submitted by recruiters.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-100 text-red-700">
          {error}
        </div>
      )}

      {!error && requests.length === 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
            No Custom Plan Requests
          </h2>
          <p className="text-gray-500 dark:text-gray-400 mt-2">
            Recruiter requests will appear here.
          </p>
        </div>
      )}

      {requests.length > 0 && (
        <div className="overflow-x-auto bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
          <table className="w-full min-w-[950px] text-sm text-left">
            <thead className="bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-200">
              <tr>
                <th className="p-4">Recruiter</th>
                <th className="p-4">Company</th>
                <th className="p-4">Plan</th>
                <th className="p-4">Expected Price</th>
                <th className="p-4">Negotiation</th>
                <th className="p-4">Payment</th>
                <th className="p-4">Approval</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>

            <tbody>
              {requests.map((request) => (
                <tr
                  key={request._id}
                  className="border-t border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                >
                  <td className="p-4">
                    <p className="font-semibold">
                      {request.recruiter?.fullName ||
                        request.recruiter?.name ||
                        request.recruiter?.emailId?.email ||
                        "—"}
                    </p>
                    <p className="text-xs text-gray-500">
                      {request.recruiter?.emailId?.email || ""}
                    </p>
                  </td>

                  <td className="p-4">
                    {request.company?.companyName ||
                      request.company?.name ||
                      "—"}
                  </td>

                  <td className="p-4 font-semibold">
                    {request.requestedPlan?.planName || "Custom Plan"}
                  </td>

                  <td className="p-4">
                    {formatPrice(request.expectedPrice)}
                  </td>

                  <td className="p-4">
                    <Status value={request.negotiation?.status} />
                  </td>

                  <td className="p-4">
                    <Status value={request.payment?.status} />
                  </td>

                  <td className="p-4">
                    <Status value={request.approval?.status} />
                  </td>

                  <td className="p-4">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/admin/custom-plan-requests/${request._id}`
                        )
                      }
                      className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CustomPlanRequests;
