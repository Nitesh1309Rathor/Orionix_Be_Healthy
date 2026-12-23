import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import * as authService from "../services/Auth/auth.service.js";
import * as sessionService from "../services/Auth/session.service.js";
import { readSessionCookie } from "../middlewares/auth.middleware.js";
import { sendVerificationEmail, verifyEmail, verifyEmailOtp } from "../services/Auth/email-verification.service.js";
import prisma from "../lib/prisma.js";
import { requestPasswordReset, resetPassword } from "../services/Auth/password-reset.service.js";

const credentials = z.object({ email: z.string().trim().email().max(254), password: z.string().min(12).max(128) });
const signupSchema = credentials.extend({ name: z.string().trim().min(1).max(100) });
const cookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  const input = z.object({ email: z.string().trim().email().max(254) }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Enter a valid email address." });
  try {
    try { await requestPasswordReset(input.data.email); }
    catch { console.error("Password reset email could not be sent."); }
    res.set("Cache-Control", "no-store");
    return res.json({ message: "If an account exists for this email, a reset link will be sent." });
  } catch (error) { return next(error); }
}

export async function changeForgottenPassword(req: Request, res: Response, next: NextFunction) {
  const input = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password: z.string().min(12).max(128) }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Enter a valid reset link and a password of at least 12 characters." });
  try { await resetPassword(input.data.token, input.data.password); res.clearCookie("session", cookieOptions); res.set("Cache-Control", "no-store"); return res.json({ message: "Password changed. Please sign in." }); }
  catch (error) { return next(error); }
}

export async function signup(req: Request, res: Response, next: NextFunction) {
  const input = signupSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Invalid registration details", errors: input.error.flatten() });
  try {
    const user = await authService.signup(input.data.name, input.data.email, input.data.password);
    let verificationEmailSent = true;
    try { await sendVerificationEmail(user); } catch { verificationEmailSent = false; }
    return res.status(201).json({ user, verificationEmailSent });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return res.status(409).json({ message: "Account already exists" });
    return next(error);
  }
}

export async function resendVerification(_req: Request, res: Response, next: NextFunction) {
  try { await sendVerificationEmail(res.locals.user); return res.json({ message: "If your email needs verification, a code has been sent." }); }
  catch (error) { return next(error); }
}

export async function confirmVerificationOtp(req: Request, res: Response, next: NextFunction) {
  const input = z.object({ code: z.string().regex(/^\d{6}$/) }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Enter the 6-digit verification code." });
  try { await verifyEmailOtp(res.locals.user.id, input.data.code); return res.json({ message: "Email verified." }); }
  catch (error) { return next(error); }
}

export async function changeUnverifiedEmail(req: Request, res: Response, next: NextFunction) {
  const input = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Enter a valid email and your current password." });
  try {
    const user = await authService.changeUnverifiedEmail(res.locals.user.id, input.data.email, input.data.password);
    let verificationEmailSent = true;
    try { await sendVerificationEmail(user); } catch { verificationEmailSent = false; }
    return res.json({ user, verificationEmailSent });
  } catch (error) { return next(error); }
}

export async function changeName(req: Request, res: Response, next: NextFunction) {
  const input = z.object({ name: z.string().trim().min(1).max(100) }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Enter a valid name." });
  try {
    const user = await prisma.user.update({ where: { id: res.locals.user.id }, data: { name: input.data.name }, select: authService.publicUser });
    return res.json({ user });
  } catch (error) { return next(error); }
}

export async function confirmVerification(req: Request, res: Response, next: NextFunction) {
  const input = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "This verification link is invalid or expired." });
  try { await verifyEmail(input.data.token); return res.json({ message: "Email verified. You can now check out." }); }
  catch (error) { return next(error); }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  const input = credentials.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Invalid login details" });
  try {
    const user = await authService.login(input.data.email, input.data.password);
    if (!user) return res.status(401).json({ message: "Invalid email or password" });
    const token = await sessionService.createSession(user.id);
    res.cookie("session", token, { ...cookieOptions, maxAge: sessionService.SESSION_MS });
    return res.json({ user });
  } catch (error) {
    return next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const token = readSessionCookie(req);
    if (token) await sessionService.deleteSession(token);
    res.clearCookie("session", cookieOptions);
    return res.json({ message: "Logged out" });
  } catch (error) {
    return next(error);
  }
}

export function me(_req: Request, res: Response) {
  return res.json({ user: res.locals.user });
}
