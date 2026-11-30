// Applies pending Prisma migrations during Vercel *production* builds only.
// Preview deployments share the production database, so they must never migrate it.
// If a migration fails the build fails, and the currently live deployment keeps serving.
import { execSync } from "node:child_process";

if (process.env.VERCEL_ENV === "production") {
  console.log("[migrate] production build → prisma migrate deploy");
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
} else {
  console.log(`[migrate] skipped (VERCEL_ENV=${process.env.VERCEL_ENV ?? "local"})`);
}
