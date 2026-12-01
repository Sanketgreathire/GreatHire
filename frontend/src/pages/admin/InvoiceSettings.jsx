
import React, { useEffect, useState } from "react";
import API from "../../utils/api.js";
import { toast } from "react-hot-toast";
import { FiSave, FiFileText } from "react-icons/fi";
import Navbar from "@/components/admin/Navbar";

const initialForm = {
  businessName: "",
  gstin: "",
  registeredAddress: "",
  state: "",
  stateCode: "",
  email: "",
  phone: "",
  invoicePrefix: "GH",
  gstRate: "",
};

const InvoiceSettings = () => {
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [configured, setConfigured] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await API.get(
          "/v1/admin/invoice-settings",
          { withCredentials: true }
        );

        const settings = response.data?.settings;

        if (settings) {
          setConfigured(true);
          setForm({
            businessName: settings.businessName || "",
            gstin: settings.gstin || "",
            registeredAddress: settings.registeredAddress || "",
            state: settings.state || "",
            stateCode: settings.stateCode || "",
            email: settings.email || "",
            phone: settings.phone || "",
            invoicePrefix: settings.invoicePrefix || "GH",
            gstRate: settings.gstRate ?? "",
          });
        }
      } catch (error) {
        toast.error(
          error.response?.data?.message ||
          "Unable to load invoice settings."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !form.businessName.trim() ||
      !form.gstin.trim() ||
      !form.registeredAddress.trim() ||
      !form.state.trim() ||
      !form.stateCode.trim()
    ) {
      toast.error("Please fill all required business details.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...form,
        gstRate:
          form.gstRate === "" ? null : Number(form.gstRate),
      };

      const response = await API.put(
        "/v1/admin/invoice-settings",
        payload,
        { withCredentials: true }
      );

      setConfigured(true);
      toast.success(
        response.data?.message ||
        "Invoice settings saved successfully."
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        "Failed to save invoice settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-3 text-sm text-gray-900 dark:text-white outline-none focus:border-blue-500";

  const labelClass =
    "mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300";

 if (loading) {
  return (
    <>
      <Navbar linkName={"Invoice Settings"} />
      <div className="p-6 text-center text-gray-600 dark:text-gray-300">
        Loading invoice settings...
      </div>
    </>
  );
}

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <Navbar linkName={"Invoice Settings"} />
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-blue-100 p-3 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
          <FiFileText size={25} />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Invoice Settings
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Manage GreatHire business and invoice details.
          </p>
        </div>
      </div>

      {configured && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-400">
          Invoice settings are configured.
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900 md:p-7"
      >
        <section>
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            Registered Business Details
          </h2>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className={labelClass}>
                Registered Legal Business Name *
              </label>
              <input
                name="businessName"
                value={form.businessName}
                onChange={handleChange}
                className={inputClass}
                placeholder="Enter registered legal business name"
                required
              />
            </div>

            <div>
              <label className={labelClass}>GSTIN *</label>
              <input
                name="gstin"
                value={form.gstin}
                onChange={handleChange}
                className={inputClass}
                placeholder="Enter GSTIN"
                maxLength={15}
                required
              />
            </div>

            <div>
              <label className={labelClass}>State *</label>
              <input
                name="state"
                value={form.state}
                onChange={handleChange}
                className={inputClass}
                placeholder="Enter registered state"
                required
              />
            </div>

            <div>
              <label className={labelClass}>State Code *</label>
              <input
                name="stateCode"
                value={form.stateCode}
                onChange={handleChange}
                className={inputClass}
                placeholder="Enter GST state code"
                required
              />
            </div>

            <div>
              <label className={labelClass}>Business Email</label>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                className={inputClass}
                placeholder="Business email"
              />
            </div>

            <div>
              <label className={labelClass}>Business Phone</label>
              <input
                name="phone"
                value={form.phone}
                onChange={handleChange}
                className={inputClass}
                placeholder="Business contact number"
              />
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>
                Registered Business Address *
              </label>
              <textarea
                name="registeredAddress"
                value={form.registeredAddress}
                onChange={handleChange}
                className={inputClass}
                rows={3}
                placeholder="Enter complete registered address"
                required
              />
            </div>
          </div>
        </section>

        <div className="border-t border-gray-200 dark:border-gray-700" />

        <section>
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            Invoice Configuration
          </h2>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Invoice Prefix</label>
              <input
                name="invoicePrefix"
                value={form.invoicePrefix}
                onChange={handleChange}
                className={inputClass}
                placeholder="GH"
                maxLength={10}
              />
              <p className="mt-1 text-xs text-gray-500">
                Example: GH-0001
              </p>
            </div>

            <div>
              <label className={labelClass}>GST Rate (%)</label>
              <input
                type="number"
                name="gstRate"
                value={form.gstRate}
                onChange={handleChange}
                className={inputClass}
                placeholder="Leave blank until confirmed"
                min="0"
                max="100"
                step="0.01"
              />
              <p className="mt-1 text-xs text-gray-500">
                Enter only after confirmation from the company accountant.
              </p>
            </div>
          </div>
        </section>

        <div className="flex justify-end border-t border-gray-200 pt-5 dark:border-gray-700">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <FiSave />
            {saving ? "Saving..." : "Save Invoice Settings"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default InvoiceSettings;
