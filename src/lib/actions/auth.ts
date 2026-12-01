"use server";

import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { isRedirectError, safeCallbackPath } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export type AuthState = { error: string | null };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signInAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim();
  const password = String(formData.get("password") ?? "");
  const callbackUrl = safeCallbackPath(String(formData.get("callbackUrl") ?? "/"));

  if (!email || !password) return { error: "Enter your email and password." };

  try {
    await signIn("credentials", { email, password, redirectTo: callbackUrl });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (error instanceof AuthError) return { error: "Email or password is incorrect." };
    throw error;
  }
  return { error: null };
}

export async function signUpAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim();
  const password = String(formData.get("password") ?? "");
  const callbackUrl = safeCallbackPath(String(formData.get("callbackUrl") ?? "/"));

  if (name.length < 1 || name.length > 60) return { error: "Enter your name." };
  if (!emailPattern.test(email)) return { error: "Enter a valid email." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };

  try {
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: await bcrypt.hash(password, 12),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "An account with that email already exists." };
    }
    throw error;
  }

  try {
    await signIn("credentials", { email, password, redirectTo: callbackUrl });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    throw error;
  }
  return { error: null };
}
