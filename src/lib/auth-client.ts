"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Browser auth client (Better Auth). Use from Client Components:
 *
 *   authClient.signUp.email({ name, email, password })
 *   authClient.signIn.email({ email, password })
 *   authClient.signIn.social({ provider: "google", callbackURL: "/checkout" })
 *   authClient.signOut()
 *   authClient.useSession()               // { data: { user, session } | null, isPending }
 *   authClient.requestPasswordReset({ email, redirectTo: "/reset-password" })
 *   authClient.resetPassword({ newPassword, token })
 *   authClient.deleteUser()               // customer deletes their account and data
 *
 * With Turnstile on, pass the widget token as a header:
 *   authClient.signIn.email({ email, password }, { headers: { "x-captcha-response": token } })
 *
 * After any successful sign-in call `mergeGuestState()` from src/lib/account.ts.
 */
export const authClient = createAuthClient();
