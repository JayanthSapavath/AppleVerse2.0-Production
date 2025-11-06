import React, { useState } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";

import Navigation from "./components/Navigation";
import TemplateCreator from "./components/TemplateCreator";
import AdminDashboard from "./components/AdminDashboard";

import CreateApple from "./pages/CreateApple";
import SignupLogin from "./pages/SignupLogin";
import LibraryV2 from "./pages/LibraryV2";

import "./App.css";

function App() {
  const [isAdmin, setIsAdmin] = useState(false);

  const handleLogout = () => {
    setIsAdmin(false);
    alert('Logged out successfully');
  };

  return (
    <Router>
      <Navigation
        isAdmin={isAdmin}
        onLogout={handleLogout}
      />

      <Routes>
        {/* Default route redirects to Library */}
        <Route path="/" element={<Navigate to="/library" replace />} />

        {/* Library Page */}
        <Route path="/library" element={<LibraryV2 />} />
        
        {/* Signup/Login Page */}
        <Route path="/signup-login" element={<SignupLogin setIsAdmin={setIsAdmin} />} />

        {/* Create Apple Page */}
        <Route path="/createapple" element={<CreateApple />} />

        {/* Template Creator Page */}
        <Route path="/templates" element={<TemplateCreator />} />

        {/* Admin Dashboard */}
        <Route
          path="/dashboard"
          element={isAdmin ? <AdminDashboard isAdmin={isAdmin} /> : <div>Access Denied</div>}
        />
      </Routes>
    </Router>
  );
}

export default App;
