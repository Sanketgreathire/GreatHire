import React, { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { FiBookmark, FiBell, FiTrash2, FiX, FiSearch } from "react-icons/fi";
import { BACKEND_URL } from "@/utils/ApiEndPoint";

const API_BASE = `${BACKEND_URL}/api/v1/saved-searches`;

const SavedSearchControls = ({ keyword = "", onApplySearch }) => {
  const { user } = useSelector((state) => state.auth);
  const [savedSearches, setSavedSearches] = useState([]);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [listModalOpen, setListModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    keyword: "",
    location: "",
    experience: "",
    salary: "",
    jobType: "",
    frequency: "Daily",
  });
  const [saving, setSaving] = useState(false);
  const [matchesModal, setMatchesModal] = useState({
    open: false,
    title: "",
    loading: false,
    jobs: [],
  });

  const fetchSavedSearches = async () => {
    if (!user) return;
    try {
      const res = await axios.get(API_BASE, { withCredentials: true });
      if (res.data?.success) {
        setSavedSearches(res.data.savedSearches || []);
      }
    } catch (err) {
      console.error("Failed to fetch saved searches:", err);
    }
  };

  useEffect(() => {
    if (user) {
      fetchSavedSearches();
    }
  }, [user]);

  const openSaveModal = () => {
    if (!user) {
      toast.error("Please log in to save job searches and receive alerts.");
      return;
    }
    setForm({
      name: keyword ? `${keyword} Jobs` : "My Job Alert",
      keyword: keyword || "",
      location: "",
      experience: "",
      salary: "",
      jobType: "",
      frequency: "Daily",
    });
    setSaveModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Please enter a name for this search");
      return;
    }
    setSaving(true);
    try {
      const res = await axios.post(
        API_BASE,
        {
          name: form.name.trim(),
          filters: {
            keyword: form.keyword.trim(),
            location: form.location.trim(),
            experience: form.experience.trim(),
            salary: form.salary.trim(),
            jobType: form.jobType.trim(),
          },
          frequency: form.frequency,
        },
        { withCredentials: true }
      );
      if (res.data?.success) {
        setSavedSearches((prev) => [res.data.savedSearch, ...prev]);
        setSaveModalOpen(false);
        toast.success(`Saved search with ${form.frequency} alerts`);
      } else {
        toast.error(res.data?.message || "Failed to save search");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save search");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (id, patch) => {
    try {
      const res = await axios.put(`${API_BASE}/${id}`, patch, {
        withCredentials: true,
      });
      if (res.data?.success) {
        setSavedSearches((prev) =>
          prev.map((item) => (item._id === id ? res.data.savedSearch : item))
        );
        toast.success("Alert settings updated");
      }
    } catch (err) {
      toast.error("Failed to update saved search");
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await axios.delete(`${API_BASE}/${id}`, {
        withCredentials: true,
      });
      if (res.data?.success) {
        setSavedSearches((prev) => prev.filter((item) => item._id !== id));
        toast.success("Saved search deleted");
      }
    } catch (err) {
      toast.error("Failed to delete saved search");
    }
  };

  const handleCheckMatches = async (search) => {
    setMatchesModal({
      open: true,
      title: search.name,
      loading: true,
      jobs: [],
    });
    try {
      const res = await axios.post(
        `${API_BASE}/${search._id}/check`,
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        setMatchesModal({
          open: true,
          title: search.name,
          loading: false,
          jobs: res.data.jobs || [],
        });
      } else {
        setMatchesModal((prev) => ({ ...prev, loading: false }));
      }
    } catch (err) {
      setMatchesModal((prev) => ({ ...prev, loading: false }));
      toast.error("Failed to check matching jobs");
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
      <button
        type="button"
        onClick={openSaveModal}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition"
      >
        <FiBookmark className="w-3.5 h-3.5" />
        Save Search
      </button>

      {user && (
        <button
          type="button"
          onClick={() => setListModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
        >
          <FiBell className="w-3.5 h-3.5" />
          Saved Searches ({savedSearches.length})
        </button>
      )}

      {/* Save Search Modal */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Save Job Search & Alert
              </h3>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                Alert Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. React Developer in Pune"
                className="w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Role / Keyword
                </label>
                <input
                  type="text"
                  value={form.keyword}
                  onChange={(e) => setForm({ ...form, keyword: e.target.value })}
                  placeholder="React Developer"
                  className="w-full px-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Pune"
                  className="w-full px-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Experience
                </label>
                <input
                  type="text"
                  value={form.experience}
                  onChange={(e) =>
                    setForm({ ...form, experience: e.target.value })
                  }
                  placeholder="0-2 years"
                  className="w-full px-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                  Salary
                </label>
                <input
                  type="text"
                  value={form.salary}
                  onChange={(e) => setForm({ ...form, salary: e.target.value })}
                  placeholder="3-6 LPA"
                  className="w-full px-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                Alert Frequency
              </label>
              <select
                value={form.frequency}
                onChange={(e) =>
                  setForm({ ...form, frequency: e.target.value })
                }
                className="w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              >
                <option value="Instant">Instant (as soon as job is posted)</option>
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="px-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-sm font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Alert"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Saved Searches List Modal */}
      {listModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Your Saved Searches & Job Alerts
              </h3>
              <button
                type="button"
                onClick={() => setListModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {savedSearches.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                No saved searches yet. Click "Save Search" to create your first job alert.
              </p>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {savedSearches.map((s) => (
                  <div
                    key={s._id}
                    className="p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">
                          {s.name}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {[
                            s.filters?.keyword,
                            s.filters?.location,
                            s.filters?.experience,
                            s.filters?.salary,
                          ]
                            .filter(Boolean)
                            .join(" • ") || "All jobs"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(s._id)}
                        className="p-1 text-red-500 hover:text-red-700"
                        title="Delete"
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-200 dark:border-gray-700">
                      <div className="flex items-center gap-2">
                        <select
                          value={s.frequency}
                          onChange={(e) =>
                            handleUpdate(s._id, { frequency: e.target.value })
                          }
                          className="px-2 py-1 text-xs rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200"
                        >
                          <option value="Instant">Instant</option>
                          <option value="Daily">Daily</option>
                          <option value="Weekly">Weekly</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(s._id, { isActive: !s.isActive })
                          }
                          className={`px-2 py-1 text-xs rounded font-medium ${
                            s.isActive
                              ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                              : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                          }`}
                        >
                          {s.isActive ? "Active" : "Paused"}
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {onApplySearch && s.filters?.keyword && (
                          <button
                            type="button"
                            onClick={() => {
                              onApplySearch(s.filters.keyword);
                              setListModalOpen(false);
                            }}
                            className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 hover:underline"
                          >
                            <FiSearch className="w-3.5 h-3.5" />
                            Apply
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCheckMatches(s)}
                          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Check Matches
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Matching Jobs Modal */}
      {matchesModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                Matching Jobs — {matchesModal.title}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setMatchesModal({
                    open: false,
                    title: "",
                    loading: false,
                    jobs: [],
                  })
                }
                className="text-gray-400 hover:text-gray-600"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {matchesModal.loading ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                Checking matching jobs...
              </p>
            ) : matchesModal.jobs.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                No active jobs match these filters right now.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {matchesModal.jobs.map((job) => (
                  <div
                    key={job._id}
                    className="p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800"
                  >
                    <p className="font-medium text-sm text-gray-900 dark:text-gray-100">
                      {job.jobDetails?.title}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {job.jobDetails?.companyName} • {job.jobDetails?.location}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SavedSearchControls;
