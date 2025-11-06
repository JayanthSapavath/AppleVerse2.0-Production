import React from 'react';
import { Apple, Package, LogIn, LayoutDashboard, LogOut } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

const Navigation = ({ isAdmin, onLogout }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Helper to check if a path is active
  const isActivePath = (target) => {
    // treat subroutes like /library/123 as active for /library
    return pathname === target || pathname.startsWith(target + '/');
  };

  const tabs = [
    { id: 'library', label: 'Library', icon: Package, route: '/library' },
  ];

  const handleSignupLogin = () => {
    navigate('/signup-login');
  };

  return (
    <nav className="navigation">
      <div className="nav-container">
        {/* Logo/Brand */}
        <div className="nav-brand">
          <Apple size={28} className="brand-icon" />
          <span className="brand-text">AppleVerse 2.0</span>
        </div>

        {/* Main Navigation Tabs */}
        <div className="nav-tabs">
          {tabs.map((tab) => {
            const IconComponent = tab.icon;
            const isActive = isActivePath(tab.route);
            return (
              <NavLink
                key={tab.id}
                to={tab.route}
                className={`nav-tab ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <IconComponent size={18} />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
          {/* Dashboard tab - only shown when admin is logged in */}
          {isAdmin && (
            <NavLink
              to="/dashboard"
              className={`nav-tab ${isActivePath('/dashboard') ? 'active' : ''}`}
              aria-current={isActivePath('/dashboard') ? 'page' : undefined}
            >
              <LayoutDashboard size={18} />
              <span>Dashboard</span>
            </NavLink>
          )}
        </div>

        {/* Signup/Login or Logout Button */}
        <div className="nav-actions">
          {isAdmin ? (
            <button
              className="admin-login-btn"
              onClick={onLogout}
              title="Logout"
            >
              <LogOut size={18} />
              <span>Logout</span>
            </button>
          ) : (
            <button
              className="admin-login-btn"
              onClick={handleSignupLogin}
              title="Signup or Login"
            >
              <LogIn size={18} />
              <span>Signup/Login</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navigation;
