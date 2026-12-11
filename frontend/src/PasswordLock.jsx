import React, { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import "./PasswordLock.css";

export default function PasswordLock({ children }) {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setError(error.message);
      setSession(data?.session ?? null);
      setChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
        setChecking(false);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) setError(error.message);
    setLoading(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  if (checking) {
    return <div className="lock-screen">Checking secure access...</div>;
  }

  if (session) {
    return (
      <>
        <div style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: "12px",
          padding: "8px 16px",
          background: "#101a2a",
          color: "#fff",
          fontSize: "13px"
        }}>
          <span>{session.user.email}</span>
          <button onClick={handleLogout}>Logout</button>
        </div>
        {children}
      </>
    );
  }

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
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          autoComplete="username"
          required
        />

        <input
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />

        {error && <div className="lock-error">{error}</div>}

        <button type="submit" disabled={loading}>
          {loading ? "SIGNING IN..." : "LOGIN TO DASHBOARD"}
        </button>

        <small>Authorized Access Only</small>
      </form>
    </div>
  );
}
