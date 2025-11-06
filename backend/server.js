import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path from "path";
import bcrypt from "bcrypt";
import multer from "multer";
import { fileURLToPath } from "url";
import { dirname } from "path";
import fs from "fs";

import { handleSignupRequest } from "./signupHandler.js";
import {
  Admin,
  listPendingRequests,
  listActiveAdmins,
  listRejectedRequests,
  approveRequest,
  rejectRequest,
  revokeAccess,
  reinstateRequest,
} from "./adminHandler.js";
import { collectLocalData } from "./dataHandler.js";

dotenv.config();

// Fix __dirname for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Express setup
const app = express();

// CORS middleware - must be before routes
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';

app.use((req, res, next) => {
  const origin = req.headers.origin;
  // allow only the intended origin in dev
  if (origin === FRONTEND_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// JSON parsing middleware
app.use(express.json({ limit: '2mb' }));

// MongoDB connection - MANDATORY
// Server will wait for MongoDB to be available
let mongoConnected = false;
const MAX_RETRIES = 10;
const RETRY_DELAY = 3000; // 3 seconds

const connectMongoDB = async (retryCount = 0) => {
  try {
    await mongoose.connect("mongodb://localhost:27017/appleverse", {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 5000,
    });
    mongoConnected = true;
    console.log("Connected to MongoDB (appleverse)");
    return true;
  } catch (err) {
    if (retryCount < MAX_RETRIES) {
      console.warn(`MongoDB connection failed (attempt ${retryCount + 1}/${MAX_RETRIES}):`, err.message);
      console.log(`Retrying in ${RETRY_DELAY / 1000} seconds...`);
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
      return connectMongoDB(retryCount + 1);
    } else {
      console.error("Failed to connect to MongoDB after", MAX_RETRIES, "attempts");
      console.error("MongoDB is MANDATORY. Please ensure MongoDB is running on localhost:27017");
      console.error("Server will not start without MongoDB");
      process.exit(1);
    }
  }
};

// Handle MongoDB connection events
mongoose.connection.on('error', (err) => {
  console.error("MongoDB connection error:", err.message);
  mongoConnected = false;
  // Attempt to reconnect
  mongoose.connection.close().then(() => {
    console.log("🔄 Attempting to reconnect to MongoDB...");
    connectMongoDB();
  });
});

mongoose.connection.on('disconnected', () => {
  if (mongoConnected) {
    mongoConnected = false;
    console.warn("MongoDB disconnected - attempting to reconnect...");
    connectMongoDB();
  }
});

mongoose.connection.on('reconnected', () => {
  mongoConnected = true;
    console.log("Reconnected to MongoDB");
});

// Multer setup for images
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, "images")),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext);
    cb(null, `${base}-${Date.now()}${ext}`);
  },
});
const upload = multer({ storage });

// ----------------------
// Routes
// ----------------------

// Health check
app.get('/health', (_req, res) => res.json({ ok: true }));

// Root
app.get("/", (req, res) => res.send("Appleverse API is running!"));

// Signup
app.post("/signup-request", handleSignupRequest);

// Admin login
app.post("/admin/login", async (req, res) => {
  try {
    if (!mongoConnected) {
      return res.status(503).json({ error: "Database unavailable. Reconnecting to MongoDB..." });
    }
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email });
    if (!admin) return res.status(401).json({ error: "Invalid credentials" });

    const match = await bcrypt.compare(password, admin.password);
    if (!match) return res.status(401).json({ error: "Invalid credentials" });

    res.json({ token: "fake-jwt-token", message: "Login successful" });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Server Error" });
  }
});

// Admin actions (example routes)
app.get("/admins/pending", listPendingRequests);
app.get("/admins/active", listActiveAdmins);
app.get("/admins/rejected", listRejectedRequests);

app.post("/admins/approve", approveRequest);
app.post("/admins/reject", rejectRequest);
app.post("/admins/revoke", revokeAccess);
app.post("/admins/reinstate", reinstateRequest);

// Varieties endpoint - fetches from local data files
app.get("/api/varieties", async (req, res) => {
  try {
    console.log("📥 /api/varieties requested");
    const searchTerm = (req.query.search || "").trim();
    let data = collectLocalData();
    
    // Filter by search term if provided
    if (searchTerm) {
      const rx = new RegExp(searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      data = data.filter(row => 
        (row.ACNO && rx.test(row.ACNO)) ||
        (row.ACCESSION && rx.test(row.ACCESSION)) ||
        (row.CULTIVAR_NAME && rx.test(row.CULTIVAR_NAME)) ||
        (row.E_ORIGIN_CITY && rx.test(row.E_ORIGIN_CITY)) ||
        (row.E_PEDIGREE && rx.test(row.E_PEDIGREE))
      );
      console.log(`🔍 Filtered to ${data.length} records by search: "${searchTerm}"`);
    }
    
    console.log(`Returning ${data.length} records`);
    res.json(Array.isArray(data) ? data : []);
  } catch (error) {
    console.error("Error fetching varieties:", error.message);
    res.json([]);
  }
});

// Suggestions endpoint for autocomplete
app.get("/api/suggest", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    if (!q) return res.json([]);

    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const allData = collectLocalData();
    
    const seen = new Set();
    const suggestions = [];

    // Helper to add unique suggestions
    const pick = (label, value, kind) => {
      if (!value) return;
      const key = `${kind}:${value}`.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      suggestions.push({ label, value, kind });
    };

    // Filter and collect suggestions
    for (const row of allData) {
      const matches = (row.ACNO && rx.test(row.ACNO)) ||
                     (row.ACCESSION && rx.test(row.ACCESSION)) ||
                     (row.CULTIVAR_NAME && rx.test(row.CULTIVAR_NAME)) ||
                     (row.E_ORIGIN_CITY && rx.test(row.E_ORIGIN_CITY)) ||
                     (row.E_PEDIGREE && rx.test(row.E_PEDIGREE));
      
      if (matches) {
        pick(row.CULTIVAR_NAME, row.CULTIVAR_NAME, "cultivar");
        pick(row.ACCESSION, row.ACCESSION, "accession");
        pick(String(row.ACNO), String(row.ACNO), "acno");
        pick(row.E_ORIGIN_CITY, row.E_ORIGIN_CITY, "city");
        pick(row.E_PEDIGREE, row.E_PEDIGREE, "pedigree");
        if (suggestions.length >= 24) break;
      }
    }

    res.json(suggestions.slice(0, 8));
  } catch (err) {
    console.error("suggest error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Serve images from both possible locations
const imgDir1 = path.join(__dirname, 'data', 'images'); // backend/data/images
const imgDir2 = path.join(__dirname, 'images');         // backend/images

app.use('/images', (req, res, next) => {
  express.static(imgDir1, { fallthrough: true })(req, res, (err) => {
    if (err) return next(err);
    express.static(imgDir2, { fallthrough: true })(req, res, next);
  });
});

// Also serve data folder for any files there
app.use("/data", express.static(path.join(__dirname, "data")));

// Add process error handlers to prevent crashes
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  // Don't exit - let server continue running
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  // Don't exit - let server continue running
  // Only exit for truly critical errors
  if (error.code === 'EADDRINUSE') {
    console.error('Port already in use. Exiting...');
    process.exit(1);
  }
});

// Start server - Wait for MongoDB first, then start listening
const PORT = Number(process.env.PORT) || 5001;

const startServer = async () => {
  try {
    // Wait for MongoDB connection before starting server
    console.log("🔌 Connecting to MongoDB (mandatory)...");
    await connectMongoDB();
    
    // MongoDB is connected, now start the server
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      console.log(`Data API: http://localhost:${PORT}/api/varieties`);
      console.log(`MongoDB is connected and required`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
