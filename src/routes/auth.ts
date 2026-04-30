import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { signAccessToken } from "../lib/jwt.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

const emailSchema = z.string().email().max(255);

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password is too long");

const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(72),
});

function body(user: { id: string; email: string }, token: string) {
  return { token, user: { id: user.id, email: user.email } };
}

router.post("/signup", validateBody(signupSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof signupSchema>;
    const normalized = email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: normalized } });

    if (existing?.passwordHash) {
      res.status(409).json({
        error: "EmailTaken",
        message: "An account with this email already exists. Sign in instead.",
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    if (existing && !existing.passwordHash) {
      const user = await prisma.user.update({
        where: { id: existing.id },
        data: { passwordHash },
      });
      const token = signAccessToken({ sub: user.id, email: user.email });
      res.status(200).json(body(user, token));
      return;
    }

    const user = await prisma.user.create({
      data: { email: normalized, passwordHash },
    });
    const token = signAccessToken({ sub: user.id, email: user.email });
    res.status(201).json(body(user, token));
  } catch (e) {
    next(e);
  }
});

router.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const normalized = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email: normalized } });

    if (!user?.passwordHash) {
      res.status(401).json({
        error: "InvalidCredentials",
        message: "Invalid email or password, or you still need to create an account.",
      });
      return;
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: "InvalidCredentials", message: "Invalid email or password" });
      return;
    }

    const token = signAccessToken({ sub: user.id, email: user.email });
    res.status(200).json(body(user, token));
  } catch (e) {
    next(e);
  }
});

router.get("/me", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) {
      res.status(401).json({ error: "Unauthorized", message: "User no longer exists" });
      return;
    }
    res.json({ user });
  } catch (e) {
    next(e);
  }
});

export default router;
