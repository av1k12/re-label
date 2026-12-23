import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/signin" },
  providers: [
    Credentials({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        const email = String(credentials?.email ?? "")
          .toLowerCase()
          .trim();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        // The sign-in form has its own limiter, but a direct POST to the
        // credentials callback skips the form entirely. Enforce the same
        // 5-attempts-per-15-minutes limit here too, on a separate key so
        // form attempts are not double-counted against one bucket.
        try {
          const ip = await getClientIp();
          const { allowed } = await checkRateLimit(`signin-callback:${ip}:${email}`, 5, 15 * 60 * 1000);
          if (!allowed) return null;
        } catch {
          // A limiter failure must never lock everyone out; the form's
          // limiter remains as a backstop.
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return null;

        const matches = await bcrypt.compare(password, user.passwordHash);
        if (!matches) return null;

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
