import { useNavigate, Link } from "react-router-dom";
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { translations, useLanguagePreference } from "../lib/translations";

import CustomTextbox from "../Components/Minor-Components/CustomTextbox";
import CustomGreenButton from "../Components/Minor-Components/CustomGreenButton";
import CustomWhiteButton from "../Components/Minor-Components/CustomWhiteButton";
import Footer from "../Components/Minor-Components/CustomFooter";
import Logo from "../assets/Logo.png";
import backgroundImage from "../assets/adminloginBG.png";

import useApi from "../Components/hooks/useApi";
import useAuth, { getStoredSession } from "../Components/hooks/useAuth";

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [language] = useLanguagePreference();

  const navigate = useNavigate();
  const { request } = useApi();
  const { login } = useAuth();
  const activeTranslations = translations[language] || translations.en;
  const text = activeTranslations.auth?.adminLogin || translations.en.auth.adminLogin;
  const common = activeTranslations.common || translations.en.common;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isLoggingIn) {
      return;
    }

    // Check if an authenticated admin session already exists
    const { token: currentToken, user: currentUser } = getStoredSession();
    if (currentToken && currentUser && currentUser.role === "admin") {
      navigate("/admin/retailers", { replace: true });
      return;
    }

    if (!email.trim()) {
      setLoginError(text.emailRequired);
      return;
    }

    if (!password) {
      setLoginError(text.passwordRequired);
      return;
    }

    setLoginError("");
    setIsLoggingIn(true);

    try {
      const response = await request("/auth/admin/login", {
        method: "POST",
        body: {
          email: email.trim(),
          password,
        },
        throwOnError: true,
      });

      // Prevent concurrent replacement from another account
      const { token: concurrentToken, user: concurrentUser } = getStoredSession();
      if (concurrentToken && concurrentUser) {
        const currentUserId = String(concurrentUser.id || concurrentUser.user_id || "");
        const newUserId = String(response.user?.id || response.user?.user_id || "");
        if (currentUserId && newUserId && currentUserId !== newUserId) {
          navigate("/admin/retailers", { replace: true });
          return;
        }
      }

      login(response.access_token, response.user);

      navigate("/admin/retailers", { replace: true });
    } catch (error) {
      setLoginError(
        error?.message ||
          text.loginError
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="dark-readable-auth min-h-screen flex flex-col">
      <div className="dark-readable-auth-hero relative flex-1 flex items-center justify-center px-6 py-10 overflow-hidden">
        {/* Background image */}
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${backgroundImage})` }}
        />

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B5D1E] to-[#D6A62D] opacity-[0.98]" />

        {/* Back to Home */}
        <CustomWhiteButton
          icon={
            <span className="flex items-center gap-2 px-2 text-sm font-medium whitespace-nowrap">
              <ArrowLeft size={18} />
              {common.backToHome}
            </span>
          }
          className="absolute top-6 left-8 !rounded-full w-auto !p-2 z-10"
          onClick={() => navigate("/")}
        />

        {/* Login Card */}
        <div className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-xl p-6 sm:p-8">
          {/* Logo */}
          <div className="flex items-center justify-center mb-6">
            <img
              src={Logo}
              alt="GrainRise Logo"
              className="h-12 object-contain"
            />
          </div>

          <form className="space-y-3" onSubmit={handleSubmit}>
            {/* Email */}
            <CustomTextbox
              label={text.emailLabel}
              placeholder={text.emailPlaceholder}
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);

                if (loginError) {
                  setLoginError("");
                }
              }}
            />

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">
                  {text.passwordLabel}
                </label>

                <Link
                  to="/forgot-password"
                  className="text-sm text-green-700 font-semibold hover:underline"
                >
                  {text.forgotPassword}
                </Link>
              </div>

              <div className="relative">
                <CustomTextbox
                  placeholder={text.passwordPlaceholder}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);

                    if (loginError) {
                      setLoginError("");
                    }
                  }}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  className="absolute right-4 top-[14px] text-gray-500 hover:text-gray-700"
                  tabIndex={-1}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>

            {/* Login Error */}
            {loginError && (
              <p className="text-sm font-medium text-red-600">
                {loginError}
              </p>
            )}

            {/* Login Button */}
            <CustomGreenButton
              text={isLoggingIn ? text.loggingIn : text.signIn}
              type="submit"
              className="w-full !py-3 !rounded-full mt-5"
            />
          </form>

          <hr className="my-5 border-gray-200" />
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default AdminLogin;