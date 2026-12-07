import "./Login.css";
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { PICK_OPTIONS } from "../lib/avatars";
import PasswordField from "../components/PasswordField";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [resendInfo, setResendInfo] = useState("");
  const [resendError, setResendError] = useState("");
  const [resending, setResending] = useState(false);

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetInfo, setResetInfo] = useState("");
  const [resetError, setResetError] = useState("");
  const [sendingReset, setSendingReset] = useState(false);

  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const v = new URLSearchParams(location.search).get("verified"); // '1' | 'expired' | 'already' | 'invalid' | 'error'

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setResendInfo("");
    setResendError("");
    setIsSubmitting(true);

    try {
      const resp = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      // --- Biztos parsing: előbb text, aztán try-parse JSON ---
      const raw = await resp.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {}

      // --- Hibakezelés: most már VAN data ---
      if (!resp.ok) {
        if (resp.status === 404) {
          setError(data.message || "No account with this email.");
        } else if (resp.status === 401) {
          setError(data.message || "Invalid email or password.");
        } else if (resp.status === 403) {
          setError(
            data.message || "Email not verified. Please check your inbox."
          );
        } else {
          setError(data.message || "Login failed.");
        }
        return;
      }

      // --- Sikeres login ---
      localStorage.setItem("token", data.token);

      if (data?.user?.avatar_url) {
        localStorage.setItem("avatar_url", data.user.avatar_url);
        window.dispatchEvent(new Event("profile-updated")); // Header azonnal frissül
      } else {
        localStorage.removeItem("avatar_url");
        window.dispatchEvent(new Event("profile-updated"));
      }

      window.dispatchEvent(new Event("auth-changed"));

      // --- Első belépés? Avatar választó ---
      if (data.needsAvatar) {
        // biztos, ami biztos: üresítsük, hogy a header defaultot mutasson
        localStorage.removeItem("avatar_url");
        window.dispatchEvent(new Event("profile-updated"));
        setShowAvatarPicker(true);
        return;
      }

      navigate("/");
    } catch (err) {
      setError("Network error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAvatarSelect = async (url) => {
    try {
      const token = localStorage.getItem("token");
      const r = await fetch("/api/user/avatar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ avatarUrl: url }),
      });

      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        alert(d.message || `Could not save avatar. (HTTP ${r.status})`);
        return;
      }

      // opcionális: azonnali megjelenítéshez el is teheted localStorage-ba
      localStorage.setItem("avatar_url", url);
      localStorage.setItem("selectedAvatar", url);

      // jelezzük, hogy a profil frissült (Header fel tud készülni)
      window.dispatchEvent(new Event("profile-updated"));

      setShowAvatarPicker(false);
      navigate("/");
    } catch (e) {
      alert("Network error.");
    }
  };

  const handleResendVerification = async () => {
    setResendInfo("");
    setResendError("");
    if (!email) {
      setResendError("Please enter your email above first.");
      return;
    }
    try {
      setResending(true);
      // ha szeretnéd fetch helyett:
      // const r = await api.post('/api/resend-verification', { email });
      const r = await fetch("/api/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok /* || r.status===200 ha api.post-ot használsz */) {
        setResendInfo(
          "Verification email sent. Please check your inbox (or Spam/Promotions)."
        );
      } else {
        setResendError(d.message || "Could not resend verification email.");
      }
    } catch {
      setResendError("Network error.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="login-wrapper">
      <h1 className="login-title">
        Log in to your
        <br />
        account
      </h1>
      {/* VERIFY üzenetek */}
      {v === "1" && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            border: "2px solid #111",
            borderRadius: 12,
            background: "#eaffea",
            fontWeight: 800,
          }}
        >
          Email verified. You can sign in now.
        </div>
      )}
      {v === "already" && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            border: "2px solid #111",
            borderRadius: 12,
            background: "#fffbe6",
            fontWeight: 800,
          }}
        >
          This email is already verified. Please sign in.
        </div>
      )}
      {v === "expired" && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            border: "2px solid #111",
            borderRadius: 12,
            background: "#ffeaea",
            fontWeight: 800,
          }}
        >
          The verification link has expired. Please request a new one on the
          Sign up page.
        </div>
      )}
      {(v === "invalid" || v === "error") && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            border: "2px solid #111",
            borderRadius: 12,
            background: "#ffeaea",
            fontWeight: 800,
          }}
        >
          Invalid verification link. Please sign up again or resend the email.
        </div>
      )}

      {/* Resend feedback messages */}
      {resendInfo && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            border: "2px solid #111",
            borderRadius: 12,
            background: "#eaffea",
            fontWeight: 800,
          }}
        >
          {resendInfo}
        </div>
      )}
      {resendError && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            border: "2px solid #111",
            borderRadius: 12,
            background: "#ffeaea",
            fontWeight: 800,
          }}
        >
          {resendError}
        </div>
      )}

      <form className="login-form" onSubmit={handleSubmit}>
        <input
          type="email"
          placeholder="e-mail"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        {/* Resend verification button (only when link was invalid/expired/error) */}
        {(v === "expired" || v === "invalid" || v === "error") && (
          <button
            type="button"
            className="btn"
            onClick={handleResendVerification}
            disabled={resending}
            style={{ margin: "8px 0 12px" }}
          >
            {resending ? "Sending…" : "Resend verification email"}
          </button>
        )}

        <PasswordField
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="password"
        />
        <div className="login-forgot" onClick={() => setShowResetModal(true)}>
          I forgot my password
        </div>

        <button
          type="submit"
          className="btn btn-red form-btn"
          disabled={isSubmitting}
        >
          {isSubmitting ? "LOGGING IN…" : "LOG IN"}
        </button>
      </form>
      {showResetModal && (
        <div className="reset-overlay">
          <div className="reset-modal">
            <button
              className="reset-close"
              onClick={() => setShowResetModal(false)}
              aria-label="Close"
            >
              ×
            </button>

            <h2>Reset your password</h2>
            <p>
              Enter your registered e-mail address and we’ll send you a reset
              link.
            </p>

            {resetInfo && <div className="reset-info">{resetInfo}</div>}
            {resetError && <div className="reset-error">{resetError}</div>}

            <input
              type="email"
              placeholder="your e-mail"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              required
            />

            <button
              className="btn btn-yellow"
              disabled={sendingReset}
              onClick={async () => {
                setResetInfo("");
                setResetError("");
                if (!resetEmail) {
                  setResetError("Please enter your e-mail.");
                  return;
                }
                try {
                  setSendingReset(true);
                  const r = await fetch("/api/request-password-reset", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: resetEmail }),
                  });
                  const d = await r.json().catch(() => ({}));
                  if (r.ok) {
                    setResetInfo(
                      "A password reset link has been sent to your e-mail."
                    );
                  } else {
                    setResetError(d.message || "Could not send reset e-mail.");
                  }
                } catch {
                  setResetError("Network error.");
                } finally {
                  setSendingReset(false);
                }
              }}
            >
              {sendingReset ? "Sending…" : "Get a new password"}
            </button>
          </div>
        </div>
      )}

      {showAvatarPicker && (
        <div className="avatar-picker-overlay">
          <div className="avatar-picker-modal">
            <button
              className="close-avatar-modal"
              onClick={() => setShowAvatarPicker(false)}
              aria-label="Close"
            >
              ×
            </button>

            <h2>Choose your avatar</h2>

            <div className="avatar-grid">
              {PICK_OPTIONS.map((src) => (
                <img
                  key={src}
                  src={src} // <- itt kapja meg a src-t a map paraméterből
                  alt="Avatar option"
                  className="avatar-option"
                  onClick={() => handleAvatarSelect(src)} // a plain képet adod tovább
                  draggable={false}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
