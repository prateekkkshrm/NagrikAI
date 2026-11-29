import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  ChevronDown,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./supabaseClient";

const CATEGORY_LABELS = {
  representative: "Representatives",
  authority: "Local authorities",
  emergency: "Emergency",
  helpline: "Helplines",
};

const CATEGORY_FILTERS = [
  { id: "all", label: "All" },
  { id: "representative", label: "Representatives" },
  { id: "authority", label: "Authorities" },
  { id: "emergency", label: "Emergency" },
  { id: "helpline", label: "Helplines" },
];

function normalizePlace(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

function getDetectedLocation(contacts, locationDetails) {
  const hints = [locationDetails?.locality, locationDetails?.city]
    .map(normalizePlace)
    .filter(Boolean);

  if (hints.length === 0) return "";

  const matches = contacts
    .filter((contact) => contact.location_name !== "India")
    .filter((contact) => {
      const placeNames = [
        contact.location_name,
        ...(Array.isArray(contact.location_aliases) ? contact.location_aliases : []),
      ].map(normalizePlace).filter(Boolean);
      return hints.some((hint) =>
        placeNames.some((place) => hint === place || hint.includes(place))
      );
    });

  return matches[0]?.location_name || "";
}

function contactPhoneHref(phone) {
  const normalized = String(phone || "").replace(/[^\d+]/g, "");
  return normalized ? `tel:${normalized}` : undefined;
}

async function fetchDirectoryContacts() {
  const { data, error } = await supabase
    .from("help_directory_contacts")
    .select(
      "id, display_name, organization, role, category, location_name, location_aliases, scope_label, phone, email, website_url, source_url, description, verified_at"
    )
    .eq("is_active", true)
    .order("location_name")
    .order("sort_order")
    .order("display_name");

  if (error) throw error;
  if (!Array.isArray(data)) {
    throw new Error("The directory returned an unexpected response.");
  }
  return data;
}

export default function PublicHelpDirectory({ locationDetails }) {
  const [contacts, setContacts] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [category, setCategory] = useState("all");
  const mounted = useRef(false);

  const loadContacts = useCallback(async () => {
    if (!isSupabaseConfigured) {
      if (mounted.current) {
        setError("The directory is unavailable because Supabase is not configured.");
        setStatus("error");
      }
      return;
    }

    if (mounted.current) {
      setStatus("loading");
      setError("");
    }
    try {
      const result = await fetchDirectoryContacts();
      if (mounted.current) {
        setContacts(result);
        setStatus("success");
      }
    } catch (loadError) {
      console.error("Public help directory loading failed:", loadError);
      if (mounted.current) {
        setError(loadError.message || "Could not load public contacts.");
        setStatus("error");
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    loadContacts();
    return () => {
      mounted.current = false;
    };
  }, [loadContacts]);

  const locations = useMemo(
    () =>
      [...new Set(
        contacts
          .map((contact) => contact.location_name)
          .filter((location) => location && location !== "India")
      )].sort((a, b) => a.localeCompare(b)),
    [contacts]
  );

  useEffect(() => {
    if (!selectedLocation) {
      setSelectedLocation(getDetectedLocation(contacts, locationDetails));
    }
  }, [contacts, locationDetails, selectedLocation]);

  const visibleContacts = useMemo(
    () =>
      contacts.filter((contact) => {
        const isNational = contact.location_name === "India";
        const isSelectedLocation =
          selectedLocation && contact.location_name === selectedLocation;
        const matchesCategory = category === "all" || contact.category === category;
        return (isNational || !selectedLocation || isSelectedLocation) && matchesCategory;
      }),
    [category, contacts, selectedLocation]
  );

  return (
    <div className="page public-help-directory">
      <div className="topbar">
        <b>Public help directory</b>
        <Building2 size={19} className="help-directory-heading-icon" />
      </div>

      <p className="help-directory-intro">
        Official public contacts and support numbers for your area.
      </p>

      <label className="help-directory-location-label" htmlFor="help-directory-location">
        <MapPin size={14} />
        Area
      </label>
      <div className="help-directory-select-wrap">
        <select
          id="help-directory-location"
          value={selectedLocation}
          onChange={(event) => setSelectedLocation(event.target.value)}
          disabled={status !== "success" || locations.length === 0}
        >
          <option value="">Choose your area</option>
          {locations.map((location) => (
            <option key={location} value={location}>{location}</option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>

      {status === "loading" && (
        <div className="help-directory-message">Loading public contacts...</div>
      )}
      {status === "error" && (
        <div className="help-directory-error" role="alert">
          <p>{error}</p>
          <button type="button" className="help-directory-retry" onClick={loadContacts}>
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      )}

      {status === "success" && (
        <>
          <div className="help-directory-filters" aria-label="Filter contacts by type">
            {CATEGORY_FILTERS.map((filter) => (
              <button
                type="button"
                key={filter.id}
                className={category === filter.id ? "active" : ""}
                onClick={() => setCategory(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>

          {!selectedLocation && locations.length > 0 && (
            <p className="help-directory-hint">
              Choose your area to narrow the list. For now, contacts from all listed areas are shown.
            </p>
          )}

          {visibleContacts.length === 0 ? (
            <div className="help-directory-message">
              No public contacts match this area and category yet. Try All to view national helplines.
            </div>
          ) : (
            <div className="help-directory-list">
              {visibleContacts.map((contact) => (
                <article className="help-directory-card" key={contact.id}>
                  <div className="help-directory-card-top">
                    <span className={`help-directory-category ${contact.category}`}>
                      {CATEGORY_LABELS[contact.category] || "Public contact"}
                    </span>
                    {contact.verified_at && (
                      <span className="help-directory-verified">
                        <ShieldCheck size={12} />
                        Checked {new Date(`${contact.verified_at}T00:00:00`).toLocaleDateString("en-IN")}
                      </span>
                    )}
                  </div>

                  <h2>{contact.display_name}</h2>
                  {contact.organization && <p className="help-directory-org">{contact.organization}</p>}
                  {contact.role && <p className="help-directory-role">{contact.role}</p>}
                  <p className="help-directory-scope">
                    <MapPin size={13} />
                    {contact.scope_label}
                  </p>
                  {contact.description && <p className="help-directory-description">{contact.description}</p>}

                  <div className="help-directory-actions">
                    {contact.phone && (
                      <a className="help-directory-action call" href={contactPhoneHref(contact.phone)}>
                        <Phone size={14} /> {contact.phone}
                      </a>
                    )}
                    {contact.email && (
                      <a className="help-directory-action" href={`mailto:${contact.email}`}>
                        <Mail size={14} /> {contact.email}
                      </a>
                    )}
                    {(contact.website_url || contact.source_url) && (
                      <a
                        className="help-directory-action source"
                        href={contact.website_url || contact.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink size={14} /> Contact source
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="help-directory-disclaimer">
            Representative coverage depends on your exact constituency. Check the linked source for current details. For immediate emergencies, call 112.
          </p>
        </>
      )}
    </div>
  );
}
