import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: API,
  withCredentials: true, // send session cookies for Google OAuth
});

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("ayur_token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export const formatINR = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

/** Safely extract an error message string from any axios error (handles FastAPI 422 array). */
export const errMsg = (e, fallback = "Something went wrong") => {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || JSON.stringify(x)).join(", ");
  if (d && typeof d === "object") return d.msg || JSON.stringify(d);
  return e?.message || fallback;
};
