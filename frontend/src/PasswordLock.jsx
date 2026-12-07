import React, { useState } from "react";
import "./PasswordLock.css";

const APP_PASSWORD = "KANDHAN@123";

export default function PasswordLock({ children }) {
  const [unlocked, setUnlocked] = useState(
    sessionStorage.getItem("kandhan_unlocked") === "true"
  );
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function handleLogin(e) {
    e.preventDefault();

    if (password === APP_PASSWORD) {
      sessionStorage.setItem("kandhan_unlocked", "true");
      setUnlocked(true);
    } else {
      setError("Incorrect password. Try again.");
      setPassword("");
    }
  }

  if (unlocked) return children;

  return (
    <div className="lock-screen">
      <form className="lock-card" onSubmit={handleLogin}>
        
        <img
          src="/assets/kandhan-logo.png"
          alt="Kandhan Beverages Logo"
          className="kandhan-login-logo"
        />
        <h1>KANDHAN BEVERAGES</h1>
        <p>Secure Business Access</p>
        <input
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
        />
        {error && <div className="lock-error">{error}</div>}
        <button type="submit">UNLOCK DASHBOARD</button>
        <small>Authorized Access Only</small>
      </form>
    </div>
  );
}
