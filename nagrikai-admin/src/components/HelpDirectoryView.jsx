import { useCallback, useEffect, useState } from "react";
import {
  ExternalLink,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  X,
} from "lucide-react";
import {
  fetchHelpDirectoryContacts,
  saveHelpDirectoryContact,
} from "../adminService";

const EMPTY_CONTACT = {
  id: "",
  display_name: "",
  organization: "",
  role: "",
  category: "authority",
  location_name: "",
  location_aliases: "",
  scope_label: "",
  phone: "",
  email: "",
  website_url: "",
  source_url: "",
  description: "",
  sort_order: 100,
  is_active: true,
  verified_at: "",
};

const CATEGORIES = [
  ["representative", "Representative"],
  ["authority", "Local authority"],
  ["emergency", "Emergency"],
  ["helpline", "Helpline"],
];

function contactToForm(contact) {
  return {
    ...EMPTY_CONTACT,
    ...contact,
    location_aliases: Array.isArray(contact.location_aliases)
      ? contact.location_aliases.join(", ")
      : "",
    verified_at: contact.verified_at || "",
  };
}

function formToContact(form) {
  return {
    ...form,
    location_aliases: form.location_aliases
      .split(",")
      .map((alias) => alias.trim())
      .filter(Boolean),
    sort_order: Number(form.sort_order) || 100,
    verified_at: form.verified_at || null,
  };
}

export default function HelpDirectoryView({ session, onNotify }) {
  const [contacts, setContacts] = useState([]);
  const [form, setForm] = useState(EMPTY_CONTACT);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadContacts = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const rows = await fetchHelpDirectoryContacts(session);
      setContacts(rows);
      setStatus("success");
    } catch (loadError) {
      setError(loadError.message || "Could not load directory contacts.");
      setStatus("error");
    }
  }, [session]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await saveHelpDirectoryContact(session, formToContact(form));
      await loadContacts();
      setForm(EMPTY_CONTACT);
      onNotify(form.id ? "Directory contact updated." : "Directory contact added.");
    } catch (saveError) {
      setError(saveError.message || "Could not save this directory contact.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (contact) => {
    setError("");
    setForm(contactToForm(contact));
  };

  const handleToggleActive = async (contact) => {
    setError("");
    setSaving(true);
    try {
      await saveHelpDirectoryContact(
        session,
        formToContact({ ...contactToForm(contact), is_active: !contact.is_active })
      );
      await loadContacts();
      onNotify(contact.is_active ? "Contact hidden from the public directory." : "Contact made public.");
    } catch (saveError) {
      setError(saveError.message || "Could not update contact visibility.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="help-directory-admin">
      <section className="sq-card">
        <div className="sq-card-head">
          <div>
            <h3>{form.id ? "Edit directory contact" : "Add directory contact"}</h3>
            <p className="sq-sub">Only active contacts are visible in the citizen app.</p>
          </div>
          {form.id && (
            <button
              type="button"
              className="sq-btn ghost sm"
              onClick={() => {
                setForm(EMPTY_CONTACT);
                setError("");
              }}
            >
              <X size={14} /> Cancel edit
            </button>
          )}
        </div>

        {error && <div className="sq-alert danger" role="alert">{error}</div>}

        <form className="help-directory-form" onSubmit={handleSubmit}>
          <label>
            <span className="field-label">CONTACT NAME *</span>
            <input
              className="sq-input"
              value={form.display_name}
              onChange={(event) => updateField("display_name", event.target.value)}
              maxLength={140}
              required
            />
          </label>
          <label>
            <span className="field-label">CATEGORY *</span>
            <select
              className="sq-input"
              value={form.category}
              onChange={(event) => updateField("category", event.target.value)}
              required
            >
              {CATEGORIES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label">ORGANIZATION</span>
            <input
              className="sq-input"
              value={form.organization}
              onChange={(event) => updateField("organization", event.target.value)}
              maxLength={140}
            />
          </label>
          <label>
            <span className="field-label">ROLE</span>
            <input
              className="sq-input"
              value={form.role}
              onChange={(event) => updateField("role", event.target.value)}
              maxLength={140}
            />
          </label>
          <label>
            <span className="field-label">LOCATION *</span>
            <input
              className="sq-input"
              value={form.location_name}
              onChange={(event) => updateField("location_name", event.target.value)}
              placeholder="Greater Noida or India"
              maxLength={120}
              required
            />
          </label>
          <label>
            <span className="field-label">LOCATION ALIASES</span>
            <input
              className="sq-input"
              value={form.location_aliases}
              onChange={(event) => updateField("location_aliases", event.target.value)}
              placeholder="Comma-separated area names"
              maxLength={500}
            />
          </label>
          <label className="wide">
            <span className="field-label">COVERAGE / CONSTITUENCY *</span>
            <input
              className="sq-input"
              value={form.scope_label}
              onChange={(event) => updateField("scope_label", event.target.value)}
              maxLength={180}
              required
            />
          </label>
          <label>
            <span className="field-label">PUBLIC PHONE</span>
            <input
              className="sq-input"
              type="tel"
              value={form.phone || ""}
              onChange={(event) => updateField("phone", event.target.value)}
              maxLength={60}
            />
          </label>
          <label>
            <span className="field-label">PUBLIC EMAIL</span>
            <input
              className="sq-input"
              type="email"
              value={form.email || ""}
              onChange={(event) => updateField("email", event.target.value)}
              maxLength={254}
            />
          </label>
          <label className="wide">
            <span className="field-label">WEBSITE / CONTACT PAGE</span>
            <input
              className="sq-input"
              type="url"
              value={form.website_url || ""}
              onChange={(event) => updateField("website_url", event.target.value)}
              placeholder="https://"
              maxLength={2048}
            />
          </label>
          <label className="wide">
            <span className="field-label">OFFICIAL SOURCE URL *</span>
            <input
              className="sq-input"
              type="url"
              value={form.source_url}
              onChange={(event) => updateField("source_url", event.target.value)}
              placeholder="https://"
              maxLength={2048}
              required
            />
          </label>
          <label className="wide">
            <span className="field-label">SHORT DESCRIPTION</span>
            <textarea
              className="sq-textarea"
              value={form.description || ""}
              onChange={(event) => updateField("description", event.target.value)}
              maxLength={500}
              rows={3}
            />
          </label>
          <label>
            <span className="field-label">DISPLAY ORDER</span>
            <input
              className="sq-input"
              type="number"
              value={form.sort_order}
              onChange={(event) => updateField("sort_order", event.target.value)}
              min={-999}
              max={9999}
            />
          </label>
          <label>
            <span className="field-label">DETAILS CHECKED ON</span>
            <input
              className="sq-input"
              type="date"
              value={form.verified_at || ""}
              onChange={(event) => updateField("verified_at", event.target.value)}
            />
          </label>
          <label className="help-directory-active">
            <input
              type="checkbox"
              checked={Boolean(form.is_active)}
              onChange={(event) => updateField("is_active", event.target.checked)}
            />
            Show this contact in the public directory
          </label>
          <div className="wide">
            <button type="submit" className="sq-btn primary" disabled={saving}>
              <Save size={15} /> {saving ? "Saving..." : form.id ? "Save changes" : "Add contact"}
            </button>
          </div>
        </form>
      </section>

      <section className="sq-card">
        <div className="sq-card-head">
          <div>
            <h3>Public directory contacts</h3>
            <p className="sq-sub">{contacts.length} entries, including hidden contacts</p>
          </div>
          <button
            type="button"
            className="sq-btn ghost sm"
            onClick={loadContacts}
            disabled={status === "loading"}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {status === "loading" && <p className="sq-sub">Loading contacts...</p>}
        {status === "error" && (
          <div className="sq-alert danger" role="alert">
            {error}
          </div>
        )}
        {status === "success" && contacts.length === 0 && (
          <div className="sq-empty">
            <strong>No directory contacts yet</strong>
            <p>Add a contact using the form above.</p>
          </div>
        )}
        {contacts.length > 0 && (
          <div className="help-directory-contact-list">
            {contacts.map((contact) => (
              <article className={`help-directory-admin-row ${contact.is_active ? "" : "inactive"}`} key={contact.id}>
                <div className="help-directory-admin-row-main">
                  <div className="help-directory-admin-row-title">
                    <strong>{contact.display_name}</strong>
                    <span className="sq-pill">{contact.category}</span>
                    <span className={`sq-pill ${contact.is_active ? "teal" : ""}`}>
                      {contact.is_active ? "Public" : "Hidden"}
                    </span>
                  </div>
                  <p className="sq-sub">
                    <MapPin size={13} /> {contact.location_name} · {contact.scope_label}
                  </p>
                  <div className="help-directory-admin-row-details">
                    {contact.phone && <span><Phone size={13} /> {contact.phone}</span>}
                    {contact.email && <span><Mail size={13} /> {contact.email}</span>}
                    <a href={contact.source_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={13} /> Source
                    </a>
                  </div>
                </div>
                <div className="help-directory-admin-row-actions">
                  <button
                    type="button"
                    className="sq-btn ghost sm"
                    onClick={() => handleEdit(contact)}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    className={`sq-btn sm ${contact.is_active ? "danger" : "success"}`}
                    onClick={() => handleToggleActive(contact)}
                    disabled={saving}
                  >
                    {contact.is_active ? "Hide" : "Publish"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
