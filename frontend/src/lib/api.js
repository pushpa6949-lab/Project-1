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
