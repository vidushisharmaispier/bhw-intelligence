"use server";

import { redirect } from "next/navigation";
import { login, logout } from "@/lib/auth";

export type LoginState = { message: string; email: string } | null;

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { message: "Enter your email and password.", email };
  const result = await login(email, password);
  if (!result.ok) return { message: result.message, email };
  redirect("/threads");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
