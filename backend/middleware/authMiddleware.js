import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

const DEV_FALLBACK_SECRET = "fpa_jwt_secret_key_2026_default";

function getJwtSecret() {
  if (process.env.JWT_SECRET && String(process.env.JWT_SECRET).trim()) {
    return String(process.env.JWT_SECRET).trim();
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("JWT_SECRET environment variable must be configured in production.");
  }
  return DEV_FALLBACK_SECRET;
}

export function createSession(role, username) {
  return jwt.sign({ role, username }, getJwtSecret(), { expiresIn: "24h" });
}

export function destroySession(token) {
  // Stateless JWT cleanup placeholder for API compatibility
  return true;
}

export function requireAuth(...allowedRoles) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    let token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token && req.query.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ error: "Not authenticated. Please log in again." });
    }

    try {
      const decoded = jwt.verify(token, getJwtSecret());
      if (allowedRoles.length && !allowedRoles.includes(decoded.role)) {
        return res.status(403).json({ error: "Not authorized for this action." });
      }
      req.session = decoded;
      next();
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired token. Please log in again." });
    }
  };
}
