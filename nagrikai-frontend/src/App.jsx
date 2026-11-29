import { AskAI, Voice } from "./AskAIScreen";
import { AskAIConversations } from "./AskAIConversations";
import { BrandMark } from "./components/BrandMark";
import WeatherSky from "./WeatherSky";
import HeadlinesCarousel from "./HeadlinesCarousel";
import LocationPicker from "./LocationPicker";
import PublicHelpDirectory from "./PublicHelpDirectory";
import {
  GroundTruthScreen,
  IssueDetailsScreen,
  MyReportsScreen,
  EvidenceImage,
  TrackingScreen,
} from "./GroundTruthScreens";
import {
  AI_DISCLAIMER,
  REPORT_CATEGORIES,
  REPORT_SEVERITIES,
  fetchNearbyGroundTruthReports,
  formatCoordinates,
  formatDateTime,
  formatDistanceLabel,
  formatShortId,
  getAiVerdictMeta,
  getCommunityStatusMeta,
  haversineMeters,
  removeEvidenceFileQuietly,
  triggerGroundTruthAssessment,
  verifyReportPhotoCategory,
  uploadEvidenceFile,
  validateReportDraft,
} from "./groundtruthService";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { translateDOM } from "./translations";
import { supabase, isSupabaseConfigured } from "./supabaseClient";
import ExifReader from "exifreader";
import {
  MapContainer,
  TileLayer,
  Circle,
  CircleMarker,
  Popup,
  Polyline,
  useMap
} from "react-leaflet";

import "leaflet/dist/leaflet.css";
import {
  Activity, AlertCircle, AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, Bell, Building2, Bus, Car, Check,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3,
  CloudSun, CloudMoon, CloudFog, Cloud, CloudRain, CloudLightning, CloudSnow, CloudDrizzle,
  Compass, Copy, Droplets, Eye, FileText, Filter, Footprints, Gauge, Globe2, Headphones, Home,
  Info, Calendar, Languages, Layers, Lightbulb, LocateFixed, LockKeyhole, Mail, Map, MapPin, Menu,
  Mic, MicOff, Moon, Navigation, Phone, Plus, RefreshCw, Search, Send, Settings, Shield,
  ShieldCheck, SlidersHorizontal, Sparkles, Sun, Sunrise, Sunset, TrafficCone, TrainFront, TrendingUp, User, Users,
  Volume2, VolumeX, WifiOff, Wind, X, Camera, Image as ImageIcon,
  MessageCircle, BarChart3, Trash2, Minus
} from "lucide-react";

const GREEN = "#0f9f76";
const MAX_REPORT_GPS_ACCURACY_METERS = 500;
const FAST_GPS_SETTLE_ACCURACY_METERS = 100;
const REPORT_CATEGORY_GROUPS = [
  {
    id: "roads",
    title: "Roads & Transportation",
    GroupIcon: Car,
    items: [
      { id: "pothole", label: "Pothole", backendCategory: "Roads", Icon: AlertCircle, iconColor: "#DC2626", circleBg: "#FEE2E2", dotColor: "#DC4C4C" },
      { id: "footpath", label: "Damaged Footpath", backendCategory: "Roads", Icon: Footprints, iconColor: "#475569", circleBg: "#F1F5F9", dotColor: "#475569" },
      { id: "signal", label: "Traffic Signal Issue", backendCategory: "Roads", Icon: TrafficCone, iconColor: "#D97706", circleBg: "#FEF3C7", dotColor: "#D97706" },
      { id: "bus-stop", label: "Bus Stop Issue", backendCategory: "Roads", Icon: Bus, iconColor: "#2563EB", circleBg: "#DBEAFE", dotColor: "#2563EB" },
      { id: "railway", label: "Railway Issue", backendCategory: "Roads", Icon: TrainFront, iconColor: "#4F46E5", circleBg: "#E0E7FF", dotColor: "#4F46E5" },
      { id: "metro", label: "Metro Issue", backendCategory: "Roads", Icon: TrainFront, iconColor: "#7C3AED", circleBg: "#F3E8FF", dotColor: "#7C3AED" },
      { id: "violation", label: "Traffic Violation", backendCategory: "Other", Icon: TrafficCone, iconColor: "#EA580C", circleBg: "#FFEDD5", dotColor: "#EA580C", tag: "Report Violation" },
    ],
  },
  {
    id: "civic",
    title: "Civic Services",
    GroupIcon: Building2,
    items: [
      { id: "waste", label: "Garbage & Waste", backendCategory: "Waste", Icon: Trash2, iconColor: "#16A34A", circleBg: "#DCFCE7", dotColor: "#16A34A" },
      { id: "water", label: "Water & Drainage", backendCategory: "Water", Icon: Droplets, iconColor: "#0284C7", circleBg: "#E0F2FE", dotColor: "#0284C7" },
      { id: "lighting", label: "Streetlight Outage", backendCategory: "Street lighting", Icon: Lightbulb, iconColor: "#CA8A04", circleBg: "#FEF9C3", dotColor: "#CA8A04" },
      { id: "other", label: "Other Civic Issue", backendCategory: "Other", Icon: Sparkles, iconColor: "#475569", circleBg: "#F1F5F9", dotColor: "#475569" },
    ],
  },
];
const screens = [
  "Splash", "Welcome", "Language", "Login", "Email verification", "Home", "Explore map", "Map filters",
  "Capture report", "Review report", "Possible duplicate", "Report submitted", "Issue details",
  "GroundTruth AI", "Responsible authority", "Public help directory", "Complaint handoff", "Reference tracking", "Weather & air",
  "Ask NagrikAI", "AI conversations", "Voice assistant", "Civic navigation", "City analytics", "Profile", "Report history",
  "Notifications", "Accessibility", "Privacy & settings", "Loading", "Empty history", "Connection error"
];

const navItems = [
  { id: "Home", label: "Home", icon: Home },
  { id: "Explore map", label: "Explore", icon: Map },
  { id: "Capture report", label: "Report", icon: Plus },
  { id: "GroundTruth AI", label: "GroundTruth", icon: ShieldCheck },
  { id: "Profile", label: "Profile", icon: User }
];

function calculateCpcbAqi(airQualityOrHourly) {
  if (!airQualityOrHourly) return null;
  const hourly = airQualityOrHourly.hourly ? airQualityOrHourly.hourly : airQualityOrHourly;
  const current = airQualityOrHourly.current ? airQualityOrHourly.current : (airQualityOrHourly.pm2_5 !== undefined ? airQualityOrHourly : null);

  const pollutantBreakpoints = {
    pm2_5: [
      [0, 30, 0, 50],
      [30, 60, 51, 100],
      [60, 90, 101, 200],
      [90, 120, 201, 300],
      [120, 250, 301, 400],
      [250, 500, 401, 500]
    ],
    pm10: [
      [0, 50, 0, 50],
      [50, 100, 51, 100],
      [100, 250, 101, 200],
      [250, 350, 201, 300],
      [350, 430, 301, 400],
      [430, 600, 401, 500]
    ],
    nitrogen_dioxide: [
      [0, 40, 0, 50],
      [40, 80, 51, 100],
      [80, 180, 101, 200],
      [180, 280, 201, 300],
      [280, 400, 301, 400],
      [400, 600, 401, 500]
    ],
    sulphur_dioxide: [
      [0, 40, 0, 50],
      [40, 80, 51, 100],
      [80, 380, 101, 200],
      [380, 800, 201, 300],
      [800, 1600, 301, 400],
      [1600, 2400, 401, 500]
    ]
  };

  const averages = {};
  const subIndices = {};

  let validIndexes = [];
  if (Array.isArray(hourly?.time) && hourly.time.length > 0) {
    const now = Date.now();
    const parsed = hourly.time.map((time, index) => {
      const ts = new Date(time.includes("Z") || time.includes("+") ? time : time + ":00Z").getTime();
      return { index, ts: Number.isFinite(ts) ? ts : new Date(time).getTime() };
    });

    const past = parsed.filter(item => Number.isFinite(item.ts) && item.ts <= now + 3600000);
    if (past.length > 0) {
      validIndexes = past.slice(-24).map(item => item.index);
    } else {
      validIndexes = parsed.slice(0, 24).map(item => item.index);
    }
  }

  Object.keys(pollutantBreakpoints).forEach(pollutant => {
    const values = hourly?.[pollutant];
    let avg = null;

    if (Array.isArray(values) && validIndexes.length > 0) {
      const samples = validIndexes
        .map(i => values[i])
        .filter(v => typeof v === "number" && Number.isFinite(v));
      if (samples.length > 0) {
        avg = samples.reduce((s, v) => s + v, 0) / samples.length;
      }
    }

    if (avg === null && current && typeof current[pollutant] === "number" && Number.isFinite(current[pollutant])) {
      avg = current[pollutant];
    }

    if (typeof avg === "number" && Number.isFinite(avg)) {
      averages[pollutant] = avg;
      const ranges = pollutantBreakpoints[pollutant];
      const maxRange = ranges[ranges.length - 1];
      if (avg >= maxRange[1]) {
        subIndices[pollutant] = 500;
      } else {
        for (const [cLow, cHigh, iLow, iHigh] of ranges) {
          if (avg <= cHigh) {
            subIndices[pollutant] = Math.round(
              ((iHigh - iLow) / (cHigh - cLow)) * (avg - cLow) + iLow
            );
            break;
          }
        }
      }
    }
  });

  const validPollutants = Object.keys(subIndices);
  if (validPollutants.length > 0) {
    const worstPollutant = validPollutants.reduce((worst, pollutant) =>
      subIndices[pollutant] > subIndices[worst] ? pollutant : worst
    );
    return {
      value: subIndices[worstPollutant],
      pollutant: worstPollutant,
      averages,
      subIndices
    };
  }

  if (current?.us_aqi && Number.isFinite(current.us_aqi)) {
    return {
      value: Math.round(current.us_aqi),
      pollutant: "us_aqi",
      averages,
      subIndices
    };
  }

  return null;
}

function getAqiDetails(aqi) {
  if (aqi === null) {
    return {
      label: "Unavailable",
      color: "#8b9aa4",
      desc: "Insufficient pollutant observations to calculate a reliable CPCB-style AQI."
    };
  }
  if (aqi <= 50) return { label: "Good", color: "#2bd9a2", desc: "Air quality is good. Minimal impact on health." };
  if (aqi <= 100) return { label: "Satisfactory", color: "#a3cf62", desc: "Minor breathing discomfort may occur to sensitive people." };
  if (aqi <= 200) return { label: "Moderate", color: "#f4c44e", desc: "People with lung, asthma or heart conditions may experience discomfort." };
  if (aqi <= 300) return { label: "Poor", color: "#fa8c16", desc: "Prolonged exposure may cause breathing discomfort to most people." };
  if (aqi <= 400) return { label: "Very Poor", color: "#9254de", desc: "Prolonged exposure may cause respiratory illness." };
  return { label: "Severe", color: "#ff1f4b", desc: "Health effects may occur even in healthy people. Avoid outdoor exertion." };
}

function App() {
  const [screen, setScreen] = useState("Splash");
  const [askAiOpen, setAskAiOpen] = useState(false);
  const [askAiMounted, setAskAiMounted] = useState(false);
  const [askAiSessionKey, setAskAiSessionKey] = useState(0);
  const [language, setLanguage] = useState(() => localStorage.getItem("nagrikai-language") || "English");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [accountMode, setAccountMode] = useState("existing");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [emailOtp, setEmailOtp] = useState(["", "", "", "", "", ""]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authSession, setAuthSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const authRestoreHandled = useRef(false);
  const [category, setCategory] = useState("Roads");
  const [severity, setSeverity] = useState("High");
  const [filters, setFilters] = useState(["Potholes & damaged roads", "Waterlogging"]);
  const [distance, setDistance] = useState("2 km");
  const [intelligenceLayers, setIntelligenceLayers] = useState(["Traffic flow", "Issue density heatmap"]);
  const toggleIntelligenceLayer = (name) =>
    setIntelligenceLayers(v => v.includes(name) ? v.filter(x => x !== name) : [...v, name]);
  const [issue, setIssue] = useState("");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState(null);
  const [photoSource, setPhotoSource] = useState("camera");
  const [galleryLocationConfirmed, setGalleryLocationConfirmed] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [locationStatus, setLocationStatus] = useState("idle");
  const [locationError, setLocationError] = useState("");
  const [locationDetails, setLocationDetails] = useState(null);
  const [reportLocation, setReportLocation] = useState(null);
  const [reportLocationDetails, setReportLocationDetails] = useState(null);
  const [locationSource, setLocationSource] = useState("gps");
  const autoLocationStarted = useRef(false);
  const [weatherData, setWeatherData] = useState(null);
  const [weatherStatus, setWeatherStatus] = useState("idle");
  const [weatherError, setWeatherError] = useState("");
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [recording, setRecording] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [privacy, setPrivacy] = useState(true);
  const [accessibility, setAccessibility] = useState({ motion: true, contrast: true, text: false, voice: false });
  const [reportCount, setReportCount] = useState(0);
  const [selectedTab, setSelectedTab] = useState("Home");
  const [duplicateStatus, setDuplicateStatus] = useState("idle");
  const [duplicateReports, setDuplicateReports] = useState([]);
  const [duplicateError, setDuplicateError] = useState("");
  const [submissionLoading, setSubmissionLoading] = useState(false);
  const [submittedReport, setSubmittedReport] = useState(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [liveNearbyReports, setLiveNearbyReports] = useState([]);
  const [liveReportsStatus, setLiveReportsStatus] = useState("idle");
  const [authoMeter, setAuthoMeter] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [draftEvidencePath, setDraftEvidencePath] = useState(null);
  const [imageCategoryCheck, setImageCategoryCheck] = useState(null);
  const [imageCheckStatus, setImageCheckStatus] = useState("idle");
  const photoCheckSeqRef = useRef(0);
  const [challengeParentId, setChallengeParentId] = useState(null);

  const handlePhotoChange = (nextPhoto) => {
    photoCheckSeqRef.current += 1;
    setDraftEvidencePath(null);
    setImageCategoryCheck(null);
    setImageCheckStatus("idle");
    setPhoto(nextPhoto);
  };

  const handleCategoryChange = (nextCategory) => {
    if (nextCategory !== category) {
      photoCheckSeqRef.current += 1;
      setImageCategoryCheck(null);
      setImageCheckStatus("idle");
      setCategory(nextCategory);
    }
  };

  useEffect(() => {
    let mounted = true;

    if (!isSupabaseConfigured) {
      console.error("Supabase configuration is missing. Authentication is disabled.");
      setAuthSession(null);
      setAuthReady(true);
      return () => {
        mounted = false;
      };
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (mounted) {
        if (!error) setAuthSession(data.session);
        setAuthReady(true);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (mounted) setAuthSession(session);
      }
    );

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady || authRestoreHandled.current) return;

    authRestoreHandled.current = true;

    if (authSession?.user) {
      const user = authSession.user;
      const pendingEmail = user.new_email || "";

      setName(user.user_metadata?.full_name || "");
      setPhone((user.user_metadata?.phone || "").replace(/^\+91/, ""));
      setEmail(pendingEmail || user.email || "");
      setScreen(pendingEmail ? "Email verification" : "Home");
    }
  }, [authReady, authSession]);

  useEffect(() => {
    localStorage.setItem("nagrikai-language", language);
    document.documentElement.lang = language === "Hindi" ? "hi" : "en";
    const root = document.querySelector(".app-shell");
    if (!root) return;
    translateDOM(root, language);
    const observer = new MutationObserver(() => translateDOM(root, language));
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    return () => observer.disconnect();
  }, [language]);

  useEffect(() => {
    if (!userLocation) {
      setWeatherData(null);
      setWeatherStatus("idle");
      setWeatherError("");
      return;
    }

    const controller = new AbortController();
    let active = true;

    const loadWeather = async () => {
      try {
        setWeatherStatus(current =>
          current === "success" ? "refreshing" : "loading"
        );
        setWeatherError("");

        const params = new URLSearchParams({
          latitude: String(userLocation.lat),
          longitude: String(userLocation.lng),

          current:
            "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,visibility,uv_index,dew_point_2m",

          hourly:
            "temperature_2m,precipitation_probability,precipitation,rain,weather_code,is_day",

          daily:
            "temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,weather_code,sunrise,sunset,uv_index_max",

          forecast_days: "7",
          timezone: "auto"
        });

        const [weatherRes, aqiRes] = await Promise.allSettled([
          fetch(
            `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
            { signal: controller.signal }
          ),
          fetch(
            `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${userLocation.lat}&longitude=${userLocation.lng}&current=european_aqi,us_aqi,pm10,pm2_5,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide&hourly=pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide&past_days=1&forecast_days=1&timezone=auto`,
            { signal: controller.signal }
          )
        ]);

        if (weatherRes.status !== "fulfilled" || !weatherRes.value.ok) {
          throw new Error("Weather service unavailable.");
        }

        const data = await weatherRes.value.json();

        if (data.error) {
          throw new Error(data.reason || "Weather data unavailable.");
        }

        if (aqiRes.status === "fulfilled" && aqiRes.value.ok) {
          try {
            const aqiJson = await aqiRes.value.json();
            data.air_quality = {
              ...(aqiJson?.current || {}),
              hourly: aqiJson?.hourly || null,
              hourly_units: aqiJson?.hourly_units || {}
            };
          } catch (e) {
            console.warn("AQI parse error:", e);
          }
        }

        if (active) {
          setWeatherData(data);
          setWeatherStatus("success");
        }

      } catch (error) {
        if (error.name === "AbortError") return;

        console.error("Weather API error:", error);

        if (active) {
          setWeatherStatus("error");
          setWeatherError(error.message || "Unable to load weather.");
        }
      }
    };

    loadWeather();

    const refreshInterval = window.setInterval(
      loadWeather,
      15 * 60 * 1000
    );

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(refreshInterval);
    };

  }, [userLocation]);

  const openAskAI = () => {
    setAskAiMounted(true);
    setAskAiOpen(true);
  };
  const closeAskAI = () => setAskAiOpen(false);

  const go = (name) => {
    const publicScreens = ["Splash", "Welcome", "Language", "Login", "OTP verification", "Email verification"];

    if ((!authReady || !authSession) && !publicScreens.includes(name)) {
      if (authReady) {
        setScreen("Login");
        notify("Please verify your phone and email to continue.");
      }
      return;
    }

    if (name === "Ask NagrikAI") {
      openAskAI();
      return;
    }

    setScreen(name);
    const nav = navItems.find(n => n.id === name);
    if (nav) setSelectedTab(nav.id);
    window.scrollTo?.(0, 0);
  };

  const goFromAskAI = (name) => {
    if (name === "Ask NagrikAI") return;
    closeAskAI();
    go(name);
  };

  const returnToAskAI = () => {
    go("Home");
    setAskAiSessionKey((key) => key + 1);
    openAskAI();
  };

  const notify = (msg) => {
    setToast(msg);
    window.clearTimeout(window.__toastTimer);
    window.__toastTimer = window.setTimeout(() => setToast(""), 2400);
  };

  const detectUserLocation = async () => {
    setLocationStatus("loading");
    setLocationError("");
    setLocationDetails(null);

    try {
      const isNative = Capacitor.isNativePlatform();
      if (isNative) {
        let permission = await Geolocation.checkPermissions();

        if (
          permission.location !== "granted" &&
          permission.coarseLocation !== "granted"
        ) {
          permission = await Geolocation.requestPermissions();
        }

        if (
          permission.location !== "granted" &&
          permission.coarseLocation !== "granted"
        ) {
          throw new Error("Location permission denied.");
        }
      } else if (!navigator.geolocation) {
        throw new Error("Location is not supported by this browser.");
      }

      const position = await new Promise((resolve, reject) => {
        const MIN_SAMPLES = 2;
        const MIN_COLLECTION_MS = 2000;
        const MAX_COLLECTION_MS = 6000;
        const startedAt = Date.now();
        let bestPosition = null;
        let sampleCount = 0;
        let watchId = null;
        let timer = null;
        let settled = false;

        const clearLocationWatch = () => {
          if (watchId === null) return;
          if (isNative) {
            Geolocation.clearWatch({ id: watchId }).catch((error) => {
              console.warn("Could not stop location updates:", error?.message || error);
            });
          } else {
            navigator.geolocation.clearWatch(watchId);
          }
          watchId = null;
        };

        const finish = (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          clearLocationWatch();
          if (bestPosition) resolve(bestPosition);
          else reject(error || Object.assign(new Error("No GPS position was received."), { code: 3 }));
        };

        const onPosition = (positionUpdate) => {
          const coords = positionUpdate?.coords;
          if (
            !coords ||
            !Number.isFinite(coords.latitude) ||
            !Number.isFinite(coords.longitude) ||
            !Number.isFinite(coords.accuracy) ||
            coords.latitude < -90 ||
            coords.latitude > 90 ||
            coords.longitude < -180 ||
            coords.longitude > 180 ||
            coords.accuracy < 0
          ) {
            return;
          }

          sampleCount += 1;
          if (!bestPosition || coords.accuracy < bestPosition.coords.accuracy) {
            bestPosition = positionUpdate;
          }

          if (
            sampleCount >= MIN_SAMPLES &&
            Date.now() - startedAt >= MIN_COLLECTION_MS &&
            bestPosition.coords.accuracy <= FAST_GPS_SETTLE_ACCURACY_METERS
          ) {
            finish();
          }
        };

        timer = setTimeout(() => finish(), MAX_COLLECTION_MS);

        if (isNative) {
          Geolocation.watchPosition(
            { enableHighAccuracy: true, timeout: MAX_COLLECTION_MS, maximumAge: 0 },
            (positionUpdate, error) => {
              if (error) finish(error);
              else onPosition(positionUpdate);
            }
          )
            .then((id) => {
              watchId = id;
              if (settled) clearLocationWatch();
            })
            .catch(finish);
        } else {
          try {
            watchId = navigator.geolocation.watchPosition(
              onPosition,
              finish,
              { enableHighAccuracy: true, timeout: MAX_COLLECTION_MS, maximumAge: 0 }
            );
          } catch (error) {
            finish(error);
          }
        }
      });

      const location = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy
      };

      setUserLocation(location);
      setLocationStatus(
        location.accuracy > MAX_REPORT_GPS_ACCURACY_METERS
          ? "low-accuracy"
          : "success"
      );
      if (isSupabaseConfigured) {
        Promise.resolve(
          supabase.rpc("update_citizen_location", {
            p_lat: location.lat,
            p_lng: location.lng,
          })
        )
          .then(({ error }) => {
            if (error) {
              console.warn("Could not store last-known citizen location:", error.message || error);
            }
          })
          .catch((error) => {
            console.warn("Could not store last-known citizen location:", error?.message || error);
          });
      }

      fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${location.lat}&longitude=${location.lng}&localityLanguage=en`
      )
        .then(response => {
          if (!response.ok) {
            throw new Error("Location lookup failed");
          }
          return response.json();
        })
        .then(data => {
          setLocationDetails({
            city: data.city || data.locality || "",
            locality: data.locality || "",
            state: data.principalSubdivision || "",
            country: data.countryName || ""
          });
        })
        .catch(error => {
          console.error("Reverse geocoding error:", error);
          setLocationDetails(null);
        });

      const accuracyM = Math.round(location.accuracy);
      const accuracyMsg = location.accuracy > MAX_REPORT_GPS_ACCURACY_METERS
        ? `Low GPS accuracy (\u00b1${accuracyM}m). Retry outdoors or set the exact point on the map.`
        : `Location detected. Accuracy: \u00b1${accuracyM} metres`;
      notify(accuracyMsg);

    } catch (error) {
      let message = "Unable to detect your location.";

      if (
        error.code === 1 ||
        error.message?.toLowerCase().includes("permission")
      ) {
        message = "Location permission denied. Allow location access in app settings.";
      } else if (error.code === 2) {
        message = "Your location is currently unavailable.";
      } else if (error.code === 3) {
        message = "Location request timed out. Please try again.";
      }

      console.error("GPS error:", error);
      setLocationStatus("error");
      setLocationError(message);
      setLocationDetails(null);
      notify(message);
    }
  };


  useEffect(() => {
    if (autoLocationStarted.current) return;

    autoLocationStarted.current = true;
    detectUserLocation();
  }, []);

  const handleSendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const digits = phone.replace(/\D/g, "");
    const isNewAccount = accountMode === "new";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify("Enter a valid email address.");
      return;
    }

    if (isNewAccount) {
      if (cleanName.length < 2 || cleanName.length > 100) {
        notify("Enter your full name.");
        return;
      }

      if (!/^[6-9]\d{9}$/.test(digits)) {
        notify("Enter a valid 10-digit Indian mobile number.");
        return;
      }
    }

    if (!isSupabaseConfigured) {
      notify("Secure login is unavailable. Check Supabase configuration.");
      return;
    }

    setAuthLoading(true);

    try {
      const options = isNewAccount
        ? {
          shouldCreateUser: true,
          data: {
            full_name: cleanName,
            phone: `+91${digits}`
          }
        }
        : {
          shouldCreateUser: false
        };

      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options
      });

      if (error) throw error;

      setEmail(cleanEmail);
      setEmailOtp(["", "", "", "", "", ""]);

      go("Email verification");
      notify(
        isNewAccount
          ? "Registration verification code sent."
          : "Login verification code sent."
      );

    } catch (error) {
      console.error("Email OTP request failed:", error);
      notify(
        error.message === "Failed to fetch"
          ? "Unable to connect to Supabase. Check your internet and retry."
          : error.message || "Unable to send email OTP."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendEmailOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const isNewAccount = accountMode === "new";

    if (!isSupabaseConfigured) {
      notify("Secure login is unavailable. Check your app configuration.");
      return false;
    }

    const options = isNewAccount
      ? {
        shouldCreateUser: true,
        data: {
          full_name: name.trim(),
          phone: `+91${phone.replace(/\D/g, "")}`
        }
      }
      : {
        shouldCreateUser: false
      };

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options
      });

      if (error) throw error;

      notify("A new verification code has been sent.");
      return true;

    } catch (error) {
      console.error("Email OTP resend failed:", error);
      notify(error.message || "Unable to resend email OTP.");
      return false;
    }
  };

  const handleVerifyEmailOtp = async () => {
    const token = emailOtp.join("");
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const digits = phone.replace(/\D/g, "");
    const isNewAccount = accountMode === "new";

    if (!isSupabaseConfigured) {
      notify("Secure login is unavailable. Check your app configuration.");
      return;
    }

    if (!/^\d{6}$/.test(token)) {
      notify("Enter all 6 email OTP digits.");
      return;
    }

    if (isNewAccount) {
      if (cleanName.length < 2 || cleanName.length > 100) {
        notify("Enter a valid full name.");
        return;
      }

      if (!/^[6-9]\d{9}$/.test(digits)) {
        notify("Enter a valid 10-digit mobile number.");
        return;
      }
    }

    setAuthLoading(true);
    let verifiedSession = false;

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token,
        type: "email"
      });

      if (error) throw error;

      if (!data.session || !data.user) {
        throw new Error("Email authentication session was not created.");
      }

      verifiedSession = true;

      if (isNewAccount) {
        // Never overwrite an existing citizen profile during registration.
        const { data: existingProfile, error: lookupError } = await supabase
          .from("citizen_profiles")
          .select("user_id")
          .eq("user_id", data.user.id)
          .maybeSingle();

        if (lookupError) throw lookupError;

        if (existingProfile) {
          throw new Error(
            "This email already has a NagrikAI profile. Select Existing User to log in."
          );
        }

        const phoneE164 = `+91${digits}`;

        const { error: profileError } = await supabase
          .from("citizen_profiles")
          .insert({
            user_id: data.user.id,
            full_name: cleanName,
            phone: phoneE164,
            email: cleanEmail,
            email_verified_at:
              data.user.email_confirmed_at || new Date().toISOString(),
            updated_at: new Date().toISOString()
          });

        if (profileError) {
          if (profileError.code === "23505") {
            throw new Error(
              "This email already belongs to a citizen account. Select Existing User."
            );
          }
          throw profileError;
        }

        const { data: updatedData, error: updateError } =
          await supabase.auth.updateUser({
            data: {
              full_name: cleanName,
              phone: phoneE164
            }
          });

        if (updateError) throw updateError;

        setName(cleanName);
        setPhone(digits);
        setEmail(cleanEmail);

      } else {
        // Existing users must retrieve their saved profile, not create a new one.
        const { data: citizenData, error: profileError } = await supabase
          .from("citizen_profiles")
          .select("full_name, phone, email")
          .eq("user_id", data.user.id)
          .maybeSingle();

        if (profileError) throw profileError;

        if (!citizenData) {
          throw new Error(
            "No citizen profile was found for this email. Please check your email or create a new account."
          );
        }

        setName(
          citizenData.full_name || data.user.user_metadata?.full_name || ""
        );
        setPhone((citizenData.phone || "").replace(/^\+91/, ""));
        setEmail(citizenData.email || cleanEmail);
      }

      setAuthSession(data.session);
      setEmailOtp(["", "", "", "", "", ""]);
      setSelectedTab("Home");

      go("Home");
      notify(
        isNewAccount
          ? "Your new NagrikAI account has been created."
          : "Welcome back! Your existing profile has been restored."
      );

    } catch (error) {
      console.error("Email verification failed:", error);

      if (verifiedSession) {
        try {
          await supabase.auth.signOut();
          setAuthSession(null);
        } catch (signOutError) {
          console.error("Session cleanup failed:", signOutError);
        }
      }

      notify(
        error.message === "Failed to fetch"
          ? "Connection failed. Please retry."
          : error.message || "Incorrect or expired email OTP."
      );

    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (!isSupabaseConfigured) {
      notify("Secure logout is unavailable. Check Supabase configuration.");
      return;
    }

    setAuthLoading(true);

    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      // Clear the previous user's in-memory data.
      setAuthSession(null);
      setName("");
      setPhone("");
      setEmail("");
      setEmailOtp(["", "", "", "", "", ""]);
      setAccountMode("existing");
      setAskAiOpen(false);
      setAskAiMounted(false);

      setReportCount(0);
      setIssue("");
      setDescription("");
      setPhoto(null);
      setReportLocation(null);
      setReportLocationDetails(null);
      setSubmittedReport(null);
      setSelectedReportId(null);
      setDuplicateReports([]);
      setDuplicateStatus("idle");
      setDuplicateError("");
      setLiveNearbyReports([]);
      setLiveReportsStatus("idle");

      setSelectedTab("Home");
      setScreen("Login");

      notify("You have been logged out successfully.");

    } catch (error) {
      console.error("Logout failed:", error);
      notify(error.message || "Unable to log out. Please retry.");
    } finally {
      setAuthLoading(false);
    }
  };
  const refreshLiveReports = async (loc = userLocation) => {
    if (!isSupabaseConfigured || !authSession?.user) return;
    setLiveReportsStatus("loading");
    try {
      const rows = await fetchNearbyGroundTruthReports({
        lat: loc?.lat ?? null,
        lng: loc?.lng ?? null,
        radiusM: 25000,
        limit: 40,
      });
      setLiveNearbyReports(rows);
      setLiveReportsStatus("success");
    } catch (err) {
      console.warn("Live nearby reports load skipped:", err?.message || err);
      setLiveReportsStatus("error");
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel("nagrikai-live-reports")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reports" },
        () => refreshLiveReports(userLocation)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [authSession?.user?.id, userLocation?.lat, userLocation?.lng]);

  useEffect(() => {
    if (authSession?.user && isSupabaseConfigured) {
      refreshLiveReports(userLocation);
      supabase
        .from("civic_trust_metrics")
        .select("authority_trust_pct, total_resolved, resolved_on_time_count, resolved_late_count")
        .eq("id", "greater_noida")
        .maybeSingle()
        .then(({ data }) => {
          if (data) setAuthoMeter(data);
        })
        .catch(() => { });
      supabase
        .from("user_notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authSession.user.id)
        .eq("is_read", false)
        .then(({ count }) => {
          if (typeof count === "number") setUnreadNotifications(count);
        })
        .catch(() => { });
      supabase
        .from("reports")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authSession.user.id)
        .then(({ count }) => {
          if (typeof count === "number") setReportCount(count);
        })
        .catch(() => { });
    }
  }, [authSession?.user?.id, userLocation?.lat, userLocation?.lng]);

  useEffect(() => {
    if (!authSession?.user?.id || !isSupabaseConfigured) return;

    const userId = authSession.user.id;
    const channel = supabase
      .channel(`nagrikai-sync-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reports" },
        () => {
          refreshLiveReports(userLocation);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "user_notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          setUnreadNotifications((c) => c + 1);
          if (payload?.new?.title) {
            notify(payload.new.title);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "civic_trust_metrics" },
        (payload) => {
          if (payload?.new) {
            setAuthoMeter(payload.new);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [authSession?.user?.id, userLocation?.lat, userLocation?.lng]);

  const activeReportLocation = reportLocation || userLocation;
  const activeReportLocationDetails =
    locationSource === "manual_adjusted" && reportLocationDetails
      ? reportLocationDetails
      : locationDetails;

  const hasPreciseReportLocation = () =>
    locationSource === "manual_adjusted"
      ? Number.isFinite(activeReportLocation?.lat) &&
        Number.isFinite(activeReportLocation?.lng)
      : (locationStatus === "success" || locationStatus === "low-accuracy") &&
        Number.isFinite(activeReportLocation?.lat) &&
        Number.isFinite(activeReportLocation?.lng) &&
        Number.isFinite(activeReportLocation?.accuracy) &&
        activeReportLocation.accuracy <= MAX_REPORT_GPS_ACCURACY_METERS;
  const requirePreciseReportLocation = () => {
    if (hasPreciseReportLocation()) return true;

    const accuracy = activeReportLocation?.accuracy;
    notify(
      Number.isFinite(accuracy)
        ? `GPS accuracy is ±${Math.round(accuracy)}m. Wait for a better fix or set the exact point on the map.`
        : "Precise GPS is required. Detect your location or set the exact point on the map."
    );
    return false;
  };

  const runImmediatePhotoAnalysis = async ({
    targetPhoto = photo,
    targetCategory = category,
    targetTitle = issue,
    targetDescription = description,
    existingPath = draftEvidencePath,
  } = {}) => {
    if (!targetPhoto?.file) return null;

    const seq = ++photoCheckSeqRef.current;
    setImageCheckStatus("loading");
    setImageCategoryCheck(null);

    if (!isSupabaseConfigured) {
      const failResult = {
        ok: false,
        verified: false,
        confidence: null,
        reason: "Supabase image verification is unavailable.",
      };
      if (seq === photoCheckSeqRef.current) {
        setImageCategoryCheck(failResult);
        setImageCheckStatus("error");
      }
      return { uploadedPath: existingPath, categoryCheck: failResult };
    }

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData?.user) {
        throw new Error("Please sign in to run AI image analysis.");
      }

      const uploadedPath = existingPath || await uploadEvidenceFile(targetPhoto.file, authData.user.id);
      if (seq !== photoCheckSeqRef.current) return null;
      if (!existingPath) setDraftEvidencePath(uploadedPath);

      const categoryCheck = await verifyReportPhotoCategory({
        photoPath: uploadedPath,
        category: targetCategory,
        title: String(targetTitle || "").trim(),
        description: String(targetDescription || "").trim(),
      });
      if (seq !== photoCheckSeqRef.current) return null;

      setImageCategoryCheck(categoryCheck);
      setImageCheckStatus(
        !categoryCheck.ok ? "error" : categoryCheck.verified ? "verified" : "rejected"
      );
      return { uploadedPath, categoryCheck };
    } catch (error) {
      if (seq !== photoCheckSeqRef.current) return null;
      const failResult = {
        ok: false,
        verified: false,
        confidence: null,
        reason: error?.message || "AI image verification failed.",
      };
      setImageCategoryCheck(failResult);
      setImageCheckStatus("error");
      return { uploadedPath: existingPath, categoryCheck: failResult };
    }
  };

  useEffect(() => {
    if (!photo?.file) return;
    if (imageCheckStatus !== "idle") return;
    if (!["Capture report", "Review report"].includes(screen)) return;
    runImmediatePhotoAnalysis();
  }, [photo, category, screen, imageCheckStatus]);

  const toggleFilter = (name) => setFilters(v => v.includes(name) ? v.filter(x => x !== name) : [...v, name]);
  const checkNearbyReports = async () => {
    if (duplicateStatus === "loading") return;

    if (imageCheckStatus === "loading") {
      notify("AI is finishing your photo check. Please wait a moment.");
      return;
    }

    if (photo?.source === "gallery" && galleryLocationConfirmed !== true) {
      notify("Confirm or adjust the gallery photo location before checking duplicates.");
      return;
    }

    const draftCheck = validateReportDraft({
      issue,
      description,
      category,
      severity,
      photo,
      location: activeReportLocation,
    });

    if (!draftCheck.isValid) {
      const firstErr = Object.values(draftCheck.errors)[0];
      notify(firstErr || "Complete all required report fields before checking duplicates.");
      return;
    }

    if (!requirePreciseReportLocation()) return;

    if (!isSupabaseConfigured) {
      notify("Secure reporting is unavailable. Check your Supabase configuration.");
      return;
    }

    setDuplicateReports([]);
    setDuplicateError("");
    setDuplicateStatus("loading");
    go("Possible duplicate");

    try {
      let categoryCheck = imageCategoryCheck;
      if (imageCheckStatus !== "verified" || !categoryCheck?.verified || !draftEvidencePath) {
        const analysis = await runImmediatePhotoAnalysis();
        categoryCheck = analysis?.categoryCheck || categoryCheck;
      }

      if (!categoryCheck || !categoryCheck.ok || !categoryCheck.verified) {
        setDuplicateStatus("error");
        setDuplicateError(
          categoryCheck?.reason ||
          "AI could not verify that this image matches the selected issue category."
        );
        return;
      }

      const { data, error } = await supabase.rpc(
        "find_nearby_reports",
        {
          p_lat: activeReportLocation.lat,
          p_lng: activeReportLocation.lng,
          p_category: category
        }
      );

      if (error) throw error;

      setDuplicateReports(Array.isArray(data) ? data : []);
      setDuplicateStatus("success");
    } catch (error) {
      console.error("Nearby report lookup failed:", error);
      setImageCheckStatus((status) => status === "loading" ? "error" : status);
      setDuplicateError(
        error.message || "Nearby reports could not be checked."
      );
      setDuplicateStatus("error");
    }
  };

  const submitReport = async () => {
    if (submissionLoading) return;

    const draftCheck = validateReportDraft({
      issue,
      description,
      category,
      severity,
      photo,
      location: activeReportLocation,
    });

    if (!draftCheck.isValid) {
      const firstErr = Object.values(draftCheck.errors)[0];
      notify(firstErr || "Enter a title of 3–140 characters, a description of at least 10 characters, and complete all required fields.");
      return;
    }

    if (!requirePreciseReportLocation()) return;

    if (!isSupabaseConfigured) {
      notify("Report submission is unavailable. Check your Supabase configuration.");
      return;
    }

    setSubmissionLoading(true);
    let uploadedPhotoPath = null;

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData?.user;

      if (!user) {
        throw new Error("Please sign in before submitting a report.");
      }

      uploadedPhotoPath = draftEvidencePath || await uploadEvidenceFile(photo.file, user.id);

      if (challengeParentId) {
        const { data: challengeData, error: challengeError } = await supabase.rpc(
          "challenge_resolved_report",
          {
            p_report_id: challengeParentId,
            p_title: issue.trim(),
            p_description: description.trim(),
            p_category: category,
            p_photo_path: uploadedPhotoPath,
            p_photo_source: photoSource,
            p_gallery_location_confirmed: photoSource === "gallery" ? galleryLocationConfirmed : true,
            p_location_source: locationSource === "manual_adjusted" ? "manual_adjusted" : "gps",
            p_lat: activeReportLocation.lat,
            p_lng: activeReportLocation.lng,
            p_ai_category_verified: imageCategoryCheck?.verified === true,
            p_ai_category_confidence: imageCategoryCheck?.confidence ?? null,
            p_ai_category_reason: imageCategoryCheck?.reason || null,
          }
        );
        if (challengeError) throw challengeError;

        setSubmittedReport({
          id: challengeParentId,
          report_number: challengeData?.report_number,
          title: issue.trim(),
          status: "Challenged",
          evidenceAdded: true,
          aiAssessment: null,
          aiError: null,
        });
        setSelectedReportId(challengeParentId);
        setChallengeParentId(null);
        setDraftEvidencePath(null);
        setImageCategoryCheck(null);
        setPhoto(null);
        setIssue("");
        setDescription("");
        refreshLiveReports(userLocation);
        go("Report submitted");
        notify("Resolution challenge submitted with new evidence.");
        return;
      }

      const reportPayload = {
        user_id: user.id,
        citizen_id: user.id,
        title: issue.trim(),
        description: description.trim(),
        category,
        severity,
        latitude: activeReportLocation.lat,
        longitude: activeReportLocation.lng,
        location_accuracy_m: Number.isFinite(activeReportLocation.accuracy)
          ? activeReportLocation.accuracy
          : null,
        location_source: locationSource === "manual_adjusted" ? "manual_adjusted" : "gps",
        locality: activeReportLocationDetails?.locality || null,
        city: activeReportLocationDetails?.city || null,
        state: activeReportLocationDetails?.state || null,
        country: activeReportLocationDetails?.country || null,
        photo_path: uploadedPhotoPath,
        photo_source: photoSource,
        gallery_location_confirmed: photoSource === "gallery" ? galleryLocationConfirmed : true,
        ai_category_verified: imageCategoryCheck?.verified === true,
        ai_category_confidence: imageCategoryCheck?.confidence ?? null,
        ai_category_reason: imageCategoryCheck?.reason || null,
      };

      const { data: reportData, error: reportError } = await supabase
        .from("reports")
        .insert(reportPayload)
        .select(
          "id, report_number, user_id, citizen_id, title, description, category, severity, status, latitude, longitude, location_source, locality, city, state, photo_path, ai_status, community_status, groundtruth_status, created_at"
        )
        .single();

      if (reportError) {
        await removeEvidenceFileQuietly(uploadedPhotoPath);
        throw reportError;
      }

      // Connect every submitted report to GroundTruth AI without letting AI failures fail submission.
      const aiResult = await triggerGroundTruthAssessment({
        reportId: reportData.id,
        assessmentType: "initial_submission",
      });

      const finalSubmitted = {
        ...reportData,
        aiAssessment: aiResult.assessment || null,
        aiError: aiResult.ok ? null : aiResult.error,
      };

      setSubmittedReport(finalSubmitted);
      setSelectedReportId(reportData.id);
      setReportCount(c => c + 1);

      // Clear draft after successful save
      setIssue("");
      setDescription("");
      setPhoto(null);
      setSeverity("High");
      setReportLocation(null);
      setReportLocationDetails(null);
      setLocationSource("gps");
      setPhotoSource("camera");
      setGalleryLocationConfirmed(null);
      setDraftEvidencePath(null);
      setImageCategoryCheck(null);

      refreshLiveReports(userLocation);
      supabase
        .from("civic_trust_metrics")
        .select("authority_trust_pct, total_resolved, resolved_on_time_count, resolved_late_count")
        .eq("id", "greater_noida")
        .maybeSingle()
        .then(({ data }) => {
          if (data) setAuthoMeter(data);
        })
        .catch(() => { });
      supabase
        .from("user_notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authSession.user.id)
        .eq("is_read", false)
        .then(({ count }) => {
          if (typeof count === "number") setUnreadNotifications(count);
        })
        .catch(() => { });
      go("Report submitted");
      notify(
        aiResult.ok
          ? "Report saved and assessed by GroundTruth AI."
          : "Report saved! GroundTruth AI assessment will complete when available."
      );
    } catch (error) {
      console.error("Report submission failed:", error);
      notify(error.message || "Unable to submit your report. Please try again.");
    } finally {
      setSubmissionLoading(false);
    }
  };

  const submitEvidence = async (existingReport) => {
    if (evidenceLoading) return;

    if (!existingReport?.id || !photo?.file || description.trim().length < 10) {
      notify("A photo and description of at least 10 characters are required.");
      return;
    }

    if (!isSupabaseConfigured) {
      notify("Evidence submission is unavailable. Check your Supabase configuration.");
      return;
    }

    setEvidenceLoading(true);
    let uploadedPhotoPath = null;

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData?.user;
      if (!user) {
        throw new Error("Please sign in before adding evidence.");
      }

      uploadedPhotoPath = draftEvidencePath || await uploadEvidenceFile(photo.file, user.id);

      const { data: evidenceData, error: evidenceError } = await supabase
        .from("report_evidence")
        .insert({
          report_id: existingReport.id,
          user_id: user.id,
          citizen_id: user.id,
          photo_path: uploadedPhotoPath,
          note: description.trim(),
          evidence_role: "supporting"
        })
        .select("id, report_id, created_at")
        .single();

      if (evidenceError) {
        await removeEvidenceFileQuietly(uploadedPhotoPath);
        throw evidenceError;
      }

      const aiResult = await triggerGroundTruthAssessment({
        reportId: existingReport.id,
        evidenceId: evidenceData.id,
        assessmentType: "corroboration_recheck",
      });

      setSubmittedReport({
        ...existingReport,
        citizen_id: user.id,
        evidenceAdded: true,
        evidenceCreatedAt: evidenceData.created_at,
        aiAssessment: aiResult.assessment || null,
        aiError: aiResult.ok ? null : aiResult.error,
      });
      setSelectedReportId(existingReport.id);

      setIssue("");
      setDescription("");
      setPhoto(null);
      setReportLocation(null);
      setReportLocationDetails(null);
      setLocationSource("gps");

      refreshLiveReports(userLocation);
      supabase
        .from("civic_trust_metrics")
        .select("authority_trust_pct, total_resolved, resolved_on_time_count, resolved_late_count")
        .eq("id", "greater_noida")
        .maybeSingle()
        .then(({ data }) => {
          if (data) setAuthoMeter(data);
        })
        .catch(() => { });
      supabase
        .from("user_notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", authSession.user.id)
        .eq("is_read", false)
        .then(({ count }) => {
          if (typeof count === "number") setUnreadNotifications(count);
        })
        .catch(() => { });
      go("Report submitted");
      notify("Supporting evidence added to the existing report.");
    } catch (error) {
      console.error("Evidence contribution failed:", error);
      notify(error.message || "Unable to add evidence. Please try again.");
    } finally {
      setEvidenceLoading(false);
    }
  };
  const nav = (id) => { setSelectedTab(id); go(id); };

  const openReportInGroundTruth = (reportId) => {
    setSelectedReportId(reportId);
    go("GroundTruth AI");
  };

  const openResolutionChallenge = (reportId) => {
    setChallengeParentId(reportId);
    setIssue("");
    setDescription("");
    setPhoto(null);
    go("Capture report");
    notify("Challenge mode: attach new evidence and describe why the issue is not resolved.");
  };

  const openReportDetails = (reportId) => {
    setSelectedReportId(reportId);
    go("Issue details");
  };

  const openReportTracking = (reportId) => {
    setSelectedReportId(reportId);
    go("Reference tracking");
  };

  return <div className="app-shell">
    <div className="device">

      <main className="screen-content">
        {screen !== "Home" && screen !== "Profile" && (
          <button
            type="button"
            className="icon-btn home-shortcut"
            onClick={() => go("Home")}
            aria-label="Go to home"
            title="Go to home"
          >
            <ChevronLeft size={19} />
          </button>
        )}
        {screen === "Splash" && <Splash go={go} />}
        {screen === "Welcome" && (
          <Welcome
            go={go}
            userLocation={userLocation}
            locationDetails={locationDetails}
            locationStatus={locationStatus}
            onLocate={detectUserLocation}
          />
        )}
        {screen === "Language" && <Language language={language} setLanguage={setLanguage} go={go} />}
        {screen === "Login" && <Login name={name} setName={setName} email={email} setEmail={setEmail} phone={phone} setPhone={setPhone} accountMode={accountMode} setAccountMode={setAccountMode} go={go} onSendOtp={handleSendOtp} authLoading={authLoading} />}
        {screen === "Email verification" && (
          <EmailVerification
            email={email}
            emailOtp={emailOtp}
            setEmailOtp={setEmailOtp}
            go={go}
            notify={notify}
            onVerify={handleVerifyEmailOtp}
            onResend={handleResendEmailOtp}
            authLoading={authLoading}
          />
        )}
        {screen === "Home" && (
          <HomeScreen
            go={go}
            language={language}
            name={name}
            reportCount={reportCount}
            notify={notify}
            userLocation={userLocation}
            locationDetails={locationDetails}
            locationStatus={locationStatus}
            onLocate={detectUserLocation}
            weatherData={weatherData}
            weatherStatus={weatherStatus}
            weatherError={weatherError}
            liveReports={liveNearbyReports}
            liveReportsStatus={liveReportsStatus}
            onRefreshReports={() => refreshLiveReports(userLocation)}
            authoMeter={authoMeter}
            unreadNotifications={unreadNotifications}
            onOpenGroundTruth={openReportInGroundTruth}
            onOpenReportDetails={openReportDetails}
          />
        )}
        {screen === "Explore map" && (
          <ExploreMap
            go={go}
            query={query}
            setQuery={setQuery}
            userLocation={userLocation}
            locationStatus={locationStatus}
            locationError={locationError}
            onLocate={detectUserLocation}
            filters={filters}
            toggleFilter={toggleFilter}
            distance={distance}
            setDistance={setDistance}
            intelligenceLayers={intelligenceLayers}
            toggleIntelligenceLayer={toggleIntelligenceLayer}
            liveReports={liveNearbyReports}
            onOpenGroundTruth={openReportInGroundTruth}
          />
        )}
        {screen === "Map filters" && <MapFilters filters={filters} toggleFilter={toggleFilter} distance={distance} setDistance={setDistance} intelligenceLayers={intelligenceLayers} toggleIntelligenceLayer={toggleIntelligenceLayer} go={go} />}
        {screen === "Capture report" && (
          <CaptureReport
            issue={issue}
            setIssue={setIssue}
            description={description}
            setDescription={setDescription}
            photo={photo}
            setPhoto={handlePhotoChange}
            setPhotoSource={setPhotoSource}
            setGalleryLocationConfirmed={setGalleryLocationConfirmed}
            category={category}
            setCategory={handleCategoryChange}
            userLocation={userLocation}
            reportLocation={activeReportLocation}
            locationStatus={locationStatus}
            locationDetails={activeReportLocationDetails}
            locationSource={locationSource}
            onLocate={() => {
              setReportLocation(null);
              setReportLocationDetails(null);
              setLocationSource("gps");
              detectUserLocation();
            }}
            onAdjustLocation={({ lat, lng, details }) => {
              setReportLocation({ lat, lng, accuracy: null });
              setReportLocationDetails(details || null);
              setLocationSource("manual_adjusted");
              notify("Report location updated on map.");
            }}
            onResetLocation={() => {
              setReportLocation(null);
              setReportLocationDetails(null);
              setLocationSource("gps");
              notify("Location reset to live GPS.");
            }}
            go={go}
            notify={notify}
          />
        )}
        {screen === "Review report" && (
          <ReviewReport
            issue={issue}
            description={description}
            photo={photo}
            category={category}
            severity={severity}
            setSeverity={setSeverity}
            userLocation={userLocation}
            reportLocation={activeReportLocation}
            locationDetails={activeReportLocationDetails}
            locationSource={locationSource}
            onAdjustLocation={({ lat, lng, details }) => {
              setReportLocation({ lat, lng, accuracy: null });
              setReportLocationDetails(details || null);
              setLocationSource("manual_adjusted");
              notify("Report location updated on map.");
            }}
            imageCategoryCheck={imageCategoryCheck}
            imageCheckStatus={imageCheckStatus}
            onRetryImageCheck={() => runImmediatePhotoAnalysis()}
            go={go}
            onCheckDuplicates={checkNearbyReports}
            duplicateLoading={duplicateStatus === "loading"}
          />
        )}
        {screen === "Possible duplicate" && <Duplicate go={go} issue={issue} matches={duplicateReports} status={duplicateStatus} error={duplicateError} imageCategoryCheck={imageCategoryCheck} imageCheckStatus={imageCheckStatus} onRetry={checkNearbyReports} onSubmitNew={submitReport} newLoading={submissionLoading} onAddEvidence={submitEvidence} evidenceLoading={evidenceLoading} />}
        {screen === "Report submitted" && (
          <Submitted
            go={go}
            report={submittedReport}
            onOpenGroundTruth={openReportInGroundTruth}
            onOpenDetails={openReportDetails}
          />
        )}
        {screen === "Issue details" && (
          <IssueDetailsScreen
            go={go}
            selectedReportId={selectedReportId}
            fallbackIssueTitle={issue}
            onOpenGroundTruth={openReportInGroundTruth}
            onOpenTracking={openReportTracking}
          />
        )}
        {screen === "GroundTruth AI" && (
          <GroundTruthScreen
            go={go}
            notify={notify}
            userLocation={userLocation}
            selectedReportId={selectedReportId}
            setSelectedReportId={setSelectedReportId}
            onOpenReportDetails={openReportDetails}
            onChallengeResolution={openResolutionChallenge}
          />
        )}
        {screen === "Responsible authority" && <Authority go={go} />}
        {screen === "Public help directory" && (
          <PublicHelpDirectory locationDetails={locationDetails} />
        )}
        {screen === "Complaint handoff" && <Handoff go={go} notify={notify} />}
        {screen === "Reference tracking" && (
          <TrackingScreen
            go={go}
            selectedReportId={selectedReportId}
            onOpenGroundTruth={openReportInGroundTruth}
          />
        )}
        {screen === "Weather & air" && (
          <Weather
            go={go}
            userLocation={userLocation}
            locationDetails={locationDetails}
            weatherData={weatherData}
            weatherStatus={weatherStatus}
            weatherError={weatherError}
            onLocate={detectUserLocation}
            locationStatus={locationStatus}
          />
        )}
        {screen === "AI conversations" && <AskAIConversations go={returnToAskAI} />}
        {screen === "Voice assistant" && (
          <Voice
            go={go}
            query={query}
            setQuery={setQuery}
            language={language}
            setLanguage={setLanguage}
          />
        )}
        {screen === "Civic navigation" && <NavigationScreen go={go} />}
        {screen === "City analytics" && <Analytics go={go} liveReports={liveNearbyReports} authoMeter={authoMeter} />}
        {screen === "Profile" && <Profile go={go} reportCount={reportCount} onLogout={handleLogout} authLoading={authLoading} />}
        {screen === "Report history" && (
          <MyReportsScreen
            go={go}
            onSelectReportDetails={openReportDetails}
            onSelectGroundTruth={openReportInGroundTruth}
            onSelectTracking={openReportTracking}
          />
        )}



        {screen === "Notifications" && (
          <Notifications
            go={go}
            enabled={notifications}
            setEnabled={setNotifications}
            onOpenReportDetails={openReportDetails}
            onClearUnread={() => setUnreadNotifications(0)}
            liveReports={liveNearbyReports}
          />
        )}

        {screen === "Accessibility" && <Accessibility go={go} values={accessibility} setValues={setAccessibility} />}
        {screen === "Privacy & settings" && <Privacy go={go} privacy={privacy} setPrivacy={setPrivacy} />}
        {screen === "Loading" && <Loading go={go} />}
        {screen === "Empty history" && <Empty go={go} />}
        {screen === "Connection error" && <Offline go={go} />}
      </main>
      {!["Splash", "Welcome", "Language", "Login", "OTP verification", "Email verification"].includes(screen) &&
        <BottomNav selected={selectedTab} nav={nav} />}
      {!["Splash", "Welcome", "Language", "Login", "OTP verification", "Email verification", "Capture report", "Review report"].includes(screen) && (
        <button
          type="button"
          className="ask-ai-fab"
          onClick={() => askAiOpen ? closeAskAI() : openAskAI()}
          aria-label={askAiOpen ? "Close Ask AI" : "Open Ask AI"}
          title={askAiOpen ? "Close Ask AI" : "Ask NagrikAI"}
        >
          <Sparkles size={18} />
          <span>Ask AI</span>
        </button>
      )}
      {askAiMounted && (
        <div
          className="ask-ai-popup-backdrop"
          hidden={!askAiOpen}
          aria-hidden={!askAiOpen}
          onClick={closeAskAI}
        >
          <section
            className="ask-ai-popup-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Ask NagrikAI assistant"
            onClick={(event) => event.stopPropagation()}
          >
            <AskAI
              key={askAiSessionKey}
              go={goFromAskAI}
              onClose={closeAskAI}
              query={query}
              setQuery={setQuery}
              language={language}
              setLanguage={setLanguage}
            />
          </section>
        </div>
      )}
      {toast && <div className="toast"><CheckCircle2 size={15} />{toast}</div>}
    </div>
    <aside className="screen-index">
      <div className="index-head"><BrandMark small /><div><b>NagrikAI</b><small>Prototype navigation</small></div></div>
      <p className="index-caption">ALL 31 SCREENS</p>
      <div className="index-grid">{screens.map((s, i) => <button key={s} className={screen === s || (s === "Ask NagrikAI" && askAiOpen) ? "active" : ""} onClick={() => go(s)}><span>{String(i + 1).padStart(2, "0")}</span>{s}</button>)}</div>
      <p className="index-note">Use this panel to preview every designed screen. The bottom navigation and in-screen actions are also connected.</p>
    </aside>
  </div>;
}

function StatusBarTitle({ title, back, right }) {
  return <div className="topbar">{back ? <button className="icon-btn" onClick={back} aria-label="Back"><ArrowLeft size={19} /></button> : <span style={{ width: 34 }} />}<b>{title}</b>{right || <span style={{ width: 34 }} />}</div>;
}
function Button({ children, onClick, secondary = false, disabled = false }) {
  return <button className={`btn ${secondary ? "secondary" : ""}`} onClick={onClick} disabled={disabled}>{children}</button>;
}
function Card({ children, className = "" }) { return <section className={`panel ${className}`}>{children}</section>; }
function Label({ children }) { return <div className="eyebrow">{children}</div>; }
function useCurrentTime() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  return now;
}
function Field({ label, value, onChange, placeholder, type = "text" }) {
  return <label className="field"><span>{label}</span><input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} /></label>;
}
function BottomNav({ selected, nav }) {
  return <nav className="bottom-nav">{navItems.map(({ id, label, icon: Icon }) => <button key={id} className={`${selected === id ? "selected" : ""} ${id === "Capture report" ? "report-nav" : ""}`} onClick={() => nav(id)}><Icon size={17} /><small>{label}</small></button>)}</nav>;
}
function Splash({ go }) {
  return <div className="center-page splash"><BrandMark /><h1>NagrikAI</h1><p>Your City. Your Voice.<br />Your Intelligence.</p><div className="micro-line">GREATER NOIDA&nbsp; / &nbsp;CIVIC INTELLIGENCE</div><div className="bottom-action"><Button onClick={() => go("Welcome")}>Get started</Button></div></div>;
}
function Welcome({
  go,
  userLocation,
  locationDetails,
  locationStatus,
  onLocate
}) {
  const now = useCurrentTime();


  const dateText = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(now);

  const timeText = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });

  const placeName = locationDetails
    ? [
      locationDetails.locality,
      locationDetails.city,
      locationDetails.state
    ].filter((value, index, array) =>
      value && array.indexOf(value) === index
    ).join(", ")
    : userLocation
      ? "Resolving your location..."
      : "Location not detected";

  const coordinates = userLocation
    ? `${Math.abs(userLocation.lat).toFixed(4)}° ${userLocation.lat >= 0 ? "N" : "S"} · ${Math.abs(userLocation.lng).toFixed(4)}° ${userLocation.lng >= 0 ? "E" : "W"}`
    : "Enable location to personalise your experience";

  return (
    <div className="page">
      <Label>YOUR CITY, DECODED.</Label>

      <div className="city-hero">
        <div className="tiny-coord">{coordinates}</div>

        <BrandMark />

        <b>{placeName.toUpperCase()}</b>

        <div className="stat-row">
          <span>{dateText}</span>
          <span>{timeText}</span>
        </div>
      </div>
      {!userLocation && (
        <Button
          secondary
          onClick={onLocate}
          disabled={locationStatus === "loading"}
        >
          {locationStatus === "loading"
            ? "Detecting location..."
            : "Detect my location"}
        </Button>
      )}

      <h1>A smarter city starts<br />with you.</h1>

      <p className="muted">
        Spot what matters. Report with proof.<br />
        Let civic intelligence handle the noise.
      </p>

      <Card>
        <p>01 &nbsp; See beyond the traffic</p>
        <p>02 &nbsp; Turn evidence into action</p>
        <p>03 &nbsp; Know what changed &mdash; and what didn't</p>
      </Card>

      <div className="bottom-action">
        <Button onClick={() => go("Language")}>Continue</Button>
      </div>
    </div>
  );
}
function Language({ language, setLanguage, go }) {
  return (
    <div className="page">
      <StatusBarTitle title="Choose your language" back={() => go("Welcome")} />
      <Label>01 / 03 &nbsp; PERSONALISE</Label>
      <h1>Your city.<br />Your language.</h1>
      <p className="muted">
        Choose how NagrikAI speaks to you. You can change this anytime.
      </p>

      {["English", "Hindi"].map(v => (
        <button
          className={`choice ${language === v ? "chosen" : ""}`}
          onClick={() => setLanguage(v)}
          key={v}
        >
          <span>{v === "Hindi" ? "\u0939\u093F\u0928\u094D\u0926\u0940" : "English"}</span>
          <small>{language === v ? "Selected language" : "\u092D\u093E\u0937\u093E \u091A\u0941\u0928\u0947\u0902"}</small>
          {language === v && <Check size={17} />}
        </button>
      ))}

      <p className="hint">
        All conversations support both English and Hindi, including voice input.
      </p>

      <div className="bottom-action">
        <Button onClick={() => go("Login")}>
          Continue in {language === "Hindi" ? "\u0939\u093F\u0928\u094D\u0926\u0940" : "English"}
        </Button>
      </div>
    </div>
  );
} function Login({
  name, setName, email, setEmail, phone, setPhone,
  accountMode, setAccountMode, go, onSendOtp, authLoading
}) {
  const isNewAccount = accountMode === "new";

  const chooseMode = (mode) => {
    setAccountMode(mode);
    setName("");
    setPhone("");
  };

  return (
    <div className="page">
      <StatusBarTitle title="Welcome to NagrikAI" back={() => go("Language")} />
      <Label>02 / 03 &nbsp; SECURE SIGN-IN</Label>

      <h1>
        {isNewAccount
          ? <>Your voice.<br />Your identity.</>
          : <>Welcome back.<br />Your city awaits.</>}
      </h1>

      <p className="muted">
        {isNewAccount
          ? "Create a new citizen account to start your civic journey."
          : "Sign in to access your existing citizen profile and reports."}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: "20px 0" }}>
        <button
          type="button"
          className={`choice ${!isNewAccount ? "chosen" : ""}`}
          onClick={() => chooseMode("existing")}
        >
          <span>Existing user</span>
          <small>Sign in</small>
        </button>

        <button
          type="button"
          className={`choice ${isNewAccount ? "chosen" : ""}`}
          onClick={() => chooseMode("new")}
        >
          <span>New account</span>
          <small>Register</small>
        </button>
      </div>

      {isNewAccount && (
        <>
          <Field
            label="FULL NAME"
            value={name}
            onChange={setName}
            placeholder="Enter your full name"
          />

          <Field
            label="MOBILE NUMBER"
            value={phone}
            onChange={value => setPhone(value.replace(/\D/g, "").slice(0, 10))}
            placeholder="Enter 10-digit mobile number"
          />
        </>
      )}

      <Field
        label="EMAIL ADDRESS"
        type="email"
        value={email}
        onChange={setEmail}
        placeholder="Enter your email address"
      />

      <Button
        onClick={onSendOtp}
        disabled={
          authLoading ||
          !email.trim() ||
          (isNewAccount && (!name.trim() || phone.length !== 10))
        }
      >
        {authLoading
          ? "Sending..."
          : isNewAccount
            ? "Create account & send OTP"
            : "Send login OTP"}
      </Button>

      <Card>
        <b>{isNewAccount ? "A fresh start." : "Your data stays yours."}</b>
        <p className="muted">
          {isNewAccount
            ? "Your new account starts with its own profile and independent civic history."
            : "Your verified email connects you to your saved profile, reports and AI conversations."}
        </p>
      </Card>

      <p className="hint">
        By continuing, you accept the Terms of Service and Privacy Policy.
      </p>
    </div>
  );
} function OTP({ phone, otp, setOtp, go, notify, onVerify, authLoading }) {

  const handleOtpChange = (event, index) => {
    const entered = event.target.value.replace(/\D/g, "");
    const digits = entered.slice(0, 6 - index);

    const next = [...otp];

    if (!digits) {
      next[index] = "";
      setOtp(next);
      return;
    }

    digits.split("").forEach((digit, offset) => {
      next[index + offset] = digit;
    });

    setOtp(next);

    const inputs = event.currentTarget.parentElement.querySelectorAll("input");
    inputs[Math.min(index + digits.length, 5)]?.focus();
  };

  const handleOtpKeyDown = (event, index) => {
    const inputs = event.currentTarget.parentElement.querySelectorAll("input");

    if (event.key === "Backspace" && !otp[index] && index > 0) {
      event.preventDefault();

      const next = [...otp];
      next[index - 1] = "";
      setOtp(next);

      inputs[index - 1]?.focus();
    }

    if (event.key === "ArrowLeft" && index > 0) {
      inputs[index - 1]?.focus();
    }

    if (event.key === "ArrowRight" && index < 5) {
      inputs[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (event) => {
    event.preventDefault();

    const pasted = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    if (!pasted) return;

    const next = Array.from(
      { length: 6 },
      (_, index) => pasted[index] || ""
    );

    setOtp(next);

    const inputs = event.currentTarget.parentElement.querySelectorAll("input");
    inputs[Math.min(pasted.length, 5)]?.focus();
  };

  return (
    <div className="page">

      <StatusBarTitle
        title="Verify your number"
        back={() => go("Login")}
      />

      <Label>03 / 03 &nbsp; VERIFY</Label>

      <h1>Check your messages.</h1>

      <p className="muted">
        Enter the 6-digit code sent to
        <br />
        +91-{phone}
      </p>

      <div className="otp-row">

        {otp.map((value, index) => (
          <input
            key={index}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            autoFocus={index === 0}
            maxLength={1}
            value={value}
            aria-label={`OTP digit ${index + 1}`}
            onChange={(event) => handleOtpChange(event, index)}
            onKeyDown={(event) => handleOtpKeyDown(event, index)}
            onPaste={handleOtpPaste}
          />
        ))}

      </div>

      <Button
        onClick={onVerify}
        disabled={authLoading || otp.join("").length !== 6}
      >
        {authLoading ? "Verifying..." : "Verify & enter city"}
      </Button>

      <Button
        secondary
        onClick={() => notify("Please request a new verification code.")}
      >
        Resend code
      </Button>

      <Card>
        <b>A little security. A lot of trust.</b>
        <p className="muted">
          Your reports stay connected to you.
          Your identity stays yours.
        </p>
      </Card>

    </div>
  );
}
function EmailVerification({ email, emailOtp, setEmailOtp, go, notify, onVerify, authLoading }) {
  const handleOtpChange = (event, index) => {
    const entered = event.target.value.replace(/\D/g, "");
    const digits = entered.slice(0, 6 - index);
    const next = [...emailOtp];

    if (!digits) {
      next[index] = "";
      setEmailOtp(next);
      return;
    }

    digits.split("").forEach((digit, offset) => {
      next[index + offset] = digit;
    });

    setEmailOtp(next);
    const inputs = event.currentTarget.parentElement.querySelectorAll("input");
    inputs[Math.min(index + digits.length, 5)]?.focus();
  };

  const handleOtpKeyDown = (event, index) => {
    const inputs = event.currentTarget.parentElement.querySelectorAll("input");

    if (event.key === "Backspace" && !emailOtp[index] && index > 0) {
      event.preventDefault();
      const next = [...emailOtp];
      next[index - 1] = "";
      setEmailOtp(next);
      inputs[index - 1]?.focus();
    }

    if (event.key === "ArrowLeft" && index > 0) inputs[index - 1]?.focus();
    if (event.key === "ArrowRight" && index < 5) inputs[index + 1]?.focus();
  };

  const handleOtpPaste = (event) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;

    setEmailOtp(Array.from({ length: 6 }, (_, index) => pasted[index] || ""));
    const inputs = event.currentTarget.parentElement.querySelectorAll("input");
    inputs[Math.min(pasted.length, 5)]?.focus();
  };

  return (
    <div className="page">
      <StatusBarTitle title="Verify your email" back={() => go("Login")} />
      <Label>EMAIL VERIFICATION</Label>
      <h1>One last check.</h1>
      <p className="muted">
        Enter the 6-digit verification code sent to
        <br />
        {email}
      </p>

      <div className="otp-row">
        {emailOtp.map((value, index) => (
          <input
            key={index}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            autoFocus={index === 0}
            maxLength={1}
            value={value}
            aria-label={`Email OTP digit ${index + 1}`}
            onChange={(event) => handleOtpChange(event, index)}
            onKeyDown={(event) => handleOtpKeyDown(event, index)}
            onPaste={handleOtpPaste}
          />
        ))}
      </div>

      <Button onClick={onVerify} disabled={authLoading || emailOtp.join("").length !== 6}>
        {authLoading ? "Verifying..." : "Verify email & enter city"}
      </Button>

      <Card>
        <b>Your account, securely connected.</b>
        <p className="muted">Your email verification securely connects you to your NagrikAI citizen profile.</p>
      </Card>
    </div>
  );
}
function WeatherVisual({ code, temperature, isDay = 1, size = 26 }) {
  let Icon = isDay ? CloudSun : CloudMoon;
  let color = isDay ? "#70C8FF" : "#9BB4CE";
  let animation = "weather-float";

  if (code === 0) {
    Icon = isDay ? Sun : Moon;
    color = isDay ? (temperature >= 30 ? "#FFB547" : "#FFD34E") : "#E8D890";
    animation = "weather-pulse";
  } else if ([1, 2].includes(code)) {
    Icon = isDay ? CloudSun : CloudMoon;
    color = isDay ? "#70C8FF" : "#9BB4CE";
  } else if (code === 3) {
    Icon = Cloud;
    color = "#A9C9E8";
  } else if ([45, 48].includes(code)) {
    Icon = CloudFog;
    color = "#BACBD8";
    animation = "weather-pulse";
  } else if ([51, 53, 55, 56, 57].includes(code)) {
    Icon = CloudDrizzle;
    color = "#75C8FF";
    animation = "weather-rain";
  } else if ([61, 63, 65, 80, 81, 82].includes(code)) {
    Icon = CloudRain;
    color = "#55B7FF";
    animation = "weather-rain";
  } else if ([71, 73, 75, 77, 85, 86].includes(code)) {
    Icon = CloudSnow;
    color = "#B9E8FF";
  } else if ([95, 96, 99].includes(code)) {
    Icon = CloudLightning;
    color = "#C4A5FF";
    animation = "weather-pulse";
  }

  if (temperature <= 10 && code < 45) {
    color = "#8CDFFF";
  }

  return (
    <Icon
      size={size}
      strokeWidth={1.8}
      className={`weather-visual ${animation}`}
      style={{
        color,
        filter: `drop-shadow(0 0 8px ${color}70)`
      }}
    />
  );
}
function HomeScreen({
  go,
  language,
  name,
  reportCount,
  notify,
  userLocation,
  locationDetails,
  locationStatus,
  onLocate,
  weatherData,
  weatherStatus,
  weatherError,
  liveReports = [],
  liveReportsStatus = "idle",
  onRefreshReports,
  authoMeter = null,
  unreadNotifications = 0,
  onOpenGroundTruth,
  onOpenReportDetails
}) {
  const now = useCurrentTime();

  const placeName = locationDetails
    ? [
      locationDetails.locality,
      locationDetails.city,
      locationDetails.state
    ].filter((value, index, array) =>
      value && array.indexOf(value) === index
    ).join(", ")
    : userLocation
      ? "Resolving your location..."
      : "Location not detected";

  const currentWeather = weatherData?.current;
  const dailyWeather = weatherData?.daily;
  const hourlyWeather = weatherData?.hourly;
  const aqiResult = calculateCpcbAqi(weatherData?.air_quality);
  const aqiVal = aqiResult?.value ?? null;
  const aqiInfo = getAqiDetails(aqiVal);
  const needsVerificationCount = liveReports.filter(r =>
    ["awaiting_verification", "in_review", "conflicting", "insufficient_evidence"].includes(r.community_status)
  ).length;
  const corroboratedCount = liveReports.filter(r => r.community_status === "corroborated").length;
  const cityHealthScore = liveReports.length > 0
    ? Math.max(40, Math.min(96, Math.round(78 + corroboratedCount * 3 - needsVerificationCount * 2)))
    : null;

  const weatherLabels = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Fog",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Heavy drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Snow",
    80: "Rain showers",
    81: "Rain showers",
    82: "Heavy rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm",
    99: "Heavy thunderstorm"
  };

  const conditionText = currentWeather
    ? weatherLabels[currentWeather.weather_code] || "Weather conditions"
    : weatherStatus === "loading"
      ? "Loading weather..."
      : weatherStatus === "error"
        ? "Weather unavailable"
        : "Waiting for weather data";

  const hourlyStart = hourlyWeather?.time && currentWeather
    ? Math.max(
      0,
      hourlyWeather.time.findIndex(t => t >= currentWeather.time)
    )
    : 0;

  const upcomingHours = hourlyWeather?.time
    ? Array.from({ length: 4 }, (_, i) => hourlyStart + i)
      .filter(i => i < hourlyWeather.time.length)
    : [];

  return (
    <div className="page home-sky">
      <div className="wsky-anchor">
        <WeatherSky
          weather={
            currentWeather && dailyWeather
              ? {
                code: currentWeather.weather_code,
                isDay: currentWeather.is_day,
                time: currentWeather.time,
                sunrise: dailyWeather.sunrise[0],
                sunset: dailyWeather.sunset[0]
              }
              : null
          }
        />
      </div>

      <div className="home-heading">
        <div>
          <h2>
            {language === "Hindi"
              ? `\u0928\u092E\u0938\u094D\u0924\u0947, ${name?.trim() || "\u0928\u093E\u0917\u0930\u093F\u0915"}`
              : `Hello, ${name?.trim() || "Citizen"}`}
          </h2>

          <p>
            {language === "Hindi" ? "\u0906\u092A \u092F\u0939\u093E\u0901 \u0939\u0948\u0902" : "You're at"}
          </p>

          <h3>{placeName}</h3>
        </div>

        <button
          className="icon-btn"
          onClick={() => go("Notifications")}
        >
          <span style={{ position: "relative", display: "inline-flex" }}>
            <Bell size={18} />
            {unreadNotifications > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: -2,
                  right: -2,
                  width: 8,
                  height: 8,
                  borderRadius: "999px",
                  background: "#ff4d6d",
                }}
              />
            )}
          </span>
        </button>
      </div>

      {!userLocation && (
        <Button
          secondary
          onClick={onLocate}
          disabled={locationStatus === "loading"}
        >
          {locationStatus === "loading"
            ? "Detecting location..."
            : "Detect my location"}
        </Button>
      )}

      <Card className="weather-card">
        <div>
          <strong>
            {currentWeather
              ? `${Math.round(currentWeather.temperature_2m)}°C`
              : weatherStatus === "loading" ? "..." : "—"}
          </strong>

          {currentWeather && (
            <WeatherVisual
              code={currentWeather.weather_code}
              temperature={currentWeather.temperature_2m}
              isDay={currentWeather.is_day}
              size={36}
            />
          )}

          <span>{conditionText}</span>
        </div>

        <small>
          {currentWeather
            ? `Feels like ${Math.round(currentWeather.apparent_temperature)}°C`
            : weatherError || "Waiting for your local weather forecast."}
        </small>

        {currentWeather && dailyWeather && (
          <p>
            H {Math.round(dailyWeather.temperature_2m_max[0])}°C
            {" / "}
            L {Math.round(dailyWeather.temperature_2m_min[0])}°C
          </p>
        )}

        {currentWeather && (
          <p className="muted">
            Humidity: {currentWeather.relative_humidity_2m}%
            {" • "}
            Wind: {currentWeather.wind_speed_10m} km/h
          </p>
        )}

        <p className="muted aqi-line" style={aqiVal !== null ? { color: aqiInfo.color } : undefined}>
          {aqiVal !== null
            ? `AIR QUALITY • ${aqiVal} (${aqiInfo.label}) · Model estimate`
            : "AIR QUALITY • Calculating local CPCB estimate..."}
        </p>

        {weatherStatus === "error" && (
          <p className="amber">{weatherError}</p>
        )}

        <button
          className="forecast-link"
          onClick={() => go("Weather & air")}
        >
          View complete forecast <ChevronRight size={15} />
        </button>
      </Card>
      {currentWeather && upcomingHours.length > 0 && (
        <>
          <Label>UPCOMING HOURLY FORECAST</Label>

          <div className="forecast">
            {upcomingHours.map(index => (
              <div key={hourlyWeather.time[index]}>
                <small>
                  {index === hourlyStart
                    ? "NOW"
                    : (() => {
                      const v = hourlyWeather.time[index];
                      const [datePart, timePart] = v.split("T");
                      const [yr, mo, dy] = datePart.split("-").map(Number);
                      const [hr, mn] = (timePart || "00:00").split(":").map(Number);
                      return new Date(yr, mo - 1, dy, hr, mn || 0).toLocaleTimeString([], {
                        hour: "numeric"
                      });
                    })()}
                </small>

                <WeatherVisual
                  code={hourlyWeather.weather_code[index]}
                  temperature={hourlyWeather.temperature_2m[index]}
                  isDay={hourlyWeather.is_day?.[index] ?? currentWeather?.is_day}
                  size={23}
                />

                <b>
                  {Math.round(hourlyWeather.temperature_2m[index])}°C
                </b>

                <small>
                  {hourlyWeather.precipitation_probability?.[index] ?? "—"}%
                  rain
                </small>
              </div>
            ))}
          </div>
        </>
      )}

      <Card className="insight unified-gt-card">
        <div className="split">
          <b>GROUNDTRUTH VERIFICATION HUB</b>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span className="gt-pill green">
              {needsVerificationCount} need review
            </span>
            {onRefreshReports && (
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={onRefreshReports}
                title="Refresh live reports"
                aria-label="Refresh live reports"
              >
                <RefreshCw size={13} className={liveReportsStatus === "loading" ? "spin" : ""} />
              </button>
            )}
          </div>
        </div>
        <p>
          Help verify nearby civic reports on the ground. AI analysis stays advisory; community votes corroborate reality.
        </p>
        <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
          <Button onClick={() => go("GroundTruth AI")}>
            Open GroundTruth AI
          </Button>
          <Button secondary onClick={() => go("Report history")}>
            My Reports ({reportCount})
          </Button>
        </div>

        <div className="unified-reports-divider">
          <div className="split" style={{ marginBottom: "8px" }}>
            <span className="unified-reports-label">NEAR YOU · LIVE CIVIC REPORTS</span>
            <span className="muted" style={{ fontSize: "10px", fontWeight: 600 }}>
              {liveReports.length > 0 ? `${liveReports.length} nearby` : "0 nearby"}
            </span>
          </div>

          {liveReports.length === 0 ? (
            <div className="unified-report-item">
              <b>{liveReportsStatus === "loading" ? "Loading nearby civic reports..." : "No live reports near you yet"}</b>
              <small className="muted" style={{ display: "block", marginTop: "3px" }}>
                Submitted reports within 25 km will appear here for community verification.
              </small>
            </div>
          ) : (
            <div className="unified-reports-list">
              {liveReports.slice(0, 3).map(rep => {
                const cMeta = getCommunityStatusMeta(rep);
                return (
                  <div key={rep.id} className="unified-report-item">
                    <div className="split">
                      <b>#GN-{rep.report_number} · {rep.category}</b>
                      <span className={`gt-pill ${cMeta.tone}`}>{cMeta.label}</span>
                    </div>
                    <p style={{ margin: "4px 0", fontSize: "12px", fontWeight: 600, color: "#141923" }}>
                      {rep.title}
                    </p>
                    <small className="muted" style={{ display: "block", fontSize: "10px" }}>
                      {rep.locality || formatCoordinates(rep.latitude, rep.longitude)}
                      {Number.isFinite(Number(rep.distance_m)) ? ` • ${formatDistanceLabel(rep.distance_m)}` : ""}
                      {" • "}{rep.confirm_count || 0} confirmed
                    </small>
                    <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{ flex: 1, margin: 0, height: "32px", fontSize: "11px" }}
                        onClick={() => onOpenGroundTruth(rep.id)}
                      >
                        Verify in GroundTruth
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{ flex: 1, margin: 0, height: "32px", fontSize: "11px" }}
                        onClick={() => onOpenReportDetails(rep.id)}
                      >
                        Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="split">
          <b>CITY HEALTH INDEX</b>
          <span className="muted">
            {liveReports.length > 0 ? `${liveReports.length} nearby reports` : "Awaiting live reports"}
          </span>
        </div>

        <strong className="score">
          {cityHealthScore !== null ? `${cityHealthScore} / 100` : "—"}
        </strong>

        <small className="muted">
          Calculated from live civic reports and community corroboration in your area.
        </small>
        <div style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px solid #e6eaf0" }}>
          <div className="split">
            <b>AUTHO-METER · AUTHORITY TRUST</b>
            <span className="gt-pill green">
              {authoMeter?.authority_trust_pct ?? 78}%
            </span>
          </div>
          <div className="progress" style={{ marginTop: "6px" }}>
            <i style={{ width: `${authoMeter?.authority_trust_pct ?? 78}%` }} />
          </div>
          <small className="muted">
            {authoMeter
              ? `${authoMeter.resolved_on_time_count || 0} resolved on time · ${authoMeter.resolved_late_count || 0} delayed`
              : "Rises when civic issues are resolved within SLA."}
          </small>
        </div>
        <small style={{ display: "none" }}>
        </small>
      </Card>

      <HeadlinesCarousel
        language={language}
        locationDetails={locationDetails}
        userName={name}
        notify={notify}
      />

    </div>
  );
}

function RouteViewport({ routeCoordinates }) {
  const map = useMap();

  useEffect(() => {
    if (routeCoordinates.length > 1) {
      map.fitBounds(routeCoordinates, {
        padding: [40, 40]
      });
    }
  }, [map, routeCoordinates]);

  return null;
}

function decodeValhallaShape(encoded, precision = 6) {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const coordinates = [];
  const factor = Math.pow(10, precision);

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lat += (result & 1) ? ~(result >> 1) : (result >> 1);

    result = 0;
    shift = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lng += (result & 1) ? ~(result >> 1) : (result >> 1);

    coordinates.push([lat / factor, lng / factor]);
  }

  return coordinates;
}

function ExploreMap({
  go,
  query,
  setQuery,
  userLocation,
  locationStatus,
  locationError,
  onLocate,
  filters = [],
  toggleFilter = () => { },
  distance = "2 km",
  setDistance = () => { },
  intelligenceLayers = [],
  toggleIntelligenceLayer = () => { },
  liveReports = [],
  onOpenGroundTruth = () => { }
}) {
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const position = userLocation
    ? [userLocation.lat, userLocation.lng]
    : null;

  const distanceLimitKm = useMemo(() => {
    switch (distance) {
      case "500 m": return 0.5;
      case "2 km": return 2.0;
      case "5 km": return 5.0;
      case "City": default: return 30.0;
    }
  }, [distance]);

  const radiusMeters = useMemo(() => {
    return distanceLimitKm * 1000;
  }, [distanceLimitKm]);

  const mapCategoryFromReport = (cat) => {
    if (cat === "Roads") return "Potholes & damaged roads";
    if (cat === "Water") return "Waterlogging";
    if (cat === "Waste") return "Waste & sanitation";
    if (cat === "Street lighting") return "Street lighting";
    return "Other";
  };

  const allIssues = useMemo(() => {
    if (!position) return [];
    return liveReports
      .filter(r => Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude)))
      .map(r => {
        const distMeters = Number.isFinite(Number(r.distance_m))
          ? Number(r.distance_m)
          : haversineMeters(position[0], position[1], Number(r.latitude), Number(r.longitude));
        return {
          id: r.id,
          reportNumber: r.report_number,
          lat: Number(r.latitude),
          lng: Number(r.longitude),
          category: mapCategoryFromReport(r.category),
          rawCategory: r.category,
          label: r.title,
          severity: r.severity || "Medium",
          confirmed: Number(r.confirm_count || 0),
          disputed: Number(r.dispute_count || 0),
          communityStatus: r.community_status,
          dist: Number.isFinite(distMeters) ? Number((distMeters / 1000).toFixed(2)) : 0
        };
      });
  }, [position, liveReports]);

  const visibleIssues = useMemo(() => {
    return allIssues.filter(issue => {
      const categoryMatch = filters.length === 0 || filters.includes(issue.category);
      const distanceMatch = issue.dist <= distanceLimitKm;
      return categoryMatch && distanceMatch;
    });
  }, [allIssues, filters, distanceLimitKm]);


  const [destination, setDestination] = useState("");
  const [startLocation, setStartLocation] = useState("");
  const [selectedStart, setSelectedStart] = useState(null);
  const [startSuggestions, setStartSuggestions] = useState([]);
  const [startSuggestionsLoading, setStartSuggestionsLoading] = useState(false);
  const [useCurrentLocation, setUseCurrentLocation] = useState(true);
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const routeCoordinatesRef = useRef(routeCoordinates);

  useEffect(() => {
    routeCoordinatesRef.current = routeCoordinates;
  }, [routeCoordinates]);
  const [travelMode, setTravelMode] = useState("drive");
  const [destinationPoint, setDestinationPoint] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [routeOptions, setRouteOptions] = useState([]);
  const routeOptionsRef = useRef(routeOptions);

  useEffect(() => {
    routeOptionsRef.current = routeOptions;
  }, [routeOptions]);
  const [journeyActive, setJourneyActive] = useState(false);
  const [arrivalReached, setArrivalReached] = useState(false);
  const arrivalReachedRef = useRef(false);
  const [movedPastDestination, setMovedPastDestination] = useState(false);
  const [movedDistanceAway, setMovedDistanceAway] = useState(0);
  const lastSpokenMovedPastRef = useRef(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [livePosition, setLivePosition] = useState(position);

  useEffect(() => {
    if (!journeyActive) {
      setLivePosition(
        userLocation
          ? [userLocation.lat, userLocation.lng]
          : null
      );
    }
  }, [userLocation?.lat, userLocation?.lng, journeyActive]);

  const [currentManeuver, setCurrentManeuver] = useState(0);
  const [remainingDistance, setRemainingDistance] = useState(null);
  const [remainingTime, setRemainingTime] = useState(null);
  const watchIdRef = useRef(null);
  const lastSpokenManeuverRef = useRef(-1);
  const rerouteInProgressRef = useRef(false);
  const lastRerouteAtRef = useRef(0);
  const arrivalConfirmationsRef = useRef(0);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");

  // Path cleaning: split into traversed (dimmed/cleared) and remaining (vibrant ahead)
  const { traversedRoute, remainingRoute } = useMemo(() => {
    if (!routeCoordinates || routeCoordinates.length < 2) {
      return { traversedRoute: [], remainingRoute: routeCoordinates || [] };
    }
    if (!journeyActive && !arrivalReached) {
      return { traversedRoute: [], remainingRoute: routeCoordinates };
    }
    const currentPos = livePosition || (userLocation ? [userLocation.lat, userLocation.lng] : null);
    if (!currentPos) {
      return { traversedRoute: [], remainingRoute: routeCoordinates };
    }

    let nearestIdx = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < routeCoordinates.length; i++) {
      const d = haversineMeters(currentPos[0], currentPos[1], routeCoordinates[i][0], routeCoordinates[i][1]);
      if (d < nearestDist) {
        nearestDist = d;
        nearestIdx = i;
      }
    }

    const traversed = routeCoordinates.slice(0, nearestIdx);
    const remaining = [currentPos, ...routeCoordinates.slice(nearestIdx)];
    return { traversedRoute: traversed, remainingRoute: remaining };
  }, [routeCoordinates, livePosition, userLocation, journeyActive, arrivalReached]);

  // Voice navigation engine
  const speakInstruction = (text) => {
    if (!voiceEnabled || !("speechSynthesis" in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find(v => v.lang.includes("en-IN") || v.lang.includes("hi-IN") || v.lang.includes("en-GB") || v.lang.includes("en-US"));
      if (preferred) utterance.voice = preferred;
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("TTS failed:", e);
    }
  };

  const [destinationSuggestions, setDestinationSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [selectedDestination, setSelectedDestination] = useState(null);

  useEffect(() => {
    const searchText = destination.trim();

    if (searchText.length < 2 || selectedDestination) {
      setDestinationSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setSuggestionsLoading(true);

      try {
        const params = new URLSearchParams({
          q: searchText,
          limit: "10",
          lang: "en"
        });

        const refLat = userLocation?.lat ?? 28.4744;
        const refLng = userLocation?.lng ?? 77.5040;
        params.set("lat", String(refLat));
        params.set("lon", String(refLng));
        params.set("zoom", "14");

        const response = await fetch(
          `https://photon.komoot.io/api/?${params.toString()}`,
          { signal: controller.signal }
        );

        let items = [];

        if (response.ok) {
          const data = await response.json();
          items = (data.features || []).map(feature => {
            const [lng, lat] = feature.geometry.coordinates;
            const p = feature.properties;

            const primary = p.name || p.street || "Location";
            const secondary = [
              p.street && p.name !== p.street ? p.street : null,
              p.district || p.suburb,
              p.city,
              p.state
            ].filter(Boolean).filter((value, index, arr) => arr.indexOf(value) === index).join(", ");

            const label = secondary ? `${primary}, ${secondary}` : primary;
            const distM = haversineMeters(refLat, refLng, lat, lng);

            return {
              label,
              sublabel: secondary,
              lat,
              lng,
              distance: distM / 1000
            };
          });
        }

        // If Photon returns 0 or 1 item, try Nominatim fallback
        if (items.length < 2 && !controller.signal.aborted) {
          try {
            const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(searchText)}&limit=8&lat=${refLat}&lon=${refLng}`;
            const nomRes = await fetch(nomUrl, { signal: controller.signal });
            if (nomRes.ok) {
              const nomData = await nomRes.json();
              const nomItems = nomData.map(item => {
                const lat = Number(item.lat);
                const lng = Number(item.lon);
                const distM = haversineMeters(refLat, refLng, lat, lng);
                return {
                  label: item.display_name,
                  sublabel: "",
                  lat,
                  lng,
                  distance: distM / 1000
                };
              });
              items = [...items, ...nomItems.filter(ni => !items.some(it => Math.abs(it.lat - ni.lat) < 0.001 && Math.abs(it.lng - ni.lng) < 0.001))];
            }
          } catch (_) { }
        }

        // Sort in accordance with how near they are (ascending distance)
        items.sort((a, b) => a.distance - b.distance);

        setDestinationSuggestions(items);
      } catch (error) {
        if (error.name !== "AbortError") {
          setDestinationSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSuggestionsLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [destination, userLocation, selectedDestination]);

  useEffect(() => {
    const searchText = startLocation.trim();

    if (
      searchText.length < 2 ||
      selectedStart ||
      useCurrentLocation
    ) {
      setStartSuggestions([]);
      setStartSuggestionsLoading(false);
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setStartSuggestionsLoading(true);

      try {
        const params = new URLSearchParams({
          q: searchText,
          limit: "10",
          lang: "en"
        });

        const refLat = userLocation?.lat ?? 28.4744;
        const refLng = userLocation?.lng ?? 77.5040;
        params.set("lat", String(refLat));
        params.set("lon", String(refLng));
        params.set("zoom", "14");

        const response = await fetch(
          `https://photon.komoot.io/api/?${params.toString()}`,
          { signal: controller.signal }
        );

        let items = [];

        if (response.ok) {
          const data = await response.json();
          items = (data.features || []).map(feature => {
            const [lng, lat] = feature.geometry.coordinates;
            const p = feature.properties;

            const primary = p.name || p.street || "Location";
            const secondary = [
              p.street && p.name !== p.street ? p.street : null,
              p.district || p.suburb,
              p.city,
              p.state
            ].filter(Boolean).filter((value, index, arr) => arr.indexOf(value) === index).join(", ");

            const label = secondary ? `${primary}, ${secondary}` : primary;
            const distM = haversineMeters(refLat, refLng, lat, lng);

            return {
              label,
              sublabel: secondary,
              lat,
              lng,
              distance: distM / 1000
            };
          });
        }

        if (items.length < 2 && !controller.signal.aborted) {
          try {
            const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(searchText)}&limit=8&lat=${refLat}&lon=${refLng}`;
            const nomRes = await fetch(nomUrl, { signal: controller.signal });
            if (nomRes.ok) {
              const nomData = await nomRes.json();
              const nomItems = nomData.map(item => {
                const lat = Number(item.lat);
                const lng = Number(item.lon);
                const distM = haversineMeters(refLat, refLng, lat, lng);
                return {
                  label: item.display_name,
                  sublabel: "",
                  lat,
                  lng,
                  distance: distM / 1000
                };
              });
              items = [...items, ...nomItems.filter(ni => !items.some(it => Math.abs(it.lat - ni.lat) < 0.001 && Math.abs(it.lng - ni.lng) < 0.001))];
            }
          } catch (_) { }
        }

        items.sort((a, b) => a.distance - b.distance);
        setStartSuggestions(items);

      } catch (error) {
        if (error.name !== "AbortError") {
          setStartSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setStartSuggestionsLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [startLocation, userLocation, selectedStart, useCurrentLocation]);

  const findRoute = async () => {
    if (useCurrentLocation && !userLocation) {
      setRouteError("Please detect your current location first.");
      return;
    }

    if (!useCurrentLocation && !selectedStart) {
      setRouteError("Please search and select a starting location.");
      return;
    }

    if (!destination.trim()) {
      setRouteError("Enter a destination.");
      return;
    }

    setRouteLoading(true);
    setRouteError("");
    setRouteCoordinates([]);
    setDestinationPoint(null);
    setRouteInfo(null);
    setRouteOptions([]);

    try {
      let endLat;
      let endLng;
      let destinationLabel;

      if (selectedDestination) {
        endLat = selectedDestination.lat;
        endLng = selectedDestination.lng;
        destinationLabel = selectedDestination.label;
      } else {
        const searchUrl =
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(destination.trim())}`;

        const searchResponse = await fetch(searchUrl);

        if (!searchResponse.ok) {
          throw new Error("Destination search is temporarily unavailable.");
        }

        const places = await searchResponse.json();

        if (!places.length) {
          throw new Error("Destination not found. Select a suggestion or try another address.");
        }

        endLat = Number(places[0].lat);
        endLng = Number(places[0].lon);
        destinationLabel = places[0].display_name;
      }

      const startLat = useCurrentLocation
        ? userLocation.lat
        : selectedStart.lat;

      const startLng = useCurrentLocation
        ? userLocation.lng
        : selectedStart.lng;

      const modes = [
        { id: "drive", costing: "auto", label: "Car" },
        { id: "bike", costing: "motor_scooter", label: "Two-wheeler" },
        { id: "walk", costing: "pedestrian", label: "Walking" }
      ];

      const options = await Promise.all(
        modes.map(async (mode) => {
          return await fetchRouteData(startLat, startLng, endLat, endLng, mode, destinationLabel);
        })
      );

      setRouteOptions(options);

      const defaultRoute = options.find(
        (option) => option.id === "drive"
      ) || options[0];

      setTravelMode(defaultRoute.id);
      setRouteCoordinates(defaultRoute.coordinates);
      setDestinationPoint([endLat, endLng]);

      setRouteInfo({
        distance: defaultRoute.distance,
        duration: defaultRoute.duration,
        destination: destinationLabel
      });
    } catch (error) {
      setRouteError(error.message || "Something went wrong.");
    } finally {
      setRouteLoading(false);
    }
  };

  const fetchRouteData = async (startLat, startLng, endLat, endLng, mode, destLabel) => {
    // 1. Try Valhalla
    try {
      const response = await fetch("https://valhalla1.openstreetmap.de/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locations: [
            { lat: startLat, lon: startLng },
            { lat: endLat, lon: endLng }
          ],
          costing: mode.costing || (mode.id === "walk" ? "pedestrian" : mode.id === "bike" ? "motor_scooter" : "auto"),
          units: "kilometers",
          directions_options: { units: "kilometers", language: "en" }
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.trip?.status === 0 && data.trip.legs?.length) {
          const leg = data.trip.legs[0];
          const summary = data.trip.summary || leg.summary;
          return {
            id: mode.id,
            label: mode.label,
            distance: Number(summary.length).toFixed(1),
            duration: Math.max(1, Math.round(summary.time / 60)),
            coordinates: decodeValhallaShape(leg.shape),
            maneuvers: leg.maneuvers || [],
            destination: destLabel || selectedDestination?.label || destination.trim()
          };
        }
      }
    } catch (err) {
      console.warn("Valhalla fetch failed, attempting OSRM fallback:", err);
    }

    // 2. Fallback to OSRM
    try {
      const osrmProfile = mode.id === "walk" ? "foot" : (mode.id === "bike" ? "bicycle" : "driving");
      const osrmUrl = `https://router.project-osrm.org/route/v1/${osrmProfile}/${startLng},${startLat};${endLng},${endLat}?overview=full&geometries=geojson&steps=true`;
      const response = await fetch(osrmUrl);
      if (response.ok) {
        const data = await response.json();
        if (data.code === "Ok" && data.routes?.length) {
          const route = data.routes[0];
          const coordinates = (route.geometry?.coordinates || []).map(coord => [coord[1], coord[0]]);
          const distanceKm = (route.distance / 1000).toFixed(1);
          const durationMin = Math.max(1, Math.round(route.duration / 60));
          const steps = route.legs?.[0]?.steps || [];
          const maneuvers = steps.map((step, idx) => ({
            instruction: step.maneuver?.instruction || (step.name ? `Turn onto ${step.name}` : "Continue along route"),
            length: Number((step.distance / 1000).toFixed(2)),
            time: Math.round(step.duration),
            end_shape_index: Math.min(coordinates.length - 1, Math.round((idx + 1) * (coordinates.length / (steps.length || 1))))
          }));

          return {
            id: mode.id,
            label: mode.label,
            distance: distanceKm,
            duration: durationMin,
            coordinates,
            maneuvers,
            destination: destLabel || selectedDestination?.label || destination.trim()
          };
        }
      }
    } catch (err2) {
      console.warn("OSRM fetch fallback failed:", err2);
    }

    throw new Error(`${mode.label} route could not be calculated.`);
  };

  const recalculateRoute = async (currentPosition, destPoint) => {
    if (!currentPosition || !destPoint) return;
    rerouteInProgressRef.current = true;
    lastRerouteAtRef.current = Date.now();

    try {
      const modeObj = {
        id: travelMode,
        costing: travelMode === "bike" ? "motor_scooter" : (travelMode === "walk" ? "pedestrian" : "auto"),
        label: travelMode === "bike" ? "Two-wheeler" : (travelMode === "walk" ? "Walking" : "Car")
      };

      const newRoute = await fetchRouteData(
        currentPosition[0], currentPosition[1],
        destPoint[0], destPoint[1],
        modeObj,
        routeInfo?.destination || "Destination"
      );

      if (newRoute?.coordinates?.length) {
        const destName = routeInfo?.destination || "Destination";
        newRoute.destination = destName;

        const updatedOptions = routeOptionsRef.current.map(opt =>
          opt.id === travelMode ? newRoute : opt
        );
        routeOptionsRef.current = updatedOptions;
        setRouteOptions(updatedOptions);

        routeCoordinatesRef.current = newRoute.coordinates;
        setRouteCoordinates(newRoute.coordinates);
        setRouteInfo({
          distance: newRoute.distance,
          duration: newRoute.duration,
          destination: destName
        });

        setCurrentManeuver(0);
        lastSpokenManeuverRef.current = -1;
        setRemainingDistance(newRoute.distance);
        setRemainingTime(newRoute.duration);

        const firstInstruction = newRoute.maneuvers?.[0]?.instruction || "Continue on route";
        speakInstruction("Rerouted. " + firstInstruction);
      }
    } catch (err) {
      console.error("Rerouting failed:", err);
      setRouteError("Automatic rerouting attempt failed.");
    } finally {
      rerouteInProgressRef.current = false;
    }
  };

  const rerouteBackToDestination = () => {
    if (!livePosition || !destinationPoint) return;
    arrivalReachedRef.current = false;
    arrivalConfirmationsRef.current = 0;
    lastSpokenMovedPastRef.current = false;
    setArrivalReached(false);
    setMovedPastDestination(false);
    setJourneyActive(true);
    speakInstruction("Rerouting back to destination");
    recalculateRoute(livePosition, destinationPoint);
  };

  const startJourney = () => {
    arrivalConfirmationsRef.current = 0;
    arrivalReachedRef.current = false;
    lastSpokenMovedPastRef.current = false;
    setMovedPastDestination(false);

    const selectedRoute = routeOptionsRef.current.find(
      (option) => option.id === travelMode
    );

    if (!selectedRoute) {
      setRouteError("Please calculate a route first.");
      return;
    }

    if (!useCurrentLocation) {
      setRouteError("Live navigation requires your current location as the starting point.");
      return;
    }

    if (!navigator.geolocation) {
      setRouteError("GPS is not supported by this browser.");
      return;
    }

    setRouteError("");
    setCurrentManeuver(0);
    setRemainingDistance(selectedRoute.distance);
    setRemainingTime(selectedRoute.duration);
    lastSpokenManeuverRef.current = -1;
    setJourneyActive(true);
    setArrivalReached(false);

    speakInstruction("Starting navigation to " + (selectedRoute.destination || "destination") + ". Proceed along the highlighted route.");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (location) => {
        const currentPosition = [
          location.coords.latitude,
          location.coords.longitude
        ];

        setLivePosition(currentPosition);

        // 1. If already reached, check if user moves > 65m away
        if (arrivalReachedRef.current && destinationPoint) {
          const distFromDestM = haversineMeters(currentPosition[0], currentPosition[1], destinationPoint[0], destinationPoint[1]);
          if (distFromDestM > 65) {
            setMovedPastDestination(true);
            setMovedDistanceAway(Math.round(distFromDestM));
            if (!lastSpokenMovedPastRef.current) {
              lastSpokenMovedPastRef.current = true;
              speakInstruction("You have moved away from destination. Tap reroute to navigate back.");
            }
          } else {
            setMovedPastDestination(false);
          }
          return;
        }

        // 2. Check for destination arrival (within 35 meters)
        if (destinationPoint) {
          const distToDestM = haversineMeters(currentPosition[0], currentPosition[1], destinationPoint[0], destinationPoint[1]);
          if (distToDestM <= 35) {
            arrivalConfirmationsRef.current += 1;
            if (arrivalConfirmationsRef.current >= 2) {
              arrivalReachedRef.current = true;
              setArrivalReached(true);
              speakInstruction("You have arrived at your destination!");
              return;
            }
          } else {
            arrivalConfirmationsRef.current = 0;
          }
        }

        const activeRouteCoordinates = routeCoordinatesRef.current;
        if (!activeRouteCoordinates.length) return;

        // 3. Find closest point on route and distance from route
        let nearestIndex = 0;
        let nearestDistanceM = Infinity;

        activeRouteCoordinates.forEach((point, index) => {
          const distanceM = haversineMeters(currentPosition[0], currentPosition[1], point[0], point[1]);
          if (distanceM < nearestDistanceM) {
            nearestDistanceM = distanceM;
            nearestIndex = index;
          }
        });

        const now = Date.now();

        // 4. Off-route detection: if > 45 meters from route, trigger dynamic rerouting!
        if (
          nearestDistanceM > 45 &&
          !rerouteInProgressRef.current &&
          now - lastRerouteAtRef.current > 5000 &&
          destinationPoint
        ) {
          speakInstruction("Off route. Recalculating path to destination.");
          recalculateRoute(currentPosition, destinationPoint);
          return;
        }

        // 5. Calculate remaining distance and time
        let remainingKm = 0;
        for (let i = nearestIndex; i < activeRouteCoordinates.length - 1; i++) {
          remainingKm += (haversineMeters(
            activeRouteCoordinates[i][0],
            activeRouteCoordinates[i][1],
            activeRouteCoordinates[i + 1][0],
            activeRouteCoordinates[i + 1][1]
          ) / 1000);
        }

        const currentActiveRoute = routeOptionsRef.current.find(
          (option) => option.id === travelMode
        );

        if (!currentActiveRoute) return;

        const totalKm = Number(currentActiveRoute.distance);
        const remainingMinutes = totalKm > 0
          ? Math.max(1, Math.round(currentActiveRoute.duration * remainingKm / totalKm))
          : 0;

        setRemainingDistance(remainingKm.toFixed(1));
        setRemainingTime(remainingMinutes);

        const maneuvers = currentActiveRoute.maneuvers || [];
        const nextIndex = maneuvers.findIndex(
          (maneuver) => maneuver.end_shape_index >= nearestIndex
        );

        const maneuverIndex = nextIndex === -1
          ? Math.max(0, maneuvers.length - 1)
          : nextIndex;

        setCurrentManeuver(maneuverIndex);

        // 6. Voice instructions for upcoming maneuvers
        if (
          maneuverIndex !== lastSpokenManeuverRef.current &&
          maneuvers[maneuverIndex]?.instruction
        ) {
          speakInstruction(maneuvers[maneuverIndex].instruction);
          lastSpokenManeuverRef.current = maneuverIndex;
        }
      },
      () => {
        setJourneyActive(false);
        setRouteError("Unable to track your GPS location.");
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000
      }
    );
  };

  const stopJourney = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    arrivalReachedRef.current = false;
    arrivalConfirmationsRef.current = 0;
    lastSpokenMovedPastRef.current = false;
    setMovedPastDestination(false);
    setArrivalReached(false);
    setJourneyActive(false);
    setLivePosition(position);
    setCurrentManeuver(0);
    lastSpokenManeuverRef.current = -1;
  };
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);
  if (journeyActive || arrivalReached) {
    const activeRoute = routeOptions.find(
      (option) => option.id === travelMode
    );

    const activeInstruction =
      activeRoute?.maneuvers?.[currentManeuver]?.instruction ||
      "Continue on your route";

    return (
      <div style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "#f7f8fa",
        overflow: "hidden"
      }}>
        <div style={{
          position: "absolute",
          inset: 0
        }}>
          <MapContainer
            center={livePosition || position}
            zoom={17}
            minZoom={3}
            maxZoom={20}
            zoomControl={false}
            scrollWheelZoom={true}
            style={{ height: "100%", width: "100%" }}
          >
            <LiveMapFollow
              position={livePosition}
              active={journeyActive}
            />
            <MapRecenter position={livePosition} />
            <MapZoomHandler />

            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Path cleaning: traversed path is dimmed/cleared */}
            {traversedRoute.length > 1 && (
              <Polyline
                positions={traversedRoute}
                pathOptions={{
                  color: "#475569",
                  weight: 4,
                  opacity: 0.35,
                  dashArray: "4, 6"
                }}
              />
            )}

            {/* Path cleaning: active remaining path ahead is vibrant green/teal */}
            {remainingRoute.length > 1 && (
              <>
                <Polyline
                  positions={remainingRoute}
                  pathOptions={{
                    color: "#081b2a",
                    weight: 10,
                    opacity: 0.9
                  }}
                />
                <Polyline
                  positions={remainingRoute}
                  pathOptions={{
                    color: "#28d7a0",
                    weight: 6,
                    opacity: 1
                  }}
                />
              </>
            )}

            {livePosition && (
              <CircleMarker
                center={livePosition}
                radius={10}
                pathOptions={{
                  color: "#ffffff",
                  fillColor: "#16a9e0",
                  fillOpacity: 1,
                  weight: 3
                }}
              >
                <Popup>Your current location</Popup>
              </CircleMarker>
            )}

            {destinationPoint && (
              <CircleMarker
                center={destinationPoint}
                radius={9}
                pathOptions={{
                  color: "#ffffff",
                  fillColor: "#ff5252",
                  fillOpacity: 1,
                  weight: 2
                }}
              >
                <Popup>Destination</Popup>
              </CircleMarker>
            )}
          </MapContainer>
        </div>

        {/* Top banner: turn instruction or arrival / moved past alert */}
        <div style={{
          position: "absolute",
          top: "max(18px, env(safe-area-inset-top))",
          left: "14px",
          right: "14px",
          zIndex: 1000,
          padding: "16px 18px",
          borderRadius: "18px",
          background: "rgba(255, 255, 255, 0.96)",
          border: movedPastDestination ? "1.5px solid #ef4444" : "1px solid #e6eaf0",
          color: "#141923",
          boxShadow: "0 10px 30px rgba(15, 23, 42, 0.14)"
        }}>
          {arrivalReached ? (
            movedPastDestination ? (
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#ef4444" }} />
                  <small style={{ color: "#dc2626", fontWeight: "700", letterSpacing: "0.5px" }}>
                    MOVED PAST DESTINATION ({movedDistanceAway}m AWAY)
                  </small>
                </div>
                <h2 style={{ margin: "6px 0 10px", fontSize: "17px", color: "#141923" }}>
                  Moved away from {routeInfo?.destination || "destination"}
                </h2>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={rerouteBackToDestination}
                    style={{
                      flex: 1,
                      padding: "9px 12px",
                      borderRadius: "999px",
                      background: "#e36f48",
                      border: "none",
                      color: "#ffffff",
                      fontWeight: "700",
                      fontSize: "13px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      cursor: "pointer"
                    }}
                  >
                    <RefreshCw size={14} />
                    <span>Reroute back</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopJourney}
                    style={{
                      padding: "9px 14px",
                      borderRadius: "999px",
                      background: "#f3f5f8",
                      border: "1px solid #e2e8f0",
                      color: "#374151",
                      fontWeight: "600",
                      fontSize: "12px",
                      cursor: "pointer"
                    }}
                  >
                    End
                  </button>
                </div>
              </div>
            ) : (
              <>
                <small style={{ color: "#0f9f76", fontWeight: "700" }}>DESTINATION REACHED</small>
                <h2 style={{ margin: "8px 0", fontSize: "22px", color: "#141923" }}>
                  🎉 You have arrived!
                </h2>
                <small style={{ color: "#6b7280" }}>{routeInfo?.destination}</small>
              </>
            )
          ) : (
            <>
              <small style={{ color: "#0f9f76", fontWeight: "700" }}>NAVIGATING TO DESTINATION</small>
              <h2 style={{ margin: "8px 0", fontSize: "20px", color: "#141923" }}>{activeInstruction}</h2>
              <small style={{ color: "#6b7280" }}>{routeInfo?.destination}</small>
            </>
          )}
        </div>

        {/* Floating Controls: Zoom in/out and Recenter */}
        <div style={{
          position: "absolute",
          right: "16px",
          bottom: "230px",
          zIndex: 1000,
          display: "flex",
          flexDirection: "column",
          gap: "8px"
        }}>
          <MapZoomControls />
          <button
            type="button"
            onClick={() => {
              if (livePosition) {
                window.dispatchEvent(
                  new CustomEvent("nagrikai-recenter")
                );
              }
            }}
            aria-label="Recenter live position"
            title="Recenter"
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "10px",
              border: "1px solid #dfe4ec",
              background: "rgba(255, 255, 255, 0.95)",
              color: "#e36f48",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              boxShadow: "0 4px 14px rgba(15, 23, 42, 0.14)",
              backdropFilter: "blur(8px)"
            }}
          >
            <LocateFixed size={18} />
          </button>
        </div>

      {/* Bottom metrics and actions */ }
      < div style = {{
      position: "absolute",
        left: 0,
          right: 0,
            bottom: 0,
              zIndex: 1000,
                padding: "20px",
                  paddingBottom: "max(22px, env(safe-area-inset-bottom))",
                    borderRadius: "22px 22px 0 0",
                      background: "#ffffff",
                        borderTop: "1px solid #e6eaf0",
                          color: "#141923",
                            boxShadow: "0 -8px 30px rgba(15, 23, 42, 0.1)"
    }
  }>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            gap: "12px"
          }}>
            <div>
              <small style={{ color: "#6b7280", fontWeight: "700" }}>
                ARRIVAL IN
              </small>
              <h2 style={{ color: "#e36f48", margin: "5px 0" }}>
                {remainingTime} min
              </h2>
            </div>

            <div>
              <small style={{ color: "#6b7280", fontWeight: "700" }}>
                DISTANCE LEFT
              </small>
              <h2 style={{ margin: "5px 0", color: "#141923" }}>
                {remainingDistance} km
              </h2>
            </div>

            <div>
              <small style={{ color: "#6b7280", fontWeight: "700" }}>
                MODE
              </small>
              <h2 style={{ margin: "5px 0" }}>
                {activeRoute?.label || "Drive"}
              </h2>
            </div>
          </div>

          <div style={{
            display: "flex",
            gap: "10px",
            marginTop: "16px"
          }}>
            <button
              type="button"
              onClick={() => setVoiceEnabled(!voiceEnabled)}
              style={{
                flex: 1,
                padding: "13px 8px",
                borderRadius: "12px",
                border: voiceEnabled ? "1px solid #28d7a0" : "1px solid #37474f",
                background: voiceEnabled ? "rgba(40, 215, 160, 0.15)" : "#1e293b",
                color: voiceEnabled ? "#28d7a0" : "#94a3b8",
                fontWeight: "700",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "7px",
                cursor: "pointer"
              }}
            >
              {voiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span>{voiceEnabled ? "Voice ON" : "Voice OFF"}</span>

            </button >

    <button
      type="button"
      onClick={() => {
        if (arrivalReached) {
          stopJourney();
        } else {
          stopJourney();
        }
      }}
      style={{
        flex: 1,
        padding: "13px 8px",
        border: "1px solid #ff647c",
        background: "linear-gradient(135deg, #e84b65, #a72e58)",
        color: "#ffffff",
        borderRadius: "12px",
        fontWeight: "800",
        cursor: "pointer"
      }}
    >
      {arrivalReached ? "Back to Explore" : "End Journey"}
    </button>
          </div >
        </div >
      </div >
    );
}

return (
  <div className="page">

    <div className="home-heading">
      <h2>Explore your city</h2>
      <button className="icon-btn" onClick={() => go("Notifications")}>
        <Bell size={17} />
      </button>
    </div>



    <Card>
      <div className="split" style={{ alignItems: "center" }}>
        <b>Your starting location</b>
        <button
          type="button"
          onClick={onLocate}
          disabled={locationStatus === "loading"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "7px 14px",
            borderRadius: "20px",
            background: "#fff2ed",
            border: "1px solid #fbd5c7",
            color: "#c2410c",
            fontSize: "12px",
            fontWeight: "700",
            cursor: locationStatus === "loading" ? "wait" : "pointer",
            boxShadow: "0 2px 8px rgba(227, 111, 72, 0.12)",
            transition: "all 0.2s ease"
          }}
        >
          <LocateFixed size={14} className={locationStatus === "loading" ? "spin" : ""} />
          <span>{locationStatus === "loading" ? "Locating..." : "Locate me"}</span>
        </button>
      </div>

      {userLocation && (
        <>
          <p>Latitude: {userLocation.lat.toFixed(6)}</p>
          <p>Longitude: {userLocation.lng.toFixed(6)}</p>
          <small className="muted">
            GPS accuracy: ±{Math.round(userLocation.accuracy)} metres
          </small>
        </>
      )}

      {locationError && <p className="amber">{locationError}</p>}

      {!userLocation && (
        <p className="muted">
          Allow location access to display your actual position.
        </p>
      )}
    </Card>

    <Card>
      <b>Plan your route</b>

      <div className="field" style={{ marginTop: "12px", marginBottom: "12px", position: "relative" }}>
        <Label>STARTING POINT</Label>

        <label style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          padding: "12px 14px",
          background: "#f7f8fa",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          marginBottom: "12px",
          cursor: "pointer"
        }}>
          <span style={{
            display: "flex",
            alignItems: "center",
            gap: "9px",
            color: "#141923",
            fontSize: "12px",
            fontWeight: 600
          }}>
            <MapPin size={16} color="#e36f48" />
            Use my current GPS location
          </span>

          <span style={{
            position: "relative",
            width: "40px",
            height: "22px",
            flexShrink: 0,
            borderRadius: "20px",
            background: useCurrentLocation ? "#0f9f76" : "#cbd5e1",
            transition: "background 0.2s"
          }}>
            <input
              type="checkbox"
              checked={useCurrentLocation}
              onChange={e => {
                setUseCurrentLocation(e.target.checked);
                setSelectedStart(null);
                setStartLocation("");
                setStartSuggestions([]);
              }}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                opacity: 0,
                cursor: "pointer",
                zIndex: 2,
                margin: 0
              }}
            />
            <span style={{
              position: "absolute",
              top: "3px",
              left: useCurrentLocation ? "21px" : "3px",
              width: "16px",
              height: "16px",
              borderRadius: "50%",
              background: "#ffffff",
              transition: "left 0.2s"
            }} />
          </span>
        </label>

        {!useCurrentLocation && (
          <div style={{ position: "relative" }}>
            <input
              value={startLocation}
              onChange={e => {
                setStartLocation(e.target.value);
                setSelectedStart(null);
              }}
              placeholder="Search starting location"
              style={{ paddingRight: startSuggestionsLoading ? "36px" : "12px" }}
            />

            {startSuggestionsLoading && (
              <div style={{
                position: "absolute",
                right: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "#28d7a0"
              }}>
                <RefreshCw size={14} className="spin" />
              </div>
            )}

            {startSuggestions.length > 0 && !selectedStart && (
              <div style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                marginTop: "4px",
                background: "#ffffff",
                border: "1px solid #dfe4ec",
                borderRadius: "12px",
                overflow: "hidden",
                zIndex: 999,
                boxShadow: "0 10px 28px rgba(15, 23, 42, 0.12)",
                maxHeight: "240px",
                overflowY: "auto"
              }}>
                {startSuggestions.map((place, index) => (
                  <button
                    key={`${place.lat}-${place.lng}-${index}`}
                    type="button"
                    onClick={() => {
                      setStartLocation(place.label);
                      setSelectedStart(place);
                      setStartSuggestions([]);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      width: "100%",
                      padding: "11px 14px",
                      textAlign: "left",
                      background: "transparent",
                      color: "#141923",
                      border: "none",
                      borderBottom: "1px solid #eef1f5",
                      cursor: "pointer",
                      transition: "background 0.15s"
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = "#f7f8fa"}
                    onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                  >
                    <div style={{ paddingRight: "10px" }}>
                      <div style={{ fontSize: "13px", fontWeight: "600", color: "#141923" }}>{place.label}</div>
                      {place.sublabel && (
                        <small style={{ color: "#6b7280", fontSize: "11px" }}>{place.sublabel}</small>
                      )}
                    </div>
                    <span style={{
                      flexShrink: 0,
                      fontSize: "11px",
                      fontWeight: "700",
                      color: "#0f766e",
                      background: "#e6f7f2",
                      padding: "3px 8px",
                      borderRadius: "12px",
                      border: "1px solid #a7f3d0"
                    }}>
                      {Number.isFinite(place.distance)
                        ? (place.distance < 1
                          ? `${Math.round(place.distance * 1000)} m`
                          : `${place.distance.toFixed(1)} km`)
                        : ""}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="field" style={{ marginTop: "12px", position: "relative" }}>
        <Label>DESTINATION</Label>

        <div style={{ position: "relative" }}>
          <input
            value={destination}
            onChange={e => {
              setDestination(e.target.value);
              setSelectedDestination(null);
            }}
            onKeyDown={e => {
              if (e.key === "Enter" && selectedDestination) {
                findRoute();
              }
            }}
            placeholder="Search hostel, apartment, street or place"
            style={{
              paddingRight: suggestionsLoading ? "36px" : "12px"
            }}
          />

          {suggestionsLoading && (
            <div style={{
              position: "absolute",
              right: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "#28d7a0"
            }}>
              <RefreshCw size={14} className="spin" />
            </div>
          )}
        </div>

        {destinationSuggestions.length > 0 && !selectedDestination && (
          <div style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            marginTop: "4px",
            background: "#ffffff",
            border: "1px solid #dfe4ec",
            borderRadius: "12px",
            overflow: "hidden",
            zIndex: 999,
            boxShadow: "0 10px 28px rgba(15, 23, 42, 0.12)",
            maxHeight: "260px",
            overflowY: "auto"
          }}>
            {destinationSuggestions.map((place, index) => (
              <button
                key={`${place.lat}-${place.lng}-${index}`}
                type="button"
                onClick={() => {
                  setDestination(place.label);
                  setSelectedDestination(place);
                  setDestinationSuggestions([]);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  padding: "11px 14px",
                  textAlign: "left",
                  background: "transparent",
                  color: "#141923",
                  border: "none",
                  borderBottom: "1px solid #eef1f5",
                  cursor: "pointer",
                  transition: "background 0.15s"
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = "#f7f8fa"}
                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
              >
                <div style={{ paddingRight: "10px" }}>
                  <div style={{ fontSize: "13px", fontWeight: "600", color: "#141923" }}>{place.label}</div>
                  {place.sublabel && (
                    <small style={{ color: "#6b7280", fontSize: "11px" }}>{place.sublabel}</small>
                  )}
                </div>
                <span style={{
                  flexShrink: 0,
                  fontSize: "11px",
                  fontWeight: "700",
                  color: "#0f766e",
                  background: "#e6f7f2",
                  padding: "3px 8px",
                  borderRadius: "12px",
                  border: "1px solid #a7f3d0"
                }}>
                  {Number.isFinite(place.distance)
                    ? (place.distance < 1
                      ? `${Math.round(place.distance * 1000)} m`
                      : `${place.distance.toFixed(1)} km`)
                    : ""}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <Button
        onClick={findRoute}
        disabled={
          routeLoading ||
          (useCurrentLocation && !userLocation) ||
          (!useCurrentLocation && !selectedStart)
        }
      >
        {routeLoading ? "Finding route..." : "Find route"}
      </Button>

      {routeError && <p className="amber">{routeError}</p>}

      {routeInfo && (
        <div style={{ marginTop: "12px" }}>
          <b className="green">Choose your travel mode</b>

          <div className="quick-grid" style={{ marginTop: "12px" }}>
            {routeOptions.map((option) => (
              <button
                key={option.id}
                onClick={() => {
                  setTravelMode(option.id);
                  setRouteCoordinates(option.coordinates);
                  setRouteInfo({
                    distance: option.distance,
                    duration: option.duration,
                    destination: option.destination
                  });
                }}
                style={{
                  border: travelMode === option.id
                    ? "1.5px solid #e36f48"
                    : "1px solid #e2e8f0",
                  background: travelMode === option.id
                    ? "#fff2ed"
                    : "#ffffff",
                  color: "#141923",
                  padding: "12px",
                  borderRadius: "12px",
                  textAlign: "left"
                }}
              >
                <b>{option.label}</b>
                <p style={{ margin: "6px 0 0" }}>
                  {option.distance} km
                </p>
                <small className="muted">
                  Approx. {option.duration} min
                </small>
              </button>
            ))}
          </div>

          <button
            onClick={startJourney}
            disabled={journeyActive}
            style={{
              width: "100%",
              marginTop: "14px",
              padding: "14px",
              borderRadius: "999px",
              border: "none",
              background: "#e36f48",
              color: "#ffffff",
              fontWeight: "700",
              cursor: "pointer"
            }}
          >
            {journeyActive ? "Journey Active" : "Start Journey"}
          </button>

          {journeyActive && (
            <div style={{
              marginTop: "16px",
              padding: "16px",
              borderRadius: "14px",
              background: "#fff2ed",
              border: "1px solid #fbd5c7"
            }}>
              <b className="green">LIVE NAVIGATION</b>

              <h3 style={{ margin: "12px 0" }}>
                {routeOptions.find(
                  (option) => option.id === travelMode
                )?.maneuvers?.[currentManeuver]?.instruction
                  || "Continue on your route"}
              </h3>

              <div className="quick-grid">
                <div>
                  <small className="muted">Distance remaining</small>
                  <h3>{remainingDistance} km</h3>
                </div>
                <div>
                  <small className="muted">Estimated time</small>
                  <h3>{remainingTime} min</h3>
                </div>
              </div>

              <button
                onClick={() => setVoiceEnabled(!voiceEnabled)}
                style={{ marginTop: "12px" }}
              >
                {voiceEnabled ? "Voice guidance: ON" : "Voice guidance: OFF"}
              </button>

              <button
                onClick={stopJourney}
                style={{
                  width: "100%",
                  marginTop: "12px",
                  padding: "12px",
                  background: "#b83232",
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: "bold"
                }}
              >
                End Journey
              </button>
            </div>
          )}

          <small className="muted">
            Destination: {routeInfo.destination}
          </small>
        </div>
      )}
    </Card>

    <Label>LIVE MAP</Label>

    {position ? (
      <>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "8px",
          fontSize: "12px",
          color: "#6b7280",
          padding: "0 2px"
        }}>
          <span>
            <strong style={{ color: "#0f9f76" }}>{visibleIssues.length}</strong> {visibleIssues.length === 1 ? "issue" : "issues"} in <strong>{distance}</strong>
          </span>
          <span>
            <strong style={{ color: "#2563eb" }}>{intelligenceLayers.length}</strong> {intelligenceLayers.length === 1 ? "layer" : "layers"} active
          </span>
        </div>

        <div style={{
          position: "relative",
          height: "360px",
          width: "100%",
          borderRadius: "16px",
          overflow: "hidden",
          border: "1px solid #e2e8f0"
        }}>
          <MapContainer
            center={position}
            zoom={13}
            minZoom={3}
            maxZoom={19}
            zoomControl={false}
            scrollWheelZoom={true}
            style={{ height: "100%", width: "100%" }}
          >
            <RouteViewport routeCoordinates={routeCoordinates} />
            <LiveMapFollow
              position={livePosition}
              active={journeyActive}
            />
            <MapRecenter position={position} />
            <MapZoomHandler />

            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* ── Distance boundary circle ── */}
            {position && (
              <Circle
                center={position}
                radius={Math.min(radiusMeters, 25000)}
                pathOptions={{
                  color: "#28d7a0",
                  fillColor: "#28d7a0",
                  fillOpacity: 0.03,
                  weight: 1.5,
                  dashArray: "6, 6"
                }}
              />
            )}

            {/* ── Intelligence Layer: Traffic flow ── */}
            {position && intelligenceLayers.includes("Traffic flow") && (
              <>
                <Polyline
                  positions={[
                    [position[0] - 0.005, position[1] - 0.009],
                    [position[0] - 0.002, position[1] - 0.004],
                    [position[0] + 0.002, position[1] - 0.001]
                  ]}
                  pathOptions={{ color: "#ff4d4f", weight: 6, opacity: 0.85 }}
                >
                  <Popup><b>Traffic Congestion</b><br />Heavy delay (+9 min) near Pari Chowk</Popup>
                </Polyline>
                <Polyline
                  positions={[
                    [position[0] + 0.002, position[1] - 0.001],
                    [position[0] + 0.006, position[1] + 0.003],
                    [position[0] + 0.009, position[1] + 0.007]
                  ]}
                  pathOptions={{ color: "#faad14", weight: 6, opacity: 0.85 }}
                >
                  <Popup><b>Moderate Traffic</b><br />Slow moving along commercial avenue</Popup>
                </Polyline>
                <Polyline
                  positions={[
                    [position[0] - 0.007, position[1] + 0.002],
                    [position[0] - 0.003, position[1] + 0.006],
                    [position[0] + 0.003, position[1] + 0.009]
                  ]}
                  pathOptions={{ color: "#52c41a", weight: 6, opacity: 0.85 }}
                >
                  <Popup><b>Free Flowing Traffic</b><br />Normal travel speeds on bypass corridor</Popup>
                </Polyline>
              </>
            )}

            {/* ── Intelligence Layer: Issue density heatmap ── */}
            {position && intelligenceLayers.includes("Issue density heatmap") && (
              <>
                <Circle
                  center={[position[0] + 0.002, position[1] - 0.002]}
                  radius={350}
                  pathOptions={{ color: "#ff4d4f", fillColor: "#ff4d4f", fillOpacity: 0.22, weight: 1.5, dashArray: "3, 3" }}
                >
                  <Popup><b>High Issue Density Cluster</b><br />5 reports logged in this 350m radius</Popup>
                </Circle>
                <Circle
                  center={[position[0] - 0.003, position[1] + 0.003]}
                  radius={280}
                  pathOptions={{ color: "#fa8c16", fillColor: "#fa8c16", fillOpacity: 0.18, weight: 1.5, dashArray: "3, 3" }}
                >
                  <Popup><b>Moderate Activity Cluster</b><br />3 reports active</Popup>
                </Circle>
              </>
            )}

            {/* ── Intelligence Layer: Predicted waterlogging ── */}
            {position && intelligenceLayers.includes("Predicted waterlogging") && (
              <Circle
                center={[position[0] + 0.0065, position[1] - 0.0055]}
                radius={380}
                pathOptions={{ color: "#1890ff", fillColor: "#1890ff", fillOpacity: 0.28, weight: 2 }}
              >
                <Popup><b>Predicted Monsoon Waterlogging</b><br />High flood risk at low-lying drainage choke point</Popup>
              </Circle>
            )}

            {/* ── Filtered civic issues markers ── */}
            {visibleIssues.map(issue => {
              const COLOR_MAP = {
                "Potholes & damaged roads": "#ff5252",
                "Waterlogging": "#16a9e0",
                "Waste & sanitation": "#ffa726",
                "Street lighting": "#ab47bc"
              };
              return (
                <CircleMarker
                  key={issue.id}
                  center={[issue.lat, issue.lng]}
                  radius={9}
                  pathOptions={{
                    color: "#0d1620",
                    fillColor: COLOR_MAP[issue.category] || "#28d7a0",
                    fillOpacity: 0.95,
                    weight: 2
                  }}
                >
                  <Popup>
                    <b style={{ display: "block", marginBottom: "4px" }}>{issue.label}</b>
                    <span style={{ fontSize: "12px", color: "#6b7c8a" }}>{issue.category} • {issue.dist} km away</span><br />
                    <span style={{ fontSize: "12px" }}>Severity: <strong style={{ color: issue.severity === "High" ? "#ff5252" : "#ffa726" }}>{issue.severity}</strong></span><br />
                    <span style={{ fontSize: "12px" }}>{issue.confirmed} community confirmations</span>
                  </Popup>
                </CircleMarker>
              );
            })}

            {/* Path cleaning: traversed path dimmed, remaining path active */}
            {traversedRoute.length > 1 && (
              <Polyline
                positions={traversedRoute}
                pathOptions={{
                  color: "#475569",
                  weight: 4,
                  opacity: 0.35,
                  dashArray: "4, 6"
                }}
              />
            )}

            {remainingRoute.length > 1 && (
              <>
                <Polyline
                  positions={remainingRoute}
                  pathOptions={{
                    color: "#081b2a",
                    weight: 10,
                    opacity: 0.85
                  }}
                />
                <Polyline
                  positions={remainingRoute}
                  pathOptions={{
                    color: "#28d7a0",
                    weight: 6,
                    opacity: 1
                  }}
                />
              </>
            )}

            <CircleMarker
              center={position}
              radius={8}
              pathOptions={{
                color: "#ffffff",
                fillColor: "#20c997",
                fillOpacity: 1,
                weight: 2
              }}
            >
              <Popup>Your starting location</Popup>
            </CircleMarker>

            {destinationPoint && (
              <CircleMarker
                center={destinationPoint}
                radius={9}
                pathOptions={{
                  color: "#ffffff",
                  fillColor: "#ff5252",
                  fillOpacity: 1,
                  weight: 2
                }}
              >
                <Popup>Your destination</Popup>
              </CircleMarker>
            )}

            <RouteViewport routeCoordinates={routeCoordinates} />
          </MapContainer>

          {/* Custom map zoom controls */}
          <MapZoomControls style={{ position: "absolute", right: "12px", top: "12px" }} />

          {/* Custom map recenter button */}
          <button
            type="button"
            onClick={() => {
              if (position) {
                window.dispatchEvent(new CustomEvent("nagrikai-recenter"));
              }
            }}
            aria-label="Recenter map"
            title="Recenter"
            style={{
              position: "absolute",
              right: "12px",
              bottom: "12px",
              zIndex: 1000,
              width: "38px",
              height: "38px",
              borderRadius: "10px",
              background: "rgba(255, 255, 255, 0.95)",
              border: "1px solid #dfe4ec",
              color: "#e36f48",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              boxShadow: "0 4px 14px rgba(15, 23, 42, 0.14)",
              backdropFilter: "blur(8px)"
            }}
          >
            <LocateFixed size={18} />
          </button>
        </div>
      </>
    ) : (
      <div className="camera-placeholder" style={{ height: "240px" }}>
        <MapPin size={32} />
        <b>Map location unavailable</b>
        <small>Enable GPS to load your actual map.</small>
        <Button onClick={onLocate} disabled={locationStatus === "loading"}>
          Enable location
        </Button>
      </div>
    )}

    <p className="hint">
      Map data: OpenStreetMap. Route calculation: OSRM.
      Filtered by distance radius ({distance}) and active categories.
    </p>

    {/* ── Map legend & active layers ── */}
    <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "10px" }}>
      <div style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "8px"
      }}>
        {[
          { label: "Potholes", color: "#ff5252", key: "Potholes & damaged roads" },
          { label: "Waterlogging", color: "#16a9e0", key: "Waterlogging" },
          { label: "Waste", color: "#ffa726", key: "Waste & sanitation" },
          { label: "Lighting", color: "#ab47bc", key: "Street lighting" }
        ].filter(item => filters.length === 0 || filters.includes(item.key)).map(item => (
          <span key={item.key} style={{
            display: "flex", alignItems: "center", gap: "5px",
            fontSize: "11px", color: "#4b5563"
          }}>
            <span style={{
              width: "9px", height: "9px", borderRadius: "50%",
              background: item.color, display: "inline-block"
            }} />
            {item.label}
          </span>
        ))}
      </div>

      {intelligenceLayers.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
          {intelligenceLayers.map(layer => (
            <span key={layer} style={{
              fontSize: "10px",
              padding: "2px 8px",
              borderRadius: "12px",
              background: "#eff6ff",
              border: "1px solid #bfdbfe",
              color: "#1d4ed8",
              fontWeight: 600
            }}>
              ✦ {layer}
            </span>
          ))}
        </div>
      )}
    </div>

    {/* ── Inline filter panel ── */}
    <div style={{ marginTop: "12px" }}>
      <button
        onClick={() => setFiltersOpen(v => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          width: "100%",
          padding: "12px 16px",
          background: filtersOpen ? "#fff2ed" : "#ffffff",
          border: `1px solid ${filtersOpen ? "#e36f48" : "#e6eaf0"}`,
          borderRadius: filtersOpen ? "14px 14px 0 0" : "14px",
          color: "#141923",
          fontWeight: 600,
          fontSize: "13px",
          cursor: "pointer",
          justifyContent: "space-between"
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <SlidersHorizontal size={16} color="#e36f48" />
          Map Filters & Layers
          {(filters.length > 0 || intelligenceLayers.length > 0) && (
            <span style={{
              background: "#e36f48",
              color: "#ffffff",
              borderRadius: "999px",
              padding: "1px 8px",
              fontSize: "11px",
              fontWeight: 700
            }}>
              {filters.length + intelligenceLayers.length} active
            </span>
          )}
        </span>
        <ChevronDown
          size={16}
          style={{
            transform: filtersOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s"
          }}
        />
      </button>

      {filtersOpen && (
        <div style={{
          background: "#ffffff",
          border: "1px solid #e6eaf0",
          borderTop: "none",
          borderRadius: "0 0 14px 14px",
          padding: "16px"
        }}>
          <div style={{ marginBottom: "14px" }}>
            <div className="eyebrow" style={{ marginBottom: "10px" }}>SHOW ON MAP</div>
            {["Potholes & damaged roads", "Waterlogging", "Waste & sanitation", "Street lighting"].map(opt => (
              <button
                key={opt}
                className="filter-option"
                onClick={() => toggleFilter(opt)}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", padding: "10px 0" }}
              >
                <span>{opt}</span>
                <span style={{ color: filters.includes(opt) ? "#e36f48" : "#9ca3af" }}>
                  {filters.includes(opt) ? <Check size={16} /> : <span style={{ opacity: 0.4 }}>○</span>}
                </span>
              </button>
            ))}
          </div>

          <div style={{ marginBottom: "14px" }}>
            <div className="eyebrow" style={{ marginBottom: "10px" }}>INTELLIGENCE LAYERS</div>
            {["Traffic flow", "Issue density heatmap", "Predicted waterlogging"].map(layer => (
              <button
                key={layer}
                className="filter-option"
                onClick={() => toggleIntelligenceLayer(layer)}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", padding: "10px 0" }}
              >
                <span>{layer}</span>
                <span style={{
                  color: intelligenceLayers.includes(layer) ? "#0f9f76" : "#9ca3af",
                  fontWeight: intelligenceLayers.includes(layer) ? 700 : 400
                }}>
                  {intelligenceLayers.includes(layer) ? "On" : "Off"}
                </span>
              </button>
            ))}
          </div>

          <div style={{ marginBottom: "14px" }}>
            <div className="eyebrow" style={{ marginBottom: "10px" }}>DISTANCE RADIUS</div>
            <div className="filter-row">
              {["500 m", "2 km", "5 km", "City"].map(d => (
                <button
                  key={d}
                  className={distance === d ? "on" : ""}
                  onClick={() => setDistance(d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <p className="hint" style={{ margin: "8px 0 0" }}>
            Filters and layers update live on the map above.
          </p>
        </div>
      )}
    </div>
  </div>
);
}
function MapRecenter({ position }) {
  const map = useMap();

  useEffect(() => {
    const recenter = () => {
      if (position) {
        const targetZoom = Math.max(17, map.getZoom());
        map.setView(position, targetZoom, {
          animate: true
        });
      }
    };

    window.addEventListener("nagrikai-recenter", recenter);

    return () => {
      window.removeEventListener("nagrikai-recenter", recenter);
    };
  }, [map, position]);

  return null;
}

function LiveMapFollow({ position, active }) {
  const map = useMap();
  const userInteractedRef = useRef(false);

  useEffect(() => {
    const onUserInteraction = () => {
      userInteractedRef.current = true;
    };
    const onRecenter = () => {
      userInteractedRef.current = false;
      if (position) {
        const targetZoom = Math.max(17, map.getZoom());
        map.setView(position, targetZoom, { animate: true });
      }
    };

    map.on("dragstart", onUserInteraction);
    map.on("zoomstart", onUserInteraction);
    window.addEventListener("nagrikai-recenter", onRecenter);

    return () => {
      map.off("dragstart", onUserInteraction);
      map.off("zoomstart", onUserInteraction);
      window.removeEventListener("nagrikai-recenter", onRecenter);
    };
  }, [map, position]);

  useEffect(() => {
    if (active && position) {
      if (!userInteractedRef.current) {
        // Keep current zoom if user zoomed, otherwise default to 17
        const currentZoom = map.getZoom() || 17;
        map.setView(position, currentZoom, {
          animate: true
        });
      }
    }
  }, [map, position, active]);

  return null;
}

function MapZoomHandler() {
  const map = useMap();

  useEffect(() => {
    const handleZoomIn = () => {
      map.zoomIn();
    };
    const handleZoomOut = () => {
      map.zoomOut();
    };

    window.addEventListener("nagrikai-zoom-in", handleZoomIn);
    window.addEventListener("nagrikai-zoom-out", handleZoomOut);

    return () => {
      window.removeEventListener("nagrikai-zoom-in", handleZoomIn);
      window.removeEventListener("nagrikai-zoom-out", handleZoomOut);
    };
  }, [map]);

  return null;
}

function MapZoomControls({ style }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        zIndex: 1000,
        ...style
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          window.dispatchEvent(new CustomEvent("nagrikai-zoom-in"));
        }}
        aria-label="Zoom in"
        style={{
          width: "38px",
          height: "38px",
          borderRadius: "10px",
          background: "rgba(255, 255, 255, 0.95)",
          border: "1px solid #dfe4ec",
          color: "#141923",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          fontSize: "20px",
          fontWeight: "700",
          boxShadow: "0 4px 14px rgba(15, 23, 42, 0.14)",
          backdropFilter: "blur(8px)"
        }}
      >
        <Plus size={18} strokeWidth={2.5} />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          window.dispatchEvent(new CustomEvent("nagrikai-zoom-out"));
        }}
        aria-label="Zoom out"
        style={{
          width: "38px",
          height: "38px",
          borderRadius: "10px",
          background: "rgba(255, 255, 255, 0.95)",
          border: "1px solid #dfe4ec",
          color: "#141923",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          fontSize: "20px",
          fontWeight: "700",
          boxShadow: "0 4px 14px rgba(15, 23, 42, 0.14)",
          backdropFilter: "blur(8px)"
        }}
      >
        <Minus size={18} strokeWidth={2.5} />
      </button>
    </div>
  );
}


function MapFilters({
  filters = [],
  toggleFilter = () => { },
  distance = "2 km",
  setDistance = () => { },
  intelligenceLayers = [],
  toggleIntelligenceLayer = () => { },
  go
}) {
  const opts = ["Potholes & damaged roads", "Waterlogging", "Waste & sanitation", "Street lighting"];
  const intOpts = ["Traffic flow", "Issue density heatmap", "Predicted waterlogging"];
  return (
    <div className="page">
      <StatusBarTitle title="Map layers & filters" back={() => go("Explore map")} />
      <h1>A clearer view of your city.</h1>

      <Label>SHOW ON MAP</Label>
      <Card>
        {opts.map(x => (
          <button className="filter-option" onClick={() => toggleFilter(x)} key={x}>
            <span>{x}</span>
            <span className={filters.includes(x) ? "green" : ""}>{filters.includes(x) ? <Check size={16} /> : <span style={{ opacity: 0.35 }}>○</span>}</span>
          </button>
        ))}
      </Card>

      <Label>INTELLIGENCE LAYERS</Label>
      <Card>
        {intOpts.map(x => (
          <button
            className="filter-option"
            onClick={() => toggleIntelligenceLayer(x)}
            key={x}
            style={{ width: "100%", display: "flex", justifyContent: "space-between", background: "none", border: "none", cursor: "pointer", textAlign: "left" }}
          >
            <span>{x}</span>
            <span className={intelligenceLayers.includes(x) ? "green" : "muted"}>
              {intelligenceLayers.includes(x) ? "On" : "Off"}
            </span>
          </button>
        ))}
      </Card>

      <Label>DISTANCE</Label>
      <div className="filter-row">
        {["500 m", "2 km", "5 km", "City"].map(x => (
          <button className={distance === x ? "on" : ""} onClick={() => setDistance(x)} key={x}>
            {x}
          </button>
        ))}
      </div>

      <Button onClick={() => go("Explore map")}>Apply filters</Button>
      <p className="hint">Heatmaps and layers update live across map navigation.</p>
    </div>
  );
}
function CaptureReport({
  issue,
  setIssue,
  description,
  setDescription,
  photo,
  setPhoto,
  setPhotoSource,
  setGalleryLocationConfirmed,
  category,
  setCategory,
  userLocation,
  reportLocation,
  locationStatus,
  locationDetails,
  locationSource,
  onLocate,
  onAdjustLocation,
  onResetLocation,
  go,
  notify,
}) {
  const hasReportLocation = Boolean(
    Number.isFinite(reportLocation?.lat) &&
    Number.isFinite(reportLocation?.lng)
  );
  const canReview = Boolean(
    issue.trim().length >= 3 &&
    issue.trim().length <= 140 &&
    description.trim().length >= 10 &&
    photo?.file &&
    category &&
    hasReportLocation &&
    (locationSource === "manual_adjusted" || locationStatus === "success")
  );
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [captureStep, setCaptureStep] = useState(() => (photo?.previewUrl ? "details" : "category"));
  const allCategoryItems = REPORT_CATEGORY_GROUPS.flatMap(g => g.items);
  const [selectedSubCatId, setSelectedSubCatId] = useState(() => {
    const match = allCategoryItems.find(item => item.backendCategory === category);
    return match?.id || "pothole";
  });
  const selectedSubCat = allCategoryItems.find(item => item.id === selectedSubCatId) || allCategoryItems[0];

  const handleSelectSubCategory = (item) => {
    setSelectedSubCatId(item.id);
    setCategory(item.backendCategory);
  };

  const handlePhotoSelect = async (event, source = "camera") => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify("Please select a valid image.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      notify("Image must be 10 MB or smaller.");
      return;
    }

    setPhotoSource(source);
    setGalleryLocationConfirmed(source === "gallery" ? null : true);

    if (source === "gallery") {
      try {
        const tags = await ExifReader.load(file, { expanded: true });
        const latitude = tags?.gps?.Latitude;
        const longitude = tags?.gps?.Longitude;
        if (Number.isFinite(latitude) && Number.isFinite(longitude) && Number.isFinite(reportLocation?.lat) && Number.isFinite(reportLocation?.lng)) {
          const distance = haversineMeters(reportLocation.lat, reportLocation.lng, latitude, longitude);
          const matches = distance !== null && distance <= 250;
          setGalleryLocationConfirmed(matches);
          if (!matches) {
            notify("Gallery photo coordinates do not match the issue location.");
            setLocationPickerOpen(true);
          } else {
            notify("Gallery photo location matches the issue location.");
          }
        } else {
          const matches = window.confirm(
            "Does this gallery photo show the exact location where the issue is currently reported?"
          );
          setGalleryLocationConfirmed(matches);
          if (!matches) setLocationPickerOpen(true);
        }
      } catch {
        const matches = window.confirm(
          "Does this gallery photo show the exact location where the issue is currently reported?"
        );
        setGalleryLocationConfirmed(matches);
        if (!matches) setLocationPickerOpen(true);
      }
    }

    const reader = new FileReader();

    reader.onload = () => {
      setPhoto({
        file,
        previewUrl: reader.result,
        source,
      });
      notify("Photo selected successfully");
      go("Review report");
    };

    reader.onerror = () => {
      notify("Unable to read image. Please try again.");
    };

    reader.readAsDataURL(file);
  };

  if (captureStep === "category") {
    return (
      <div className="page" style={{ display: "flex", flexDirection: "column", minHeight: "100%", paddingBottom: 0 }}>
        <StatusBarTitle title="Select Category" back={() => go("Home")} />

        {REPORT_CATEGORY_GROUPS.map(group => {
          const GroupIcon = group.GroupIcon;
          return (
            <section className="cat-section" key={group.id}>
              <div className="cat-section-head">
                <GroupIcon size={17} />
                <span>{group.title}</span>
              </div>
              <div className="cat-grid">
                {group.items.map(item => {
                  const IconComp = item.Icon;
                  const isSelected = selectedSubCat?.id === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`cat-card ${isSelected ? "selected" : ""}`}
                      onClick={() => handleSelectSubCategory(item)}
                    >
                      {isSelected && (
                        <span className="cat-check-badge" aria-hidden="true">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      )}
                      <span
                        className="cat-icon-circle"
                        style={{ backgroundColor: item.circleBg, color: item.iconColor }}
                      >
                        <IconComp size={20} />
                      </span>
                      <span className="cat-label">{item.label}</span>
                      {item.tag && <span className="cat-tag-pill">{item.tag}</span>}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}

        <div className="sticky-footer-cta">
          <div className="sticky-selected-row">
            <span
              className="sticky-selected-dot"
              style={{ backgroundColor: selectedSubCat?.dotColor || "#DC4C4C" }}
            />
            <span>{selectedSubCat?.label || category}</span>
          </div>
          <Button
            onClick={() => {
              if (!issue.trim() && selectedSubCat?.label) {
                setIssue(selectedSubCat.label);
              }
              setCaptureStep("details");
            }}
          >
            Next
          </Button>
        </div>
      </div>
    );
  }

  const SelectedCatIcon = selectedSubCat?.Icon || AlertCircle;

  return (
    <div className="page">
      <StatusBarTitle title="Report details" back={() => setCaptureStep("category")} />

      <div className="selected-category-banner">
        <div className="selected-category-banner-left">
          <span
            className="cat-icon-circle"
            style={{
              width: 36,
              height: 36,
              backgroundColor: selectedSubCat?.circleBg || "#FEE2E2",
              color: selectedSubCat?.iconColor || "#DC2626",
            }}
          >
            <SelectedCatIcon size={17} />
          </span>
          <div>
            <b style={{ display: "block", fontSize: "13px", color: "#141923" }}>
              {selectedSubCat?.label || category}
            </b>
            <small className="muted" style={{ fontSize: "10px" }}>
              Category: {category}
            </small>
          </div>
        </div>
        <button
          type="button"
          className="selected-category-change-btn"
          onClick={() => setCaptureStep("category")}
        >
          Change
        </button>
      </div>

      <Label>02 / 03 &nbsp; CAPTURE EVIDENCE</Label>

      <div
        className="camera-placeholder"
        style={photo?.previewUrl ? { height: "auto", minHeight: "180px", padding: "12px" } : undefined}
      >
        {photo?.previewUrl ? (
          <>
            <img
              src={photo.previewUrl}
              alt="Selected report evidence"
              style={{
                width: "100%",
                maxHeight: "260px",
                objectFit: "contain",
                borderRadius: "9px"
              }}
            />
            <b>{photo.file?.name || "Selected evidence"}</b>
          </>
        ) : (
          <>
            <Camera size={32} />
            <b>Capture a clear photo</b>
            <small>Keep the issue centred in the frame</small>
          </>
        )}
      </div>

      <Field label="ISSUE TITLE" value={issue} onChange={setIssue} />

      <label className="field">
        <span>ISSUE DESCRIPTION</span>
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value.slice(0, 200))}
          maxLength={200}
          rows={4}
          placeholder="Describe the problem (maximum 200 characters)..."
        />
        <small className="muted">{description.length}/200 characters</small>
      </label>

      <Card>
        <div className="split">
          <b>
            {locationSource === "manual_adjusted"
              ? "Map-adjusted report location"
              : locationStatus === "success"
              ? [locationDetails?.locality, locationDetails?.city, locationDetails?.state, locationDetails?.country]
                .filter((value, index, all) => value && all.indexOf(value) === index)
                .join(", ") || "Current location detected"
              : locationStatus === "low-accuracy"
                ? "GPS fix is not precise enough"
              : locationStatus === "loading"
                ? "Detecting your location..."
                : "Location not detected"}
          </b>
          <MapPin size={16} />
        </div>
        <small className="muted">
          {hasReportLocation
            ? `${reportLocation.lat.toFixed(6)}, ${reportLocation.lng.toFixed(6)}`
            : "Coordinates unavailable"}
          {" · "}
          {locationSource === "manual_adjusted"
            ? "Selected on map; confirm the exact issue point"
            : Number.isFinite(reportLocation?.accuracy)
              ? `GPS accuracy ±${Math.round(reportLocation.accuracy)}m`
              : "GPS accuracy unavailable"}
        </small>
        <Button secondary onClick={() => setLocationPickerOpen(true)}>
          <MapPin size={15} /> Set exact point on map
        </Button>
        {locationSource === "manual_adjusted" ? (
          <Button secondary onClick={onResetLocation}>
            Use GPS location
          </Button>
        ) : (
          <Button secondary onClick={onLocate} disabled={locationStatus === "loading"}>
            {locationStatus === "loading" ? "Getting a precise GPS fix..." : "Refresh GPS location"}
          </Button>
        )}
      </Card>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => handlePhotoSelect(event, "camera")}
        style={{ display: "none" }}
      />

      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={(event) => handlePhotoSelect(event, "gallery")}
        style={{ display: "none" }}
      />

      <Button onClick={() => cameraInputRef.current?.click()}>
        Capture photo
      </Button>

      <Button secondary onClick={() => galleryInputRef.current?.click()}>
        <ImageIcon size={15} /> Choose from gallery
      </Button>

      <p className="hint">
        Select an actual image from your camera or gallery. Maximum size: 10 MB.
      </p>

      <LocationPicker
        isOpen={locationPickerOpen}
        onClose={() => setLocationPickerOpen(false)}
        initialLocation={reportLocation}
        gpsLocation={userLocation}
        onSave={({ lat, lng, details }) => {
          onAdjustLocation({ lat, lng, details });
          setGalleryLocationConfirmed(true);
          setLocationPickerOpen(false);
        }}
      />
    </div>
  );
}

function ReviewReport({
  issue,
  description,
  photo,
  category,
  severity,
  setSeverity,
  userLocation,
  reportLocation,
  locationDetails,
  locationSource,
  onAdjustLocation,
  imageCategoryCheck,
  imageCheckStatus,
  onRetryImageCheck,
  go,
  onCheckDuplicates,
  duplicateLoading
}) {
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const hasLocation = Number.isFinite(reportLocation?.lat) && Number.isFinite(reportLocation?.lng);
  const placeSummary = [
    locationDetails?.locality,
    locationDetails?.city,
    locationDetails?.state,
  ].filter((v, i, a) => v && a.indexOf(v) === i).join(", ");

  return <div className="page"><StatusBarTitle title="Review your report" back={() => go("Capture report")} /><Label>02 / 03 &nbsp; REPORT REVIEW</Label><div className="camera-thumb">
    {photo?.previewUrl ? (
      <img
        src={photo.previewUrl}
        alt="Selected report evidence"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          borderRadius: "12px"
        }}
      />
    ) : (
      <>
        <Camera size={24} />
        <small>No photo selected</small>
      </>
    )}
  </div>
    <Card>
      <div className="split">
        <b>AI image analysis</b>
        <span
          className={`gt-pill ${
            imageCheckStatus === "verified"
              ? "green"
              : imageCheckStatus === "rejected"
                ? "danger"
                : imageCheckStatus === "loading" || imageCheckStatus === "error"
                  ? "amber"
                  : "muted"
          }`}
        >
          {imageCheckStatus === "loading"
            ? "Checking now..."
            : imageCheckStatus === "verified"
              ? `Verified${Number.isFinite(imageCategoryCheck?.confidence) ? ` · ${imageCategoryCheck.confidence}%` : ""}`
              : imageCheckStatus === "rejected"
                ? "Mismatch"
                : imageCheckStatus === "error"
                  ? "Check failed"
                  : photo?.file
                    ? "Starting..."
                    : "Waiting for photo"}
        </span>
      </div>

      {imageCheckStatus === "loading" && (
        <>
          <p>AI is checking your photo against the selected category ({category}).</p>
          <small className="muted">
            Running visual verification automatically before submission. AI does not prove the report is genuine.
          </small>
        </>
      )}

      {imageCheckStatus === "verified" && imageCategoryCheck && (
        <>
          <p className="green" style={{ fontWeight: 600 }}>
            Photo matches the selected category ({category}).
          </p>
          {imageCategoryCheck.reason && <p>{imageCategoryCheck.reason}</p>}
          <small className="muted">
            Advisory check complete. AI does not prove the report is genuine.
          </small>
        </>
      )}

      {(imageCheckStatus === "rejected" || imageCheckStatus === "error") && (
        <>
          <p style={{ color: "#dc2626", fontWeight: 600 }}>
            {imageCategoryCheck?.reason || "AI could not verify that this photo matches the selected category."}
          </p>
          <small className="muted">
            Retake the photo, update the category/description, or re-run the check.
          </small>
          {photo?.file && onRetryImageCheck && (
            <Button secondary onClick={onRetryImageCheck}>
              <RefreshCw size={14} /> Re-run AI check
            </Button>
          )}
        </>
      )}

      {imageCheckStatus === "idle" && (
        <>
          <p>
            {photo?.file
              ? "Starting AI photo analysis now..."
              : "Attach a photo to run AI image analysis immediately."}
          </p>
          <small className="muted">
            AI checks your photo automatically as soon as it is selected. AI does not prove the report is genuine.
          </small>
        </>
      )}
    </Card><Card>
      <b>Issue title</b><p>{issue}</p>
      <b>Category</b><p>{category}</p>
      <b>Severity</b><div className="chip-wrap">{["Low", "Medium", "High"].map(x => <button className={`chip ${severity === x ? "on" : ""}`} onClick={() => setSeverity(x)} key={x}>{x}</button>)}</div>
      {description && <><b>Issue description</b><p>{description}</p></>}
      <div className="split" style={{ marginTop: "8px" }}>
        <div>
          <b>Location</b>
          <p style={{ margin: "2px 0" }}>
            {placeSummary || (hasLocation ? `${reportLocation.lat.toFixed(5)}, ${reportLocation.lng.toFixed(5)}` : "Not detected")}
            {locationSource !== "manual_adjusted" && Number.isFinite(reportLocation?.accuracy) ? ` · ±${Math.round(reportLocation.accuracy)}m` : ""}
          </p>
        </div>
        <button
          type="button"
          className="selected-category-change-btn"
          onClick={() => setLocationPickerOpen(true)}
        >
          Adjust pin
        </button>
      </div>
    </Card><Button onClick={onCheckDuplicates} disabled={duplicateLoading || imageCheckStatus === "loading"}>{imageCheckStatus === "loading" ? "AI checking photo..." : duplicateLoading ? "Checking nearby reports..." : "Check nearby duplicates"}</Button><Button secondary onClick={() => go("Capture report")}>Retake photo</Button>
    <LocationPicker
      isOpen={locationPickerOpen}
      onClose={() => setLocationPickerOpen(false)}
      initialLocation={reportLocation}
      gpsLocation={userLocation}
      onSave={({ lat, lng, details }) => {
        onAdjustLocation?.({ lat, lng, details });
        setLocationPickerOpen(false);
      }}
    />
  </div>;
}
function Duplicate({
  go,
  issue,
  matches = [],
  status,
  error,
  imageCategoryCheck,
  imageCheckStatus,
  onRetry,
  onSubmitNew,
  newLoading,
  onAddEvidence,
  evidenceLoading
}) {
  return (
    <div className="page">
      <StatusBarTitle
        title="Check nearby reports"
        back={() => go("Review report")}
      />
      <Label>03 / 03 &nbsp; DUPLICATE CHECK</Label>
      <h1>Check before creating a new report.</h1>

      <Card>
        <b>Your report</b>
        <p>{issue || "Untitled report"}</p>
      </Card>

      {status === "loading" && (
        <Card>
          <b>
            {imageCheckStatus === "loading"
              ? "AI is checking your photo..."
              : imageCheckStatus === "verified"
                ? "Photo check passed. Searching nearby reports..."
                : "Checking nearby reports..."}
          </b>
          <p className="muted">
            {imageCheckStatus === "loading"
              ? "Comparing the visible issue with your selected category and description."
              : "Searching for active reports in the same category within 50 metres."}
          </p>
        </Card>
      )}

      {imageCheckStatus === "verified" && imageCategoryCheck && (
        <Card>
          <b>AI photo/category check passed · advisory</b>
          {imageCategoryCheck.confidence !== null && (
            <p>Visual match confidence: {imageCategoryCheck.confidence}%</p>
          )}
          <small className="muted">{imageCategoryCheck.reason}</small>
        </Card>
      )}

      {status === "error" && (
        <Card>
          <b>
            {imageCheckStatus === "rejected" || imageCheckStatus === "error"
              ? "Photo verification did not pass"
              : "Could not check nearby reports"}
          </b>
          <p>{error || "Something went wrong while checking."}</p>
          <Button secondary onClick={onRetry}>Try again</Button>
        </Card>
      )}

      {status === "success" && matches.length === 0 && (
        <Card>
          <b>No nearby matches found</b>
          <p>No active reports in the same category were found within 50 metres.</p>
          <small className="muted">You can proceed with a new report.</small>
        </Card>
      )}

      {status === "success" && matches.length > 0 && (
        <>
          <h3>Potential nearby matches ({matches.length})</h3>
          <p className="muted">These reports share the same category and are within 50 metres. Please check whether they describe the same issue.</p>

          {matches.map((report) => (
            <Card key={report.id}>
              <div className="split">
                <b>Report #{report.report_number}</b>
                <span className="severity">{report.status}</span>
              </div>
              <h3>{report.title}</h3>
              <p>{report.category} · {report.severity} severity</p>
              <p className="muted">
                {Number.isFinite(Number(report.distance_m))
                  ? `${Math.round(Number(report.distance_m))} metres away`
                  : "Distance unavailable"}
              </p>
              <Button
                onClick={() => onAddEvidence(report)}
                disabled={evidenceLoading || newLoading}
              >
                {evidenceLoading ? "Adding evidence..." : "Add evidence to this issue"}
              </Button>
            </Card>
          ))}
        </>
      )}

      <Button
        onClick={onSubmitNew}
        disabled={newLoading || evidenceLoading || status === "loading"}
      >
        {newLoading ? "Submitting report..." : "Raise as a new report"}
      </Button>

      <Button secondary onClick={() => go("Review report")}>
        Back to review
      </Button>

      <p className="hint">
        Nearby matches are suggestions, not confirmed duplicates. Your report is not saved until you choose an action.
      </p>
    </div>
  );
}

function Submitted({ go, report }) {
  const evidenceAdded = report?.evidenceAdded === true;
  const reportNumber = report?.report_number;

  return (
    <div className="page">
      <StatusBarTitle
        title="Your voice is on record"
        back={() => go("Home")}
      />
      <Card className="success-card">
        <CheckCircle2 size={38} />
        <h2>{evidenceAdded ? "Evidence added." : "Report submitted."}</h2>
        <p>
          {evidenceAdded
            ? "Your evidence has been linked to existing report"
            : "Your new report has been saved as"}
          {reportNumber ? ` #${reportNumber}.` : "."}
        </p>
        {report?.title && <small className="muted">{report.title}</small>}
        {report?.status && <p className="muted">Current status: {report.status}</p>}
      </Card>
      <Card>
        <b>The next step is accountability.</b>
        <p>1 &nbsp; Evidence is recorded with the community report</p>
        <p>2 &nbsp; Responsible authority can be identified</p>
        <p>3 &nbsp; You can choose an official complaint handoff</p>
      </Card>
      <Button onClick={() => go("Home")}>Back to home</Button>
      <Button secondary onClick={() => go("Responsible authority")}>Find responsible authority</Button>
      <p className="hint">
        Saving a civic report does not mean a complaint has been filed with a government authority.
      </p>
    </div>
  );
}
function IssueDetails({ go, issue }) {
  return <div className="page"><StatusBarTitle title="Issue #GN-2048" back={() => go("Explore map")} /><Label>GN-2048 • MONITORING VERIFICATION</Label><h1>{issue}</h1><Card><b>12 people confirmed this</b><p>3 evidence photos • 240 m from you</p></Card><Card>{["12 Nov · Report received", "13 Nov · Assigned to road maintenance", "14 Nov · Repair requested / proof pending", "15 Nov · Community review requested"].map(x => <p key={x}>• &nbsp;{x}</p>)}</Card><Button onClick={() => go("GroundTruth AI")}>Check repair</Button><Button secondary onClick={() => go("Responsible authority")}>Authority →</Button><Button secondary onClick={() => go("Capture report")}>I still see this issue</Button></div>;
}
function GroundTruth({ go }) {
  return <div className="page"><StatusBarTitle title="GroundTruth AI" back={() => go("Issue details")} /><Label>EVIDENCE, NOT JUST A STATUS CHANGE</Label><h1>Was it actually fixed?</h1><p className="muted">Compare the claim with what's on the ground.</p><Card><small className="muted">BEFORE · 12 NOV</small><div className="evidence-box">Road damage detected</div><small className="muted">AFTER · 14 NOV</small><div className="evidence-box after">Latest image submitted</div><h3 className="green">Likely repaired · 88%</h3><p>Demo assessment only. Surface appears filled, but location match and durability need human review.</p><span className="severity">Pending</span></Card><Button onClick={() => go("Capture report")}>Request on-site verification</Button><Button secondary onClick={() => go("Issue details")}>Back to issue</Button><p className="hint">AI cannot certify a repair. A field review is required.</p></div>;
}
function Authority({ go }) {
  return <div className="page"><StatusBarTitle title="Who owns this issue?" back={() => go("Issue details")} /><Label>JURISDICTION MATCH • DEMO</Label><h1>The right desk.<br />Not another dead end.</h1><Card><h3>Greater Noida Industrial Development Authority</h3><b className="green">Civil / Road Maintenance</b><p>Suggested for Alpha II internal roads based on location.</p><small className="muted">Jurisdiction confidence: 92% • Verify before submission</small></Card><Card><b>Ready to send</b><p>✓ GPS location & issue summary</p><p>✓ Timestamped photographic evidence</p><p>✓ Community confirmations</p></Card><Button onClick={() => go("Complaint handoff")}>Prepare official complaint</Button><Button secondary onClick={() => go("Reference tracking")}>Track an existing reference</Button></div>;
}
function Handoff({ go, notify }) {
  return <div className="page"><StatusBarTitle title="Official complaint" back={() => go("Responsible authority")} /><Label>REVIEW BEFORE YOU HAND OFF</Label><Card><b className="green">To: GNIDA · Road Maintenance</b><h3>Subject: Road damage near Alpha II market</h3><p>A deep pothole on Alpha II main road poses a risk to two-wheelers. Please inspect and repair the road surface.</p><small className="muted">Location: 28.4744, 77.5040</small></Card><Card><b>Share evidence and issue location</b><p className="muted">You will be redirected to the official portal for personal details, if required.</p></Card>
    <Button
      secondary
      onClick={() => notify("Official authority integration is not available yet.")}
    >
      Official handoff unavailable
    </Button>
    <Button secondary onClick={() => go("Responsible authority")}>Back to authority</Button><p className="hint">SIMULATED NOTIFICATION — no government portal connection.</p></div>;
}
function Tracking({ go }) {
  return (
    <div className="page">
      <StatusBarTitle
        title="Complaint tracking"
        back={() => go("Report history")}
      />

      <Card>
        <h3>Official tracking is not connected yet.</h3>
        <p className="muted">
          Your NagrikAI reports can be tracked in your report history.
          Official authority tracking will become available when an
          actual complaint reference is received.
        </p>
      </Card>

      <Button onClick={() => go("Report history")}>
        View my reports
      </Button>

      <Button secondary onClick={() => go("Responsible authority")}>
        Back to authority
      </Button>
    </div>
  );
}

function Weather({
  go,
  userLocation,
  locationDetails,
  weatherData,
  weatherStatus,
  weatherError,
  onLocate,
  locationStatus,
  onManualLocation
}) {
  const [manualSearch, setManualSearch] = React.useState("");
  const [manualSuggestions, setManualSuggestions] = React.useState([]);
  const [manualSearching, setManualSearching] = React.useState(false);

  React.useEffect(() => {
    const q = manualSearch.trim();
    if (q.length < 2) { setManualSuggestions([]); return; }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setManualSearching(true);
      try {
        const params = new URLSearchParams({ q, limit: "5", lang: "en" });
        const res = await fetch("https://photon.komoot.io/api/?" + params, { signal: controller.signal });
        if (!res.ok) throw new Error("Search failed");
        const data = await res.json();
        const items = (data.features || []).map(f => {
          const [lng, lat] = f.geometry.coordinates;
          const p = f.properties || {};
          const label = [p.name, p.street, p.district || p.suburb, p.city, p.state]
            .filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(", ");
          return { label: label || "Selected place", lat, lng, city: p.city || p.name || "", state: p.state || "" };
        });
        setManualSuggestions(items);
      } catch (e) { if (!controller.signal.aborted) setManualSuggestions([]); }
      finally { if (!controller.signal.aborted) setManualSearching(false); }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [manualSearch]);

  const current = weatherData?.current;
  const hourly = weatherData?.hourly;
  const daily = weatherData?.daily;
  const airQuality = weatherData?.air_quality;

  const weatherDescription = (code) => {
    const descriptions = {
      0: "Clear sky",
      1: "Mainly clear",
      2: "Partly cloudy",
      3: "Overcast",
      45: "Fog / Haze",
      48: "Depositing rime fog",
      51: "Light drizzle",
      53: "Moderate drizzle",
      55: "Dense drizzle",
      56: "Light freezing drizzle",
      57: "Dense freezing drizzle",
      61: "Light rain",
      63: "Moderate rain",
      65: "Heavy rain",
      66: "Light freezing rain",
      67: "Heavy freezing rain",
      71: "Light snowfall",
      73: "Moderate snowfall",
      75: "Heavy snowfall",
      77: "Snow grains",
      80: "Light rain showers",
      81: "Moderate rain showers",
      82: "Violent rain showers",
      85: "Light snow showers",
      86: "Heavy snow showers",
      95: "Thunderstorm",
      96: "Thunderstorm with hail",
      99: "Heavy thunderstorm with hail"
    };

    return descriptions[code] || "Fair conditions";
  };

  const getWindDirection = (deg) => {
    if (typeof deg !== "number") return "";
    const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const index = Math.round((deg % 360) / 45) % 8;
    return directions[index];
  };

  const getUvRating = (uv) => {
    if (typeof uv !== "number") return "—";
    const rounded = Math.round(uv);
    if (uv <= 2) return `${rounded} (Low)`;
    if (uv <= 5) return `${rounded} (Mod)`;
    if (uv <= 7) return `${rounded} (High)`;
    if (uv <= 10) return `${rounded} (Very High)`;
    return `${rounded} (Extreme)`;
  };


  // CPCB AQI calculation inherited from top-level calculateCpcbAqi


  const formatSunTime = (timeStr) => {
    if (!timeStr) return "—";
    const [datePart, timePart] = timeStr.split("T");
    if (!timePart) return timeStr;
    const [yr, mo, dy] = datePart.split("-").map(Number);
    const [hr, mn] = timePart.split(":").map(Number);
    return new Date(yr, mo - 1, dy, hr, mn || 0).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  };

  const placeName = locationDetails
    ? [
      locationDetails.locality,
      locationDetails.city,
      locationDetails.state
    ].filter((value, index, array) =>
      value && array.indexOf(value) === index
    ).join(", ")
    : userLocation
      ? "Location detected"
      : "Location unavailable";

  const hourlyStart = hourly?.time && current?.time
    ? Math.max(0, hourly.time.findIndex(time => time >= current.time))
    : 0;

  // 24-hour hourly forecast like Google Weather
  const hourlyIndexes = hourly?.time
    ? Array.from(
      { length: Math.min(24, Math.max(0, hourly.time.length - hourlyStart)) },
      (_, i) => hourlyStart + i
    )
    : [];

  // 7-day forecast
  const dailyIndexes = daily?.time
    ? daily.time.slice(0, 7).map((_, i) => i)
    : [];

  const formatHour = (value, index) => {
    if (index === hourlyStart) return "NOW";

    const [datePart, timePart] = value.split("T");
    const [year, month, day] = datePart.split("-").map(Number);
    const [hour, minute] = (timePart || "00:00").split(":").map(Number);
    const localDate = new Date(year, month - 1, day, hour, minute || 0);

    return localDate.toLocaleTimeString([], {
      hour: "numeric"
    });
  };

  const formatDay = (value, index) => {
    if (index === 0) return "TODAY";

    return new Date(`${value}T12:00:00`).toLocaleDateString(
      undefined,
      { weekday: "short" }
    ).toUpperCase();
  };

  const formatDayDate = (value, index) => {
    if (index === 0) return "Today";
    return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric"
    });
  };

  const aqiResult = calculateCpcbAqi(airQuality);
  const aqiVal = aqiResult?.value ?? null;

  const getAqiDetails = (aqi) => {
    if (aqi === null) {
      return {
        label: "Unavailable",
        color: "#8b9aa4",
        desc: "Insufficient pollutant observations to calculate a reliable CPCB-style AQI."
      };
    }

    if (aqi <= 50) {
      return {
        label: "Good",
        color: "#2bd9a2",
        desc: "Air quality is good. Minimal impact on health."
      };
    }

    if (aqi <= 100) {
      return {
        label: "Satisfactory",
        color: "#a3cf62",
        desc: "Minor breathing discomfort may occur to sensitive people."
      };
    }

    if (aqi <= 200) {
      return {
        label: "Moderate",
        color: "#f4c44e",
        desc: "People with lung, asthma or heart conditions may experience discomfort."
      };
    }

    if (aqi <= 300) {
      return {
        label: "Poor",
        color: "#fa8c16",
        desc: "Prolonged exposure may cause breathing discomfort to most people."
      };
    }

    if (aqi <= 400) {
      return {
        label: "Very Poor",
        color: "#9254de",
        desc: "Prolonged exposure may cause respiratory illness."
      };
    }

    return {
      label: "Severe",
      color: "#ff1f4b",
      desc: "Health effects may occur even in healthy people. Avoid outdoor exertion."
    };
  };

  const aqiInfo = getAqiDetails(aqiVal);
  const aqiPercent = aqiVal === null
    ? 0
    : Math.min(100, Math.max(0, (aqiVal / 500) * 100));

  return (
    <div className="page">
      <StatusBarTitle title="Weather & air" back={() => go("Home")} />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "4px 0 10px" }}>
        <Label style={{ margin: 0 }}>LIVE LOCAL WEATHER</Label>
        {onLocate && (
          <button
            className="icon-btn"
            onClick={onLocate}
            disabled={locationStatus === "loading"}
            title="Refresh location"
            style={{ width: "24px", height: "24px", color: "#28d7a0" }}
          >
            <RefreshCw size={13} className={locationStatus === "loading" ? "spin" : ""} />
          </button>
        )}
      </div>

      {!userLocation && (
        <Card>
          <b>Location required</b>
          <p className="muted">
            Detect your location to load live local weather and air quality.
          </p>
          <Button onClick={onLocate || (() => go("Explore map"))}>
            {locationStatus === "loading" ? "Detecting location..." : "Detect my location"}
          </Button>
        </Card>
      )}

      {userLocation && locationStatus === "low-accuracy" && (
        <Card style={{ borderLeft: "3px solid #f5a623" }}>
          <div className="split" style={{ marginBottom: "6px" }}>
            <b className="amber">Low GPS accuracy</b>
            <span className="muted" style={{ fontSize: "12px" }}>
              {String.fromCharCode(177)}{Math.round(userLocation.accuracy)}m
            </span>
          </div>
          <p className="muted" style={{ marginTop: 0, fontSize: "13px" }}>
            Your device cannot pinpoint your exact spot. Search your area below for accurate weather.
          </p>
          <div className="search" style={{ margin: "6px 0" }}>
            <input
              value={manualSearch}
              onChange={e => setManualSearch(e.target.value)}
              placeholder="Type your city or area..."
              style={{ flex: 1 }}
            />
          </div>
          {manualSearching && <small className="muted">Searching...</small>}
          {manualSuggestions.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "4px" }}>
              {manualSuggestions.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="menu-row"
                  style={{ padding: "8px 10px", fontSize: "13px", textAlign: "left" }}
                  onClick={() => {
                    if (onManualLocation) {
                      onManualLocation({
                        lat: item.lat,
                        lng: item.lng,
                        accuracy: 50,
                        details: { city: item.city, locality: item.city, state: item.state, country: "" }
                      });
                    }
                    setManualSearch("");
                    setManualSuggestions([]);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {weatherStatus === "loading" && !weatherData && (
        <Card>
          <b>Loading live weather...</b>
          <p className="muted">Fetching real-time atmospheric conditions and air quality.</p>
        </Card>
      )}

      {weatherStatus === "error" && (
        <Card>
          <b className="amber">Weather unavailable</b>
          <p className="muted">
            {weatherError || "Unable to retrieve the forecast."}
          </p>
          {onLocate && (
            <Button secondary onClick={onLocate}>
              Try again
            </Button>
          )}
        </Card>
      )}

      {current && (
        <>
          {/* Google Weather Top Hero Card */}
          <div className="weather-hero">
            <div className="weather-location-pill">
              <MapPin size={11} color="#28d7a0" />
              <span>{placeName}</span>
            </div>

            <div className="weather-hero-top">
              <div>
                <div className="weather-hero-temp">
                  {Math.round(current.temperature_2m)}°C
                </div>
                <div className="weather-hero-range">
                  H: {Math.round(daily?.temperature_2m_max?.[0] ?? current.temperature_2m)}°C
                  {" • "}
                  L: {Math.round(daily?.temperature_2m_min?.[0] ?? current.temperature_2m)}°C
                </div>
                <div className="weather-hero-cond">
                  {weatherDescription(current.weather_code)}
                </div>
                <div className="weather-hero-sub">
                  Feels like {Math.round(current.apparent_temperature)}°C
                </div>
              </div>

              <div style={{ textAlign: "right" }}>
                <WeatherVisual
                  code={current.weather_code}
                  temperature={current.temperature_2m}
                  isDay={current.is_day}
                  size={52}
                />
              </div>
            </div>
          </div>

          {/* 24-Hour Hourly Forecast Carousel */}
          <Label>HOURLY FORECAST (24 HOURS)</Label>
          {hourlyIndexes.length > 0 ? (
            <div className="forecast-scroll">
              {hourlyIndexes.map(index => {
                const isNow = index === hourlyStart;
                const rainProb = hourly.precipitation_probability?.[index];
                return (
                  <div
                    key={hourly.time[index]}
                    className={`forecast-hour-card ${isNow ? "now" : ""}`}
                  >
                    <small>{formatHour(hourly.time[index], index)}</small>
                    <WeatherVisual
                      code={hourly.weather_code[index]}
                      temperature={hourly.temperature_2m[index]}
                      isDay={hourly.is_day?.[index] ?? current?.is_day}
                      size={24}
                    />
                    <b>{Math.round(hourly.temperature_2m[index])}°C</b>
                    {typeof rainProb === "number" && rainProb > 0 ? (
                      <span className="rain-val">{rainProb}%</span>
                    ) : (
                      <small style={{ color: "#5a6e7c" }}>—</small>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <Card>
              <p className="muted">Hourly forecast unavailable.</p>
            </Card>
          )}

          {/* Current Conditions 6-metric grid (Google Weather card) */}
          <Label>CURRENT CONDITIONS</Label>
          <div className="weather-grid-6">
            <div className="weather-metric-box">
              <span className="metric-head">
                <Droplets size={10} color="#70c8ff" /> Humidity
              </span>
              <strong>{current.relative_humidity_2m}%</strong>
              <small>Dew pt: {Math.round(current.dew_point_2m ?? current.apparent_temperature)}°C</small>
            </div>

            <div className="weather-metric-box">
              <span className="metric-head">
                <Wind size={10} color="#28d7a0" /> Wind
              </span>
              <strong>{Math.round(current.wind_speed_10m)} km/h</strong>
              <small>{getWindDirection(current.wind_direction_10m)} direction</small>
            </div>

            <div className="weather-metric-box">
              <span className="metric-head">
                <Sun size={10} color="#f4c44e" /> UV Index
              </span>
              <strong>{getUvRating(current.uv_index ?? daily?.uv_index_max?.[0])}</strong>
              <small>Peak today</small>
            </div>

            <div className="weather-metric-box">
              <span className="metric-head">
                <Eye size={10} color="#a6b8c5" /> Visibility
              </span>
              <strong>
                {typeof current.visibility === "number"
                  ? `${(current.visibility / 1000).toFixed(1)} km`
                  : "10 km"}
              </strong>
              <small>Atmospheric clarity</small>
            </div>

            <div className="weather-metric-box">
              <span className="metric-head">
                <Gauge size={10} color="#9bb4ce" /> Pressure
              </span>
              <strong>{Math.round(current.surface_pressure ?? 1013)} hPa</strong>
              <small>Sea level relative</small>
            </div>

            <div className="weather-metric-box">
              <span className="metric-head">
                <CloudRain size={10} color="#55b7ff" /> Precip
              </span>
              <strong>{current.precipitation ?? 0} mm</strong>
              <small>Today's rain</small>
            </div>
          </div>

          {/* Air Quality Index (AQI) Google Weather style */}
          <Label>AIR QUALITY INDEX (AQI)</Label>
          <div className="aqi-container">
            <div className="aqi-header">
              <span style={{ fontSize: "10px", fontWeight: "700", color: "#8b9aa4", letterSpacing: "0.5px" }}>
                MODEL ESTIMATE · CPCB AQI SCALE
              </span>
              <span
                className="aqi-badge"
                style={{
                  backgroundColor: `${aqiInfo.color}20`,
                  color: aqiInfo.color,
                  border: `1px solid ${aqiInfo.color}60`
                }}
              >
                {aqiInfo.label}
              </span>
            </div>

            <div className="aqi-val-row">
              <span className="aqi-number" style={{ color: aqiInfo.color }}>
                {aqiVal === null ? "—" : aqiVal}
              </span>
              <small className="muted">AQI · {aqiInfo.label}</small>
            </div>

            <div className="aqi-track">
              <div
                className="aqi-thumb"
                style={{ left: `${aqiPercent}%` }}
              />
            </div>

            <div className="aqi-pollutants">
              <span>
                <b>PM2.5:</b>{" "}
                {typeof aqiResult?.averages?.pm2_5 === "number"
                  ? `${Math.round(aqiResult.averages.pm2_5)} µg/m³`
                  : "Unavailable"}
              </span>

              <span>
                <b>PM10:</b>{" "}
                {typeof aqiResult?.averages?.pm10 === "number"
                  ? `${Math.round(aqiResult.averages.pm10)} µg/m³`
                  : "Unavailable"}
              </span>
            </div>

            <p className="aqi-advice">
              {aqiInfo.desc}
            </p>
          </div>

          {/* Sunrise & Sunset */}
          {daily?.sunrise?.[0] && (
            <>
              <Label>SUN & DAYLIGHT</Label>
              <div className="sun-card-grid">
                <div className="sun-box">
                  <Sunrise size={22} />
                  <div>
                    <small>Sunrise</small>
                    <strong>{formatSunTime(daily.sunrise[0])}</strong>
                  </div>
                </div>
                <div className="sun-box">
                  <Sunset size={22} />
                  <div>
                    <small>Sunset</small>
                    <strong>{formatSunTime(daily.sunset[0])}</strong>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Rain Outlook */}
          <Label>RAIN OUTLOOK</Label>
          <Card>
            <div className="split">
              <b>Precipitation probability</b>
              <span className="green">
                {hourly?.precipitation_probability?.[hourlyStart] ?? 0}%
              </span>
            </div>
            <p className="muted" style={{ margin: "5px 0 8px" }}>
              Next forecast hour's rain probability:{" "}
              {hourly?.precipitation_probability?.[hourlyStart] ?? 0}%
            </p>
            <div style={{ display: "flex", gap: "14px", fontSize: "11px", color: "#c2cbd1" }}>
              <span>Expected today: <b>{daily?.precipitation_sum?.[0] ?? 0} mm</b></span>
              <span>Max daily chance: <b>{daily?.precipitation_probability_max?.[0] ?? 0}%</b></span>
            </div>
          </Card>

          {/* 7-Day Forecast */}
          <Label>7-DAY FORECAST</Label>
          {dailyIndexes.map(index => {
            const isToday = index === 0;
            const maxTemp = Math.round(daily.temperature_2m_max[index]);
            const minTemp = Math.round(daily.temperature_2m_min[index]);
            const rainChance = daily.precipitation_probability_max?.[index] ?? 0;

            return (
              <div key={daily.time[index]} className="day-forecast-row">
                <div className="day-forecast-left">
                  <WeatherVisual
                    code={daily.weather_code[index]}
                    temperature={daily.temperature_2m_max[index]}
                    size={24}
                  />
                  <div>
                    <b style={{ fontSize: "12px", color: isToday ? "#28d7a0" : "#f0f5f8" }}>
                      {formatDay(daily.time[index], index)}
                    </b>
                    <small style={{ display: "block", fontSize: "9px", color: "#7f919d" }}>
                      {formatDayDate(daily.time[index], index)}
                    </small>
                  </div>
                </div>

                <div className="day-forecast-center">
                  <small style={{ fontSize: "10px", color: "#9fb1be", textAlign: "center" }}>
                    {weatherDescription(daily.weather_code[index])}
                  </small>
                  {rainChance > 15 && (
                    <span style={{ fontSize: "9px", color: "#70c8ff", fontWeight: "600" }}>
                      💧 {rainChance}%
                    </span>
                  )}
                </div>

                <div className="day-forecast-right">
                  <b style={{ fontSize: "12px", color: "#eef5f8" }}>
                    {maxTemp}°C
                  </b>
                  <span style={{ fontSize: "11px", color: "#748896", marginLeft: "5px" }}>
                    {minTemp}°C
                  </span>
                </div>
              </div>
            );
          })}
        </>
      )}

      <p className="hint">
        Weather forecast and modelled pollutant data by Open-Meteo. AQI is an estimate calculated using CPCB breakpoint categories, not an official CPCB monitoring-station reading.
        <br />
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Weather data by Open-Meteo
        </a>
      </p>

      {weatherStatus === "refreshing" && (
        <p className="hint">Updating weather data...</p>
      )}
    </div>
  );
}

function LegacyAskAI({ go, query, setQuery }) {
  return <div className="page"><StatusBarTitle title="Ask NagrikAI" back={() => go("Home")} /><Label>✦ CITY-AWARE AI</Label><div className="chat-bubble user">How should I get to Pari Chowk today?</div><Card><b className="green">Skip the jam. Keep the morning.</b><p>From Alpha II, take the Knowledge Park route, add 8 min but avoids the reported pothole and slow traffic near Pari Chowk.</p><p>Pari Chowk is auctioning for a parking lot. Let's skip the role.</p><small className="muted">Based on 2 reports • Sample traffic data</small></Card><Button onClick={() => go("Civic navigation")}>Show safer route</Button><Button secondary onClick={() => go("Weather & air")}>What is the air quality like?</Button><div className="chat-input"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Ask about your city..." /><button onClick={() => { setQuery(""); }}><Send size={17} /></button></div><p className="hint">AI responses are simulated in this frontend prototype.</p></div>;
}
function LegacyVoice({ recording, setRecording, go }) {
  return <div className="page"><StatusBarTitle title="Speak your city" back={() => go("Ask NagrikAI")} /><Label>VOICE MODE • ENGLISH / हिन्दी</Label><h1>Go ahead.<br />I'm listening.</h1><button className={`voice-orb ${recording ? "recording" : ""}`} onClick={() => setRecording(!recording)}><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></button><p className="green center">{recording ? "• Recording — tap to stop" : "• Ready to review · 00:04"}</p><Card><b>TRANSCRIPT</b><p>“Alpha II se Pari Chowk jaane ka safer route batao.”</p></Card><Button onClick={() => go("Civic navigation")}>Use this question</Button><Button secondary onClick={() => setRecording(false)}>{recording ? "Stop recording" : "Cancel recording"}</Button><p className="hint">Microphone permission is not requested in this demo. Connect Web Speech API for live voice.</p></div>;
}
function NavigationScreen({ go }) {
  return (
    <div className="page">
      <StatusBarTitle title="Safer ways forward" back={() => go("Explore map")} />

      <Card>
        <small className="muted">FROM &nbsp; Alpha II market</small>
        <b>TO &nbsp; Pari Chowk metro station</b>
      </Card>

      {/* Map preview — tapping opens the full Explore Map */}
      <button
        type="button"
        onClick={() => go("Explore map")}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "160px",
          borderRadius: "12px",
          border: "1px solid #25333e",
          background: "linear-gradient(135deg, #0d1d2b 0%, #102236 60%, #0d2030 100%)",
          cursor: "pointer",
          margin: "12px 0",
          position: "relative",
          overflow: "hidden"
        }}
        aria-label="Open full map"
      >
        <div style={{
          position: "absolute", inset: 0,
          background: "radial-gradient(ellipse at 40% 60%, rgba(40,215,160,0.08) 0%, transparent 70%)"
        }} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", zIndex: 1 }}>
          <MapPin size={28} color="#28d7a0" />
          <span style={{ color: "#28d7a0", fontSize: "13px", fontWeight: 700 }}>View on Map</span>
          <span style={{ color: "#6b8898", fontSize: "11px" }}>Tap to open full Explore Map</span>
        </div>
      </button>

      <Card>
        <div className="split">
          <b>Via Knowledge Park • 4.6 km</b>
          <b className="green">12 min</b>
        </div>
        <p className="muted">Avoids 1 pothole &amp; a slow-traffic segment</p>
      </Card>

      <Card>
        <div className="split">
          <b>Shortest · Alpha II road</b>
          <span className="amber">18 min</span>
        </div>
        <p className="muted">3.0 km • 1 reported road hazard</p>
      </Card>

      <Button onClick={() => go("Explore map")}>View hazards on route</Button>
      <p className="hint">Routes and travel times are illustrative. Not for live navigation.</p>
    </div>
  );
}




function Analytics({ go, liveReports = [], authoMeter = null }) {
  const total = liveReports.length;
  const resolved = liveReports.filter((r) => r.status === "Resolved").length;
  const resolvedPct = total > 0 ? Math.round((resolved / total) * 100) : 0;
  const avgHrs = Number(authoMeter?.avg_resolution_hours || 0);

  const areaCounts = {};
  liveReports.forEach((r) => {
    const area = r.locality || r.city || "Other area";
    areaCounts[area] = (areaCounts[area] || 0) + 1;
  });
  const topAreas = Object.entries(areaCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const categoryCounts = {};
  liveReports.forEach((r) => {
    const c = r.category || "Other";
    categoryCounts[c] = (categoryCounts[c] || 0) + 1;
  });
  const catEntries = Object.entries(categoryCounts).slice(0, 4);
  const maxCat = catEntries.reduce((m, [, v]) => Math.max(m, v), 1);

  return (
    <div className="page">
      <StatusBarTitle title="City intelligence" back={() => go("Home")} />
      <Label>LIVE CIVIC METRICS · SUPABASE</Label>
      <div className="metric-grid">
        <Card>
          <strong>{total}</strong>
          <small>Nearby Reports</small>
        </Card>
        <Card>
          <strong>{resolvedPct}%</strong>
          <small>Resolved</small>
        </Card>
        <Card>
          <strong>{avgHrs > 0 ? `${avgHrs}h` : "—"}</strong>
          <small>Avg Fix</small>
        </Card>
      </div>
      <Card>
        <div className="split">
          <b>REPORTS BY CATEGORY</b>
          <span className="green">Autho-meter {authoMeter?.authority_trust_pct ?? "—"}%</span>
        </div>
        {catEntries.length === 0 ? (
          <p className="muted">No live reports in your area yet.</p>
        ) : (
          <div className="bars">
            {catEntries.map(([cat, count]) => (
              <div key={cat}>
                <i style={{ height: `${Math.round((count / maxCat) * 100)}%` }} />
                <small>{cat.slice(0, 6)}</small>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <b>Where the city needs attention</b>
        {topAreas.length === 0 ? (
          <p className="muted">Waiting for live reports to identify hotspots.</p>
        ) : (
          topAreas.map(([area, count], idx) => (
            <p key={area}>
              {idx + 1} &nbsp; {area} <span className="right">{count} report{count === 1 ? "" : "s"}</span>
            </p>
          ))
        )}
      </Card>
      <p className="hint">Live statistics calculated directly from Supabase reports.</p>
    </div>
  );



}

const CIVIC_PRESETS = [
  { id: "shield", emoji: "🛡️", label: "Guardian" },
  { id: "tree", emoji: "🌳", label: "Eco Citizen" },
  { id: "road", emoji: "🛣️", label: "Road Watcher" },
  { id: "water", emoji: "💧", label: "Water Watch" },
  { id: "light", emoji: "💡", label: "Lightkeeper" },
  { id: "star", emoji: "⭐", label: "City Star" },
  { id: "leaf", emoji: "🍃", label: "Green Voice" },
  { id: "bell", emoji: "🔔", label: "Alert Civic" },
];

function Profile({ go, onLogout, authLoading }) {
  const [profile, setProfile] = useState(null);
  const [loadStatus, setLoadStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");

  // Avatar / profile picture state
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [showPresets, setShowPresets] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState("");
  const fileInputRef = useRef(null);

  const showNotice = (msg) => {
    setAvatarNotice(msg);
    setTimeout(() => setAvatarNotice(""), 3000);
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showNotice("Please select a valid image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showNotice("Image must be smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setAvatarUrl(ev.target.result);
      setShowPresets(false);
      showNotice("Profile photo updated!");
    };
    reader.readAsDataURL(file);
    // Reset so same file can be re-selected
    e.target.value = "";
  };

  const handleRemovePhoto = () => {
    setAvatarUrl(null);
    showNotice("Profile photo removed.");
  };

  const handleSelectPreset = (preset) => {
    setAvatarUrl(`preset:${preset.emoji}`);
    setShowPresets(false);
    showNotice(`Civic avatar "${preset.label}" selected!`);
  };

  useEffect(() => {
    let active = true;



    const loadProfile = async () => {
      if (!isSupabaseConfigured) {
        if (active) {
          setProfile(null);
          setLoadError("Secure profile is unavailable. Check your Supabase configuration.");
          setLoadStatus("error");
        }
        return;
      }

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;

        const user = authData?.user;

        if (!user) {
          throw new Error("Please sign in to view your profile.");
        }

        // Fetch only the authenticated citizen's profile.
        const { data: citizenData, error: citizenError } = await supabase
          .from("citizen_profiles")
          .select("full_name, phone, email, email_verified_at, updated_at")
          .eq("user_id", user.id)
          .maybeSingle();

        if (citizenError) throw citizenError;

        if (!citizenData) {
          throw new Error(
            "Your citizen profile was not found. Please sign in again."
          );
        }

        let trustMeta = { trust_score: 75, true_reports_count: 0, fake_reports_count: 0 };
        try {
          const { data: trustRow } = await supabase
            .from("citizen_profiles")
            .select("trust_score, true_reports_count, fake_reports_count")
            .eq("user_id", user.id)
            .maybeSingle();
          if (trustRow) trustMeta = trustRow;
        } catch {
          // Trust columns optional until admin migration runs.
        }

        const { data: reportsData, error: reportsError } = await supabase
          .from("reports")
          .select("status")
          .eq("user_id", user.id);

        if (reportsError) throw reportsError;

        const userReports = Array.isArray(reportsData)
          ? reportsData
          : [];

        const resolvedCount = userReports.filter(
          report => report.status === "Resolved"
        ).length;

        if (active) {
          setProfile({
            fullName: citizenData.full_name,
            phone: citizenData.phone,
            email: citizenData.email,
            joinedAt: user.created_at,
            reportCount: userReports.length,
            resolvedCount,
            openCount: userReports.length - resolvedCount,
            trustScore: Number(trustMeta.trust_score ?? 75),
            trueReportsCount: Number(trustMeta.true_reports_count ?? 0),
            fakeReportsCount: Number(trustMeta.fake_reports_count ?? 0)
          });

          setLoadError("");
          setLoadStatus("success");
        }

      } catch (error) {
        console.error("Profile loading failed:", error);

        if (active) {
          setProfile(null);
          setLoadError(error.message || "Could not load your profile.");
          setLoadStatus("error");
        }
      }
    };

    loadProfile();
    return () => { active = false; };
  }, []);

  return (
    <div className="page profile-page-container">
      <StatusBarTitle title="Your civic footprint" back={() => go("Home")} />

      <Card className="profile-enhanced-card">
        {/* Profile Picture / Avatar Interface */}
        <div className="profile-avatar-wrapper">
          <div
            className="profile-avatar-interactive"
            onClick={() => fileInputRef.current?.click()}
            title="Click to choose a profile picture"
          >
            {avatarUrl ? (
              avatarUrl.startsWith("preset:") ? (
                <div className="avatar-preset-circle">
                  <span>{avatarUrl.replace("preset:", "")}</span>
                </div>
              ) : (
                <img
                  src={avatarUrl}
                  alt="Citizen Profile"
                  className="avatar-photo-preview"
                />
              )
            ) : (
              <div className="avatar-fallback-initial">
                {(profile?.fullName || "N").charAt(0).toUpperCase()}
              </div>
            )}

            <button
              type="button"
              className="avatar-badge-trigger"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              title="Change profile picture"
              aria-label="Change profile picture"
            >
              <Camera size={14} />
            </button>
          </div>

          {/* Hidden File Picker */}
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleImageSelect}
          />

          {/* Action Controls: Change Photo / Remove / Presets */}
          <div className="avatar-action-controls">
            <button
              type="button"
              className="avatar-btn avatar-btn-primary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={13} />
              <span>{avatarUrl ? "Change photo" : "Upload photo"}</span>
            </button>

            {avatarUrl ? (
              <button
                type="button"
                className="avatar-btn avatar-btn-danger"
                onClick={handleRemovePhoto}
              >
                <Trash2 size={13} />
                <span>Remove</span>
              </button>
            ) : (
              <button
                type="button"
                className={`avatar-btn avatar-btn-secondary ${showPresets ? "active" : ""}`}
                onClick={() => setShowPresets(!showPresets)}
              >
                <Sparkles size={13} />
                <span>Civic avatars</span>
              </button>
            )}
          </div>

          {/* Civic Preset Selection Tray */}
          {showPresets && (
            <div className="avatar-preset-tray">
              <span className="preset-tray-title">Choose Civic Avatar</span>
              <div className="preset-options-grid">
                {CIVIC_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="preset-bubble-btn"
                    onClick={() => handleSelectPreset(p)}
                  >
                    <span className="preset-icon">{p.emoji}</span>
                    <span className="preset-label">{p.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Local Notification Toast */}
          {avatarNotice && (
            <div className="profile-toast-message">
              <CheckCircle2 size={13} />
              <span>{avatarNotice}</span>
            </div>
          )}
        </div>

        {/* Citizen Profile Details */}
        <div className="profile-bio-details">
          <div className="profile-name-heading">
            <h2>
              {profile?.fullName ||
                (loadStatus === "loading" ? "Loading profile..." : "NagrikAI Citizen")}
            </h2>
            <span className="citizen-status-pill">
              <ShieldCheck size={12} />
              <span>Verified Citizen</span>
            </span>
          </div>

          {loadStatus === "success" && (
            <div className="profile-contact-list">
              <div className="profile-info-row">
                <Phone size={12} className="info-icon" />
                <span>{profile.phone}</span>
              </div>
              <div className="profile-info-row">
                <Mail size={12} className="info-icon" />
                <span>{profile.email}</span>
              </div>
              <div className="profile-info-row">
                <Calendar size={12} className="info-icon" />
                <span>
                  Joined {profile.joinedAt
                    ? new Date(profile.joinedAt).toLocaleDateString("en-IN", {
                      month: "long",
                      year: "numeric"
                    })
                    : "October 2026"}
                </span>
              </div>
            </div>
          )}

          {loadStatus === "loading" && <p className="muted">Loading profile details...</p>}
          {loadStatus === "error" && <p className="amber">{loadError}</p>}
        </div>
      </Card>

      {loadStatus === "success" && (
        <Card className="insight" style={{ marginBottom: "10px" }}>
          <div className="split">
            <b>CIVIC REPORTER TRUST %</b>
            <span className={`gt-pill ${profile.trustScore >= 70 ? "green" : profile.trustScore >= 50 ? "amber" : "danger"}`}>
              {profile.trustScore}%
            </span>
          </div>
          <div className="progress" style={{ marginTop: "6px" }}>
            <i style={{ width: `${profile.trustScore}%` }} />
          </div>
          <small className="muted">
            {profile.trueReportsCount} verified true · {profile.fakeReportsCount} flagged fake. True reports raise your trust score.
          </small>
        </Card>
      )}
      {/* Metric Grid with Balanced Spacing */}
      {loadStatus === "success" && (
        <div className="profile-metrics-enhanced">
          <div className="profile-metric-box">
            <span className="metric-number">{profile.reportCount}</span>
            <span className="metric-tag">
              <FileText size={11} />
              <span>Reports</span>
            </span>
          </div>
          <div className="profile-metric-box green-accent">
            <span className="metric-number">{profile.resolvedCount}</span>
            <span className="metric-tag">
              <CheckCircle2 size={11} />
              <span>Resolved</span>
            </span>
          </div>
          <div className="profile-metric-box amber-accent">
            <span className="metric-number">{profile.openCount}</span>
            <span className="metric-tag">
              <Clock3 size={11} />
              <span>In Progress</span>
            </span>
          </div>
        </div>
      )}

      {[
        ["Public help directory", "Public help directory"],
        ["Your reports", "Report history"],
        ["AI conversations", "AI conversations"],
        ["Notifications", "Notifications"],
        ["Accessibility", "Accessibility"],
        ["Privacy & settings", "Privacy & settings"],
        ["Language / English & हिन्दी", "Language"]
      ].map(([x, y]) => (
        <button className="menu-row" key={x} onClick={() => go(y)}>
          {x}<ChevronRight size={16} />
        </button>
      ))}
    </div>
  );
}
function History({ go }) {
  const [reports, setReports] = useState([]);
  const [loadStatus, setLoadStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    const loadReports = async () => {
      if (!isSupabaseConfigured) {
        if (active) {
          setReports([]);
          setLoadError("Secure report history is unavailable. Check Supabase configuration.");
          setLoadStatus("error");
        }
        return;
      }

      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData?.user) throw new Error("Please sign in to view your reports.");

        const { data, error } = await supabase
          .from("reports")
          .select("id, report_number, title, category, status, created_at, locality")
          .eq("user_id", authData.user.id)
          .order("created_at", { ascending: false });

        if (error) throw error;

        if (active) {
          setReports(Array.isArray(data) ? data : []);
          setLoadStatus("success");
        }
      } catch (error) {
        console.error("Report history loading failed:", error);
        if (active) {
          setLoadError(error.message || "Could not load your reports.");
          setLoadStatus("error");
        }
      }
    };

    loadReports();
    return () => { active = false; };
  }, []);

  const resolvedCount = reports.filter(report => report.status === "Resolved").length;
  const openCount = reports.length - resolvedCount;

  return (
    <div className="page">
      <StatusBarTitle title="Your reports" back={() => go("Profile")} />
      {loadStatus === "loading" && <p className="muted">Loading your reports...</p>}
      {loadStatus === "error" && (
        <Card>
          <b className="amber">Unable to load report history</b>
          <p className="muted">{loadError}</p>
        </Card>
      )}
      {loadStatus === "success" && (
        <>
          <Label>{reports.length} REPORTS · {resolvedCount} RESOLVED · {openCount} OPEN</Label>
          {reports.length === 0 ? (
            <div className="empty-state">
              <FileText size={34} />
              <h2>No reports yet.</h2>
              <p>Your submitted reports will appear here.</p>
            </div>
          ) : reports.map(report => (
            <Card key={report.id}>
              <b>{report.title}</b>
              <p className="muted">{report.category} · {report.locality || "Location not saved"}</p>
              <p className={report.status === "Resolved" ? "green" : "amber"}>{report.status}</p>
              <small className="muted">
                {new Date(report.created_at).toLocaleDateString("en-IN", {
                  day: "2-digit", month: "short", year: "numeric"
                })}
                {" · "}#GN-{report.report_number}
              </small>
            </Card>
          ))}
        </>
      )}
      <Button onClick={() => go("Capture report")}>Report something new</Button>
    </div>
  );
}




function Notifications({ go, enabled, setEnabled, liveReports = [], onOpenReportDetails, onClearUnread }) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      const nextItems = [];
      if (isSupabaseConfigured) {
        try {
          const { data: authData } = await supabase.auth.getUser();
          const userId = authData?.user?.id;
          if (userId) {
            try {
              const { data: adminNotes } = await supabase
                .from("user_notifications")
                .select("id, report_id, type, title, body, resolution_photo_path, trust_delta, is_read, created_at")
                .eq("user_id", userId)
                .order("created_at", { ascending: false })
                .limit(15);

              if (Array.isArray(adminNotes) && adminNotes.length > 0) {
                adminNotes.forEach((n) => {
                  nextItems.push({
                    id: `admin-${n.id}`,
                    reportId: n.report_id,
                    title: n.title,
                    body: n.body,
                    resolutionPhotoPath: n.resolution_photo_path,
                    trustDelta: n.trust_delta || 0,
                    isAdminUpdate: true,
                    time: n.created_at
                      ? new Date(n.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
                      : "",
                  });
                });

                const unreadIds = adminNotes.filter((n) => !n.is_read).map((n) => n.id);
                if (unreadIds.length > 0) {
                  supabase
                    .from("user_notifications")
                    .update({ is_read: true })
                    .in("id", unreadIds)
                    .then(() => onClearUnread?.())
                    .catch(() => {});
                }
              }
            } catch {
              // user_notifications table optional before migration
            }
            const { data } = await supabase
              .from("reports")
              .select("id, report_number, title, status, created_at")
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .limit(10);
            if (Array.isArray(data)) {
              data.forEach((r) => {
                nextItems.push({
                  id: `my-${r.id}`,
                  title: `Report #GN-${r.report_number}: ${r.status || "Submitted"}`,
                  body: r.title,
                  time: r.created_at
                    ? new Date(r.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
                    : "",
                });
              });
            }
          }
        } catch {
          // Ignore notification fetch errors and fall back to empty/nearby list.
        }
      }

      if (enabled && Array.isArray(liveReports)) {
        liveReports.slice(0, 5).forEach((r) => {
          nextItems.push({
            id: `near-${r.id}`,
            title: `Nearby: ${r.category || "Civic issue"}`,
            body: r.title,
            time: r.locality || "Nearby",
          });
        });
      }

      if (active) {
        setItems(nextItems);
        setStatus("success");
      }
    };
    loadNotifications();
    return () => { active = false; };
  }, [enabled, liveReports]);

  return (
    <div className="page">
      <StatusBarTitle title="Notifications" back={() => go("Profile")} />
      <Card className="split">
        <b>Nearby alerts</b>
        <button className={`switch ${enabled ? "yes" : ""}`} onClick={() => setEnabled(!enabled)}>
          <i />
        </button>
      </Card>
      <Label>RECENT ACTIVITY</Label>
      {status === "loading" && <p className="muted">Loading notifications...</p>}
      {status === "success" && items.length === 0 && (
        <Card>
          <p className="muted">No notifications yet. Activity on your reports and nearby issues will appear here.</p>
        </Card>
      )}
      {status === "success" && items.map((item) => (
        <Card key={item.id}>
          <b>{item.title}</b>
          <p>{item.body}</p>
          {item.trustDelta ? (
            <span className={`gt-pill ${item.trustDelta > 0 ? "green" : "danger"}`} style={{ display: "inline-block", marginBottom: "6px" }}>
              {item.trustDelta > 0 ? `+${item.trustDelta}% Civic Trust` : `${item.trustDelta}% Civic Trust`}
            </span>
          ) : null}
          {item.resolutionPhotoPath && (
            <div style={{ margin: "8px 0" }}>
              <small className="muted">AUTHORITY REPAIR PHOTO</small>
              <EvidenceImage photoPath={item.resolutionPhotoPath} alt="Resolution proof" maxHeight="160px" />
            </div>
          )}
          <div className="split" style={{ marginTop: "6px" }}>
            {item.time ? <small className="green">{item.time}</small> : <span />}
            {item.reportId && onOpenReportDetails && (
              <button
                type="button"
                className="chip"
                onClick={() => onOpenReportDetails(item.reportId)}
              >
                View issue
              </button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );

}
function Accessibility({ go, values, setValues }) {
  const rows = [["text", "Larger text", "Adjust device's preferred text scale."], ["motion", "Reduce motion", "Keep transitions and animations light."], ["voice", "Voice guidance", "Read civic summaries and key actions aloud."], ["contrast", "High-contrast labels", "Increase contrast on colour indicators."]];
  return <div className="page"><StatusBarTitle title="Made for everyone" back={() => go("Profile")} /><h1>Comfort is not optional.</h1><p className="muted">Tune the interface to how you see, hear and move.</p>{rows.map(([id, title, desc]) => <Card key={id}><div className="split"><b>{title}</b><button className={`switch ${values[id] ? "yes" : ""}`} onClick={() => setValues(v => ({ ...v, [id]: !v[id] }))}><i /></button></div><small className="muted">{desc}</small></Card>)}<Card><b>Road hazard ahead</b><p className="amber">High severity · 240 m away</p><small className="muted">Preview of an accessible alert card</small></Card></div>;
}
function Privacy({ go, privacy, setPrivacy }) {
  return <div className="page"><StatusBarTitle title="Privacy & settings" back={() => go("Profile")} /><Label>YOUR DATA, YOUR CALL</Label><Card><div className="split"><b>Precise location</b><button className={`switch ${privacy ? "yes" : ""}`} onClick={() => setPrivacy(!privacy)}><i /></button></div><p className="muted">Only while capturing a report or requesting a route.</p></Card><Card><div className="split"><b>Anonymous public reports</b><span className="green">On</span></div><p className="muted">Hide your name from the community.</p></Card><Card><div className="split"><b>Personalised AI suggestions</b><span className="muted">Off</span></div><p className="muted">Use saved areas and preferences, not private messages.</p></Card>{["Language / English & \u0939\u093F\u0928\u094D\u0926\u0940", "Accessibility", "Preview offline recovery"].map(x => <button className="menu-row" key={x} onClick={() => go(x === "Accessibility" ? x : "Language")}>{x}<ChevronRight size={16} /></button>)}<p className="hint">Prototype only. No real personal data is collected or transmitted.</p></div>;
}
function Loading({ go }) {
  return <div className="page"><StatusBarTitle title="Syncing your city" back={() => go("Home")} /><Label>GETTING THE LATEST CITY SNAPSHOT</Label>{[1, 2, 3].map(x => <Card key={x}><div className="skeleton long" /><div className="skeleton short" /><div className="skeleton medium" /></Card>)}<h3 className="green center">Connecting the dots...</h3><p className="muted center">Reports, weather and road conditions.<br />Sample data for this prototype.</p><Button onClick={() => go("Home")}>Continue to Home</Button></div>;
}
function Empty({ go }) {
  return <div className="page"><StatusBarTitle title="Your reports" back={() => go("Report history")} /><div className="empty-state"><FileText size={34} /><h2>No reports. Yet.</h2><p>A safer street can start with one well-documented report.</p></div><Button onClick={() => go("Capture report")}>Make your first report</Button><Button secondary onClick={() => go("Explore map")}>Explore issues near you</Button><Card><b>A useful report takes a minute.</b><p className="muted">Add a clear photo, confirm the location, and let AI help with the details.</p></Card></div>;
}
function Offline({ go }) {
  return <div className="page"><StatusBarTitle title="You're offline" back={() => go("Home")} /><div className="offline-icon"><WifiOff size={34} /></div><h1>Signal lost.<br />Your voice isn't.</h1><p className="muted">I couldn't refresh your city feed. Check your connection and try again.</p><Card><b className="green">Last saved snapshot: 09:20 IST</b></Card><Button onClick={() => go("Loading")}>Try again</Button><Button secondary onClick={() => go("Home")}>View saved city snapshot</Button><Card><b>Your draft stays with you.</b><p className="muted">In the production app, pending reports are kept on-device until you reconnect.</p></Card></div>;
}

export default App;





