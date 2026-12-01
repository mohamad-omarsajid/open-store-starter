"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Browser side of Better Auth. It only talks to our own /api/auth routes;
 * the server decides who is signed in (and who is the admin).
 */
export const authClient = createAuthClient();

