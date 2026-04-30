import jwt, { type Secret, type SignOptions } from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET && process.env.NODE_ENV === "production") {
  throw new Error("JWT_SECRET is required in production");
}

const secret: Secret = JWT_SECRET ?? "dev-only-insecure-secret";

export type JwtPayload = {
  sub: string;
  email: string;
};

const DEFAULT_EXPIRES_SEC = 60 * 60 * 24 * 7; // 7 days

export function signAccessToken(payload: JwtPayload, expiresInSeconds: number = DEFAULT_EXPIRES_SEC): string {
  const options: SignOptions = { expiresIn: expiresInSeconds };
  return jwt.sign({ sub: payload.sub, email: payload.email }, secret, options);
}

export function verifyAccessToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, secret as Secret) as jwt.JwtPayload & JwtPayload;
  if (typeof decoded.sub !== "string" || typeof decoded.email !== "string") {
    throw new Error("Invalid token payload");
  }
  return { sub: decoded.sub, email: decoded.email };
}
