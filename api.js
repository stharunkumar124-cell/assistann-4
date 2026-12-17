import axios from "axios";

// Override VITE_API_URL in frontend/.env only when using a remote backend.
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const API_URL = (configuredApiUrl || "http://127.0.0.1:5000/api").replace(/\/+$/, "");

const api = axios.create({
  baseURL: API_URL,
  timeout: 90000,
  headers: { Accept: "application/json" }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("study_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      error.userMessage = `Cannot reach backend at ${API_URL}. Start the Flask server and check frontend/.env.`;
    } else {
      error.userMessage = error.response.data?.error || `Request failed (${error.response.status}).`;
    }
    console.error("StudySpace API error:", error.userMessage, error);
    return Promise.reject(error);
  }
);

export default api;
