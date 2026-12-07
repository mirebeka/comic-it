// frontend/src/lib/api.js
import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:5000", // ha a backend máshol fut, ezt írd át
});

// Interceptor → minden request előtt hozzácsapjuk a tokent
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
