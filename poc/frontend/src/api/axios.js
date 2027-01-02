
import axios from "axios";

const API = axios.create({
  baseURL: "https://smart-enquiry-backend.onrender.com",
  headers: {
    "Content-Type": "application/json",
  },
});

export default API;
