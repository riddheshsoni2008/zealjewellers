"use server";

import { signIn, signOut } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import {
  loginSchema,
  LoginInput,
  resetPasswordSchema,
  ResetPasswordInput,
  registerSchema,
  RegisterInput,
} from "@/lib/validators/auth";
import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

function getDatabaseErrorMessage(error: unknown, fallback: string): string {
  const errMsg =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  if (errMsg.includes("MONGODB_URI is not configured")) {
    return "Database URI (MONGODB_URI) is missing in Vercel environment variables.";
  }
  if (errMsg.includes("ENOTFOUND") || errMsg.includes("querySrv")) {
    return "Cannot reach the MongoDB server. Check if your MongoDB Atlas cluster is paused or the connection URI is valid.";
  }
  if (
    errMsg.includes("Authentication failed") ||
    errMsg.includes("bad auth") ||
    errMsg.toLowerCase().includes("auth failed")
  ) {
    return "Database authentication failed. Check MongoDB username/password in Vercel MONGODB_URI.";
  }
  if (
    errMsg.includes("timed out") ||
    errMsg.includes("ETIMEDOUT") ||
    errMsg.includes("serverSelectionTimeout") ||
    errMsg.includes("MongooseServerSelectionError") ||
    errMsg.includes("Could not connect") ||
    errMsg.includes("SSL") ||
    errMsg.includes("tlsv1")
  ) {
    return "Database connection timed out. Check MongoDB Atlas Network Access (allow 0.0.0.0/0 for Vercel) and cluster status.";
  }
  if (errMsg.includes("ECONNREFUSED")) {
    return "Database connection refused. Check MONGODB_URI and ensure the database server is running.";
  }
  if (errMsg.includes("duplicate key") || errMsg.includes("E11000")) {
    return "An account with this email already exists.";
  }

  return errMsg ? `${fallback} (${errMsg})` : fallback;
}

export async function loginUser(values: LoginInput): Promise<ActionResult<string>> {
  const validated = loginSchema.safeParse(values);
  if (!validated.success) {
    return {
      success: false,
      error: validated.error.errors[0]?.message || "Invalid input data",
    };
  }

  try {
    await signIn("credentials", {
      email: validated.data.email.toLowerCase().trim(),
      password: validated.data.password,
      redirectTo: "/dashboard",
    });
    return { success: true, data: "Logged in successfully" };
  } catch (error: any) {
    // CRITICAL: Re-throw redirect errors FIRST — this is how Next.js 15 handles
    // successful server-side redirects. If we don't re-throw, the redirect is swallowed.
    if (error?.digest?.includes("NEXT_REDIRECT")) {
      throw error;
    }
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        return {
          success: false,
          error: "Invalid email or password. Please check your credentials.",
        };
      }
      const causeErr =
        (error.cause as { err?: unknown } | undefined)?.err ??
        error.cause ??
        error;
      console.error("Login auth error:", error.type, causeErr);
      return {
        success: false,
        error: getDatabaseErrorMessage(
          causeErr,
          "Authentication failed. Please try again."
        ),
      };
    }
    console.error("Login error:", error);
    return {
      success: false,
      error: getDatabaseErrorMessage(
        error,
        "An unexpected error occurred during login"
      ),
    };
  }
}

export async function resetUserPassword(
  values: ResetPasswordInput
): Promise<ActionResult<string>> {
  const validated = resetPasswordSchema.safeParse(values);
  if (!validated.success) {
    return {
      success: false,
      error: validated.error.errors[0]?.message || "Invalid input data",
    };
  }

  try {
    await connectDB();
    const normalizedEmail = validated.data.email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select("_id").lean();
    if (!user) {
      return {
        success: false,
        error: "No account found matching this email address",
      };
    }

    const hashedPassword = await bcrypt.hash(validated.data.newPassword, 10);
    // Use $set via findByIdAndUpdate so only passwordHash is modified and
    // unrelated fields on existing user documents are never altered or blocked by validation.
    await User.findByIdAndUpdate(
      user._id,
      { $set: { passwordHash: hashedPassword } },
      { new: false }
    );

    return {
      success: true,
      data: "Password set successfully! You can now sign in with your new password.",
    };
  } catch (error) {
    console.error("Reset password error:", error);
    return {
      success: false,
      error: getDatabaseErrorMessage(
        error,
        "Failed to reset password. Please try again."
      ),
    };
  }
}

export async function registerUser(
  values: RegisterInput
): Promise<ActionResult<string>> {
  const validated = registerSchema.safeParse(values);
  if (!validated.success) {
    return {
      success: false,
      error: validated.error.errors[0]?.message || "Invalid input data",
    };
  }

  try {
    await connectDB();
    const existing = await User.findOne({ email: validated.data.email.toLowerCase().trim() });
    if (existing) {
      return {
        success: false,
        error: "An account with this email already exists.",
      };
    }

    const hashedPassword = await bcrypt.hash(validated.data.password, 10);
    await User.create({
      name: validated.data.name.trim(),
      email: validated.data.email.toLowerCase().trim(),
      passwordHash: hashedPassword,
      role: validated.data.role || "admin",
    });

    return {
      success: true,
      data: "Account created successfully! You can now sign in.",
    };
  } catch (error: any) {
    console.error("Register user error:", error?.message || error);
    console.error("Full error details:", JSON.stringify(error, Object.getOwnPropertyNames(error || {}), 2));

    return {
      success: false,
      error: getDatabaseErrorMessage(
        error,
        "Registration failed: Unable to connect to server. Please try again in a moment."
      ),
    };
  }
}

export async function logoutUser(): Promise<ActionResult<string>> {
  try {
    await signOut({ redirect: false });
    return { success: true, data: "Logged out successfully" };
  } catch (error) {
    return { success: false, error: "Failed to log out" };
  }
}
