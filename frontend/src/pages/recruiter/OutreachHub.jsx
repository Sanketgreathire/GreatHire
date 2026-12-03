import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import Navbar from "@/components/shared/Navbar";
import Footer from "@/components/shared/Footer";
import { BACKEND_URL } from "@/utils/ApiEndPoint";
import {
  FiMail,
  FiMessageSquare,
  FiBell,
  FiSend,
  FiSearch,
  FiRefreshCw,
  FiClock,
  FiPlus,
  FiUser,
  FiPhone,
  FiCheckCircle,
  FiAlertCircle,
  FiMapPin,
} from "react-icons/fi";

const OUTREACH_HUB_API = `${BACKEND_URL}/api/v1/outreach-hub`;

const OutreachHub = () => {
  const { user } = useSelector((state) => state.auth);
  const { company } = useSelector((state) => state.company);

  // Synced candidates (unique jobseekers)
  const [candidates, setCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedCandidate, setSelectedCandidate] = useState(null);

  // Templates & composer
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [channels, setChannels] = useState({
    in_app: true,
    email: true,
    whatsapp: false,
  });
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [sending, setSending] = useState(false);

  // Save custom template modal
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [newTplName, setNewTplName] = useState("");

  // History
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const companyId = company?._id || user?.companyId || user?.company?._id;

  const syncCandidates = async () => {
    setLoadingCandidates(true);
    try {
      const res = await axios.get(`${OUTREACH_HUB_API}/candidates`, {
        withCredentials: true,
      });
      if (res.data?.success) {
        const list = res.data.candidates || [];
        setCandidates(list);
        if (!selectedCandidate && list.length > 0) {
          setSelectedCandidate(list[0]);
        }
      }
    } catch (err) {
      console.error("Failed to sync candidates:", err);
      toast.error("Failed to sync candidates");
    } finally {
      setLoadingCandidates(false);
    }
  };

  const fetchTemplates = async () => {
    try {
      const res = await axios.get(`${OUTREACH_HUB_API}/templates`, {
        withCredentials: true,
      });
      if (res.data?.success) {
        setTemplates(res.data.templates || []);
      }
    } catch (err) {
      console.error("Failed to fetch templates:", err);
    }
  };

  const fetchHistory = async (candidateId) => {
    if (!candidateId) {
      setHistory([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const res = await axios.get(`${OUTREACH_HUB_API}/history/${candidateId}`, {
        withCredentials: true,
      });
      if (res.data?.success) {
        setHistory(res.data.logs || []);
      }
    } catch (err) {
      console.error("Failed to fetch communication history:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    syncCandidates();
    fetchTemplates();
  }, []);

  useEffect(() => {
    fetchHistory(selectedCandidate?._id);
  }, [selectedCandidate]);

  const getCandidateName = (c) => c?.fullname || "Candidate";
  const getCandidateEmail = (c) => c?.emailId?.email || "";
  const getCandidatePhone = (c) => c?.phoneNumber?.number || "";
  const getCandidateLocation = (c) =>
    [c?.address?.city, c?.address?.state].filter(Boolean).join(", ");
  const getCandidateSkills = (c) =>
    Array.isArray(c?.profile?.skills) ? c.profile.skills : [];

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) => {
      const name = getCandidateName(c).toLowerCase();
      const email = getCandidateEmail(c).toLowerCase();
      const city = getCandidateLocation(c).toLowerCase();
      const skills = getCandidateSkills(c).join(" ").toLowerCase();
      return (
        name.includes(q) ||
        email.includes(q) ||
        city.includes(q) ||
        skills.includes(q)
      );
    });
  }, [candidates, search]);

  const fillPlaceholders = (text, c) => {
    if (!text) return "";
    return text
      .replace(/\{\{candidateName\}\}/g, getCandidateName(c))
      .replace(/\{\{jobTitle\}\}/g, "Open Role")
      .replace(/\{\{companyName\}\}/g, company?.companyName || "our company");
  };

  const handleTemplateSelect = (tplId) => {
    setSelectedTemplateId(tplId);
    const tpl = templates.find((t) => t._id === tplId);
    if (!tpl || !selectedCandidate) return;
    setSubject(fillPlaceholders(tpl.subject || "", selectedCandidate));
    setMessage(fillPlaceholders(tpl.body || "", selectedCandidate));
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!selectedCandidate) {
      toast.error("Please select a candidate first");
      return;
    }
    const activeChannels = Object.entries(channels)
      .filter(([, enabled]) => enabled)
      .map(([key]) => key);

    if (activeChannels.length === 0) {
      toast.error("Select at least one channel (In-App, Email, or WhatsApp)");
      return;
    }
    if (!message.trim()) {
      toast.error("Please enter a message");
      return;
    }

    setSending(true);
    try {
      const tpl = templates.find((t) => t._id === selectedTemplateId);
      const res = await axios.post(
        `${OUTREACH_HUB_API}/send`,
        {
          candidateId: selectedCandidate._id,
          companyId,
          candidateName: getCandidateName(selectedCandidate),
          candidateEmail: getCandidateEmail(selectedCandidate),
          candidatePhone: getCandidatePhone(selectedCandidate),
          channels: activeChannels,
          subject: subject.trim(),
          message: message.trim(),
          templateName: tpl?.name || "Custom",
          followUpDate: followUpDate || null,
        },
        { withCredentials: true }
      );

      if (res.data?.success) {
        toast.success("Message sent to candidate!");
        setMessage("");
        setSubject("");
        setFollowUpDate("");
        setSelectedTemplateId("");
        fetchHistory(selectedCandidate._id);
      } else {
        toast.error(res.data?.message || "Failed to send message");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!newTplName.trim() || !message.trim()) {
      toast.error("Template name and message body are required");
      return;
    }
    try {
      const res = await axios.post(
        `${OUTREACH_HUB_API}/templates`,
        {
          name: newTplName.trim(),
          subject: subject.trim(),
          body: message.trim(),
          category: "General",
        },
        { withCredentials: true }
      );
      if (res.data?.success) {
        setTemplates((prev) => [...prev, res.data.template]);
        setSaveTplOpen(false);
        setNewTplName("");
        toast.success("Template saved");
      }
    } catch (err) {
      toast.error("Failed to save template");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-900 pt-16 md:pt-0 lg:pt-4">
      <Navbar />

      <div className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Unified Outreach & Communication Hub
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Select any candidate to send direct messages via In-App (Notifications & Messages), Email, or WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={syncCandidates}
            disabled={loadingCandidates}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition"
          >
            <FiRefreshCw className={`w-4 h-4 ${loadingCandidates ? "animate-spin" : ""}`} />
            {loadingCandidates ? "Syncing..." : `Sync Candidates (${candidates.length})`}
          </button>
        </div>

        {/* Main Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Panel: Candidates List */}
          <div className="lg:col-span-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex flex-col max-h-[760px]">
            <div className="p-4 border-b border-gray-200 dark:border-gray-700">
              <div className="relative">
                <FiSearch className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search candidate, email, skill, city..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700">
              {loadingCandidates ? (
                <p className="text-sm text-gray-500 text-center py-10">
                  Syncing candidates...
                </p>
              ) : filteredCandidates.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-10">
                  No matching candidates found.
                </p>
              ) : (
                filteredCandidates.map((c) => {
                  const isSelected = selectedCandidate?._id === c._id;
                  const skills = getCandidateSkills(c);
                  const loc = getCandidateLocation(c);
                  return (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => setSelectedCandidate(c)}
                      className={`w-full text-left p-4 transition hover:bg-blue-50/50 dark:hover:bg-gray-700/50 ${
                        isSelected
                          ? "bg-blue-50 dark:bg-blue-950/40 border-l-4 border-blue-600"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-gray-900 dark:text-gray-100 truncate">
                          {getCandidateName(c)}
                        </p>
                        {loc && (
                          <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                            {loc}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                        {getCandidateEmail(c) || "No email"}
                      </p>
                      {skills.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {skills.slice(0, 3).map((sk, idx) => (
                            <span
                              key={idx}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                            >
                              {sk}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: Composer & History */}
          <div className="lg:col-span-8 space-y-6">
            {!selectedCandidate ? (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-12 text-center text-gray-500 dark:text-gray-400">
                Select a candidate from the left panel to send a message and view communication history.
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleSend}
                  className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-200 dark:border-gray-700">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                        <FiUser className="w-4 h-4 text-blue-600" />
                        {getCandidateName(selectedCandidate)}
                      </h2>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {getCandidateEmail(selectedCandidate) && (
                          <span className="inline-flex items-center gap-1">
                            <FiMail className="w-3.5 h-3.5" />
                            {getCandidateEmail(selectedCandidate)}
                          </span>
                        )}
                        {getCandidatePhone(selectedCandidate) && (
                          <span className="inline-flex items-center gap-1">
                            <FiPhone className="w-3.5 h-3.5" />
                            {getCandidatePhone(selectedCandidate)}
                          </span>
                        )}
                        {getCandidateLocation(selectedCandidate) && (
                          <span className="inline-flex items-center gap-1">
                            <FiMapPin className="w-3.5 h-3.5" />
                            {getCandidateLocation(selectedCandidate)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Channels */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                      Delivery Channels
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={channels.in_app}
                          onChange={(e) =>
                            setChannels({ ...channels, in_app: e.target.checked })
                          }
                        />
                        <FiBell className="w-4 h-4 text-indigo-500" />
                        <span>In-App (Notifications & Messages)</span>
                      </label>
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={channels.email}
                          onChange={(e) =>
                            setChannels({ ...channels, email: e.target.checked })
                          }
                        />
                        <FiMail className="w-4 h-4 text-blue-500" />
                        <span>Email</span>
                      </label>
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={channels.whatsapp}
                          onChange={(e) =>
                            setChannels({ ...channels, whatsapp: e.target.checked })
                          }
                        />
                        <FiMessageSquare className="w-4 h-4 text-green-500" />
                        <span>WhatsApp</span>
                      </label>
                    </div>
                  </div>

                  {/* Template Selector */}
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex-1 min-w-[220px]">
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                        Use Message Template
                      </label>
                      <select
                        value={selectedTemplateId}
                        onChange={(e) => handleTemplateSelect(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                      >
                        <option value="">-- Choose a predefined or saved template --</option>
                        {templates.map((t) => (
                          <option key={t._id} value={t._id}>
                            [{t.category}] {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSaveTplOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                    >
                      <FiPlus className="w-4 h-4" />
                      Save as Template
                    </button>
                  </div>

                  {/* Subject */}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                      Subject / Notification Title
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. Exciting opportunity for React Developer"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                    />
                  </div>

                  {/* Message */}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                      Message
                    </label>
                    <textarea
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Write your message to the candidate..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                      required
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-gray-600 dark:text-gray-300">
                        Optional Follow-up Date:
                      </label>
                      <input
                        type="date"
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition"
                    >
                      <FiSend className="w-4 h-4" />
                      {sending ? "Sending..." : "Send Message"}
                    </button>
                  </div>
                </form>

                {/* Communication History */}
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                      <FiClock className="w-4 h-4 text-blue-600" />
                      Communication & Delivery History
                    </h3>
                    <span className="text-xs text-gray-500">
                      {history.length} message{history.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {loadingHistory ? (
                    <p className="text-sm text-gray-500 py-4 text-center">
                      Loading history...
                    </p>
                  ) : history.length === 0 ? (
                    <p className="text-sm text-gray-500 py-4 text-center">
                      No messages sent to this candidate yet.
                    </p>
                  ) : (
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {history.map((item) => (
                        <div
                          key={item._id}
                          className="p-3.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/60 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-medium text-sm text-gray-900 dark:text-gray-100">
                              {item.subject || "Message"}
                            </p>
                            <span className="text-xs text-gray-500">
                              {new Date(item.createdAt).toLocaleString()}
                            </span>
                          </div>

                          <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">
                            {item.message}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {(item.channels || []).map((ch, idx) => (
                              <span
                                key={idx}
                                title={ch.detail}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full ${
                                  ch.status === "sent"
                                    ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                                    : ch.status === "skipped"
                                    ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300"
                                    : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                                }`}
                              >
                                {ch.status === "sent" ? (
                                  <FiCheckCircle className="w-3 h-3" />
                                ) : (
                                  <FiAlertCircle className="w-3 h-3" />
                                )}
                                {ch.channel}: {ch.status}
                              </span>
                            ))}
                            {item.followUpDate && (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                                Follow-up: {new Date(item.followUpDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Save Template Modal */}
      {saveTplOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">
              Save Message as Template
            </h3>
            <input
              type="text"
              value={newTplName}
              onChange={(e) => setNewTplName(e.target.value)}
              placeholder="Template name (e.g. Technical Round Invite)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveTplOpen(false)}
                className="px-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveTemplate}
                className="px-4 py-1.5 text-sm font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};

export default OutreachHub;
