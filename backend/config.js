// Use one origin for React, API cookies and the Google sign-in callback.
export const frontend = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173";
export const googleRedirect = process.env.GOOGLE_REDIRECT_URI || frontend + "/api/auth/google/callback";
