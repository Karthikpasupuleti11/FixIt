import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export const api = {
  // Session management
  createSession: async () => {
    const response = await axios.post(`${API}/sessions`);
    return response.data;
  },

  getSession: async (sessionId) => {
    const response = await axios.get(`${API}/sessions/${sessionId}`);
    return response.data;
  },

  // Video upload
  uploadVideo: async (sessionId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await axios.post(`${API}/upload-video/${sessionId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  // Device analysis
  analyzeDevice: async (sessionId) => {
    const response = await axios.post(`${API}/analyze-device/${sessionId}`);
    return response.data;
  },

  // Manual upload
  uploadManual: async (sessionId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await axios.post(`${API}/upload-manual/${sessionId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  // Manual search
  searchManual: async (sessionId) => {
    const response = await axios.post(`${API}/search-manual/${sessionId}`);
    return response.data;
  },

  // Diagnosis
  diagnose: async (sessionId) => {
    const response = await axios.post(`${API}/diagnose/${sessionId}`);
    return response.data;
  },

  // Safety check
  safetyCheck: async (sessionId) => {
    const response = await axios.post(`${API}/safety-check/${sessionId}`);
    return response.data;
  },

  // Generate repair steps
  generateRepairSteps: async (sessionId) => {
    const response = await axios.post(`${API}/generate-repair-steps/${sessionId}`);
    return response.data;
  },
};

export default api;
