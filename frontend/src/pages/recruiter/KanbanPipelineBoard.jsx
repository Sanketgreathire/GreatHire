import React, { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { APPLICATION_API_END_POINT } from "@/utils/ApiEndPoint";
import {
  FiSettings,
  FiClock,
  FiEye,
  FiPlus,
  FiTrash2,
  FiArrowUp,
  FiArrowDown,
  FiX,
  FiMail,
  FiPhone,
} from "react-icons/fi";

const LEGACY_STATUS_TO_STAGE = {
  Pending: "Application",
  "Interview Schedule": "Interview",
  Shortlisted: "Shortlisted",
  Rejected: "Rejected",
};

const DEFAULT_STAGES = [
  { key: "Application", label: "Applied", color: "#eab308", order: 0 },
  { key: "Screening", label: "Screening", color: "#3b82f6", order: 1 },
  { key: "Shortlisted", label: "Shortlisted", color: "#10b981", order: 2 },
  { key: "Interview", label: "Interview", color: "#8b5cf6", order: 3 },
  { key: "Selected", label: "Offer", color: "#06b6d4", order: 4 },
  { key: "Joined", label: "Hired", color: "#22c55e", order: 5 },
  { key: "Rejected", label: "Rejected", color: "#ef4444", order: 6 },
];

const getCandidateStage = (app) => {
  if (app.recruitmentStatus) return app.recruitmentStatus;
  return LEGACY_STATUS_TO_STAGE[app.status] || "Application";
};

const KanbanPipelineBoard = ({
  jobId,
  applicants,
  setApplicants,
  onViewApplicant,
}) => {
  const [stages, setStages] = useState(DEFAULT_STAGES);
  const [draggedAppId, setDraggedAppId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);
  const [movingId, setMovingId] = useState(null);

  // Stage config modal
  const [configOpen, setConfigOpen] = useState(false);
  const [draftStages, setDraftStages] = useState([]);
  const [savingConfig, setSavingConfig] = useState(false);

  // History modal
  const [historyModal, setHistoryModal] = useState({
    open: false,
    candidateName: "",
    loading: false,
    items: [],
  });

  useEffect(() => {
    if (!jobId) return;
    const fetchPipeline = async () => {
      try {
        const res = await axios.get(
          `${APPLICATION_API_END_POINT}/job/${jobId}/pipeline`,
          { withCredentials: true }
        );
        if (res.data?.success && Array.isArray(res.data.stages) && res.data.stages.length > 0) {
          setStages(res.data.stages);
        }
      } catch (err) {
        console.error("Failed to fetch job pipeline stages:", err);
      }
    };
    fetchPipeline();
  }, [jobId]);

  const handleDragStart = (e, appId) => {
    setDraggedAppId(appId);
    e.dataTransfer.setData("text/plain", appId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e, stageKey) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stageKey) {
      setDragOverStage(stageKey);
    }
  };

  const handleDrop = async (e, targetStageKey) => {
    e.preventDefault();
    setDragOverStage(null);
    const appId = draggedAppId || e.dataTransfer.getData("text/plain");
    setDraggedAppId(null);

    if (!appId) return;
    const app = applicants.find((a) => a._id === appId);
    if (!app) return;

    const currentStage = getCandidateStage(app);
    if (currentStage === targetStageKey) return;

    // Optimistic update
    const prevApplicants = applicants;
    setApplicants((prev) =>
      prev.map((item) =>
        item._id === appId
          ? { ...item, recruitmentStatus: targetStageKey }
          : item
      )
    );
    setMovingId(appId);

    try {
      const res = await axios.post(
        `${APPLICATION_API_END_POINT}/${appId}/stage`,
        { stage: targetStageKey },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.application) {
        setApplicants((prev) =>
          prev.map((item) =>
            item._id === appId
              ? {
                  ...item,
                  recruitmentStatus: res.data.application.recruitmentStatus,
                  status: res.data.application.status,
                }
              : item
          )
        );
        const targetLabel =
          stages.find((s) => s.key === targetStageKey)?.label || targetStageKey;
        toast.success(`Moved candidate to ${targetLabel}`);
      } else {
        setApplicants(prevApplicants);
        toast.error(res.data?.message || "Failed to move candidate");
      }
    } catch (err) {
      setApplicants(prevApplicants);
      toast.error(err?.response?.data?.message || "Failed to move candidate");
    } finally {
      setMovingId(null);
    }
  };

  const openHistoryModal = async (app) => {
    const name = app?.applicant?.fullname || app?.applicantName || "Candidate";
    setHistoryModal({ open: true, candidateName: name, loading: true, items: [] });
    try {
      const res = await axios.get(
        `${APPLICATION_API_END_POINT}/${app._id}/history`,
        { withCredentials: true }
      );
      if (res.data?.success) {
        setHistoryModal({
          open: true,
          candidateName: name,
          loading: false,
          items: res.data.history || [],
        });
      } else {
        setHistoryModal((prev) => ({ ...prev, loading: false }));
        toast.error("Failed to load stage history");
      }
    } catch (err) {
      setHistoryModal((prev) => ({ ...prev, loading: false }));
      toast.error("Failed to load stage history");
    }
  };

  const openConfigModal = () => {
    setDraftStages(stages.map((s) => ({ ...s })));
    setConfigOpen(true);
  };

  const handleAddStage = () => {
    const idx = draftStages.length + 1;
    setDraftStages((prev) => [
      ...prev,
      {
        key: `CustomStage_${Date.now()}`,
        label: `New Stage ${idx}`,
        color: "#6366f1",
        order: prev.length,
      },
    ]);
  };

  const handleMoveStageOrder = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= draftStages.length) return;
    const copy = [...draftStages];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setDraftStages(copy);
  };

  const handleRemoveStage = (index) => {
    if (draftStages.length <= 1) {
      toast.error("At least one stage is required");
      return;
    }
    setDraftStages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveConfig = async () => {
    const valid = draftStages.filter((s) => s.label && s.label.trim());
    if (valid.length === 0) {
      toast.error("Please provide at least one valid stage name");
      return;
    }
    setSavingConfig(true);
    try {
      const res = await axios.put(
        `${APPLICATION_API_END_POINT}/job/${jobId}/pipeline`,
        { stages: valid },
        { withCredentials: true }
      );
      if (res.data?.success && Array.isArray(res.data.stages)) {
        setStages(res.data.stages);
        setConfigOpen(false);
        toast.success("Pipeline stages updated");
      } else {
        toast.error(res.data?.message || "Failed to save pipeline stages");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save pipeline stages");
    } finally {
      setSavingConfig(false);
    }
  };

  const stageKeys = new Set(stages.map((s) => s.key));

  return (
    <div className="space-y-4">
      {/* Board Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Drag and drop candidates between stages to update their status automatically.
        </p>
        <button
          type="button"
          onClick={openConfigModal}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
        >
          <FiSettings className="w-4 h-4" />
          Configure Stages
        </button>
      </div>

      {/* Kanban Columns */}
      <div className="flex gap-4 overflow-x-auto pb-4">
        {stages.map((stage) => {
          const columnApps = applicants.filter((app) => {
            const st = getCandidateStage(app);
            if (st === stage.key) return true;
            // If candidate's stage isn't in configured stages, show in first column
            if (stage === stages[0] && !stageKeys.has(st)) return true;
            return false;
          });

          const isOver = dragOverStage === stage.key;

          return (
            <div
              key={stage.key}
              onDragOver={(e) => handleDragOver(e, stage.key)}
              onDragLeave={() => setDragOverStage(null)}
              onDrop={(e) => handleDrop(e, stage.key)}
              className={`flex-shrink-0 w-72 rounded-xl border p-3 transition-colors ${
                isOver
                  ? "border-blue-500 bg-blue-50/60 dark:bg-blue-950/30"
                  : "border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60"
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-200 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: stage.color || "#6366f1" }}
                  />
                  <h3 className="font-semibold text-sm text-gray-800 dark:text-gray-100">
                    {stage.label}
                  </h3>
                </div>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                  {columnApps.length}
                </span>
              </div>

              {/* Cards */}
              <div className="space-y-2.5 min-h-[120px]">
                {columnApps.length === 0 ? (
                  <div className="text-xs text-center text-gray-400 dark:text-gray-500 py-8 border border-dashed border-gray-300 dark:border-gray-700 rounded-lg">
                    Drop candidates here
                  </div>
                ) : (
                  columnApps.map((app) => {
                    const name =
                      app?.applicant?.fullname || app?.applicantName || "N/A";
                    const email =
                      app?.applicant?.emailId?.email || app?.applicantEmail || "";
                    const phone =
                      app?.applicant?.phoneNumber?.number ||
                      app?.applicantPhone ||
                      "";

                    return (
                      <div
                        key={app._id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, app._id)}
                        className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-3 shadow-sm cursor-grab active:cursor-grabbing hover:border-blue-400 transition ${
                          movingId === app._id ? "opacity-60" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-sm text-gray-900 dark:text-gray-100 truncate">
                            {name}
                          </p>
                          {typeof app.matchScore === "number" && app.matchScore > 0 && (
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                              {app.matchScore}%
                            </span>
                          )}
                        </div>

                        {email && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-1 truncate">
                            <FiMail className="w-3 h-3 flex-shrink-0" />
                            <span className="truncate">{email}</span>
                          </p>
                        )}
                        {phone && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-0.5">
                            <FiPhone className="w-3 h-3 flex-shrink-0" />
                            <span>{phone}</span>
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-gray-100 dark:border-gray-800">
                          <button
                            type="button"
                            onClick={() => openHistoryModal(app)}
                            className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            <FiClock className="w-3.5 h-3.5" />
                            History
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewApplicant(app)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            <FiEye className="w-3.5 h-3.5" />
                            Details
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Configure Stages Modal */}
      {configOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Configure Pipeline Stages
              </h3>
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {draftStages.map((st, idx) => (
                <div
                  key={st.key + idx}
                  className="flex items-center gap-2 p-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800"
                >
                  <input
                    type="color"
                    value={st.color || "#6366f1"}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftStages((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, color: val } : item
                        )
                      );
                    }}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <input
                    type="text"
                    value={st.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftStages((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: val } : item
                        )
                      );
                    }}
                    className="flex-1 px-2.5 py-1 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                    placeholder="Stage name"
                  />
                  <button
                    type="button"
                    onClick={() => handleMoveStageOrder(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 text-gray-500 hover:text-gray-800 disabled:opacity-30"
                    title="Move up"
                  >
                    <FiArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveStageOrder(idx, 1)}
                    disabled={idx === draftStages.length - 1}
                    className="p-1 text-gray-500 hover:text-gray-800 disabled:opacity-30"
                    title="Move down"
                  >
                    <FiArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveStage(idx)}
                    className="p-1 text-red-500 hover:text-red-700"
                    title="Remove stage"
                  >
                    <FiTrash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={handleAddStage}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <FiPlus className="w-4 h-4" />
                Add Stage
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  className="px-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveConfig}
                  disabled={savingConfig}
                  className="px-4 py-1.5 text-sm font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
                >
                  {savingConfig ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stage History Modal */}
      {historyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Stage History — {historyModal.candidateName}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setHistoryModal({ open: false, candidateName: "", loading: false, items: [] })
                }
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {historyModal.loading ? (
              <p className="text-sm text-gray-500 py-6 text-center">Loading history...</p>
            ) : historyModal.items.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                No stage transitions recorded yet.
              </p>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {historyModal.items.map((entry) => {
                  const fromLabel =
                    stages.find((s) => s.key === entry.fromStage)?.label ||
                    entry.fromStage ||
                    "Initial";
                  const toLabel =
                    stages.find((s) => s.key === entry.toStage)?.label ||
                    entry.toStage;
                  return (
                    <div
                      key={entry._id}
                      className="p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm"
                    >
                      <div className="font-medium text-gray-900 dark:text-gray-100">
                        {fromLabel} → {toLabel}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex justify-between">
                        <span>
                          By: {entry.changedBy?.fullname || "Recruiter"}
                        </span>
                        <span>
                          {new Date(entry.changedAt || entry.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default KanbanPipelineBoard;
