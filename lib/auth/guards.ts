import "server-only";

import { notFound, redirect } from "next/navigation";

import { resolveLocale } from "@/lib/locale";

import { buildLoginPath } from "./redirects";
import { getCurrentUser, type AuthUser } from "./session";

/**
 * Route-level guards for server components. Every data-access function also
 * enforces authorization server-side, so these guards are the redirect/404
 * layer rather than the only boundary.
 */
export async function requireStudent(
  locale: string,
  nextPath = `/${locale}/student`,
): Promise<AuthUser> {
  const user = await getCurrentUser();
  const safeLocale = resolveLocale(locale);

  if (!user) {
    redirect(buildLoginPath(safeLocale, nextPath));
  }

  if (user.role === "ADMIN") {
    redirect(`/${safeLocale}/admin`);
  }

  if (user.role !== "STUDENT") {
    notFound();
  }

  return user;
}

/**
 * Guard used by student data access. Besides authentication and role checks,
 * it sends students holding a temporary password to the account page until
 * they set their own password.
 */
export async function requireStudentAccess(
  locale: string,
  nextPath = `/${locale}/student`,
): Promise<AuthUser> {
  const user = await requireStudent(locale, nextPath);

  if (user.mustChangePassword) {
    redirect(`/${locale}/student/account?password=required`);
  }

  return user;
}

export async function requireAdmin(
  locale: string,
  nextPath = `/${locale}/admin`,
): Promise<AuthUser> {
  const user = await getCurrentUser();
  const safeLocale = resolveLocale(locale);

  if (!user) {
    redirect(buildLoginPath(safeLocale, nextPath));
  }

  if (user.role === "STUDENT") {
    redirect(`/${safeLocale}/dashboard`);
  }

  if (user.role !== "ADMIN") {
    notFound();
  }

  return user;
}

/** For server actions: returns null instead of redirecting. */
export async function getActiveStudent(): Promise<AuthUser | null> {
  const user = await getCurrentUser();
  return user && user.role === "STUDENT" && user.status === "ACTIVE" ? user : null;
}

/** For server actions: returns null instead of redirecting. */
export async function getActiveAdmin(): Promise<AuthUser | null> {
  const user = await getCurrentUser();
  return user && user.role === "ADMIN" && user.status === "ACTIVE" ? user : null;
}
