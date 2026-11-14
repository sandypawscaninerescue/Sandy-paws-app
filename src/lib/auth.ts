import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";
import { prisma } from "@/lib/db";

const access = createAccessControl(defaultStatements);
const staffRole = access.newRole({
  user: ["create", "list", "set-role", "ban", "delete", "set-password", "get", "update"],
  session: ["list", "revoke"],
});
const adopterRole = access.newRole({
  user: [],
  session: [],
});

export const auth = betterAuth({
  appName: "Sandy Paws Canine Rescue",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    autoSignIn: true,
  },
  user: {
    additionalFields: {
      phone: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
  },
  plugins: [
    admin({
      ac: access,
      roles: {
        ADMIN: staffRole,
        ADOPTER: adopterRole,
      },
      defaultRole: "ADOPTER",
      adminRoles: ["ADMIN"],
    }),
    nextCookies(),
  ],
});
