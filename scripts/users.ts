/**
 * Account tool for the server console.
 *
 *   node scripts/users.cjs list                         – every staff account + counts of readers/authors
 *   node scripts/users.cjs set-password --email x@y.z   – set a new password (asked, hidden) and unblock
 *   node scripts/users.cjs create-admin --email x@y.z --name "Name"
 *
 * In Docker: docker compose exec app node scripts/users.cjs list
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function askHidden(prompt: string): Promise<string> {
  if (process.env.NEW_PASSWORD) return process.env.NEW_PASSWORD;
  let muted = false;
  const out = new Writable({ write: (chunk, _e, cb) => { if (!muted) process.stdout.write(chunk); cb(); } });
  const rl = createInterface({ input: process.stdin, output: out, terminal: true });
  return new Promise((resolve) => {
    rl.question(prompt, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
    muted = true;
  });
}

async function newPassword(): Promise<string> {
  // Three tries, so a typo in the hidden prompt doesn't mean starting over.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const p1 = await askHidden("New password (min 10 characters): ");
    if (p1.length < 10 || Buffer.byteLength(p1) > 72) {
      console.log("Password must be 10–72 characters. Try again.");
      continue;
    }
    if (process.env.NEW_PASSWORD) return bcrypt.hash(p1, 12);
    const p2 = await askHidden("Type it again: ");
    if (p1 === p2) return bcrypt.hash(p1, 12);
    console.log("The two passwords don't match. Try again.");
  }
  throw new Error("No password set after 3 tries. Nothing was changed.");
}

async function main() {
  const cmd = process.argv[2];
  const db = new PrismaClient();
  try {
    if (cmd === "list") {
      const staff = await db.user.findMany({ where: { role: { in: ["ADMIN", "MODERATOR", "EDITOR", "ACCOUNTING"] } }, orderBy: [{ role: "asc" }, { email: "asc" }] });
      const counts = await db.user.groupBy({ by: ["role"], _count: { _all: true } });
      console.log("\nStaff accounts:");
      if (staff.length === 0) console.log("  (none yet: create one with create-admin)");
      for (const u of staff) console.log(`  ${u.role.padEnd(10)} ${u.email}  ${u.status !== "ACTIVE" ? `[${u.status}]` : ""}`);
      console.log("\nAll accounts by type:");
      for (const c of counts) console.log(`  ${c.role.padEnd(10)} ${c._count._all}`);
      console.log("");
      return;
    }
    const email = arg("email")?.trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error("Give an email: --email you@example.com");
    if (cmd === "set-password") {
      const user = await db.user.findUnique({ where: { email } });
      if (!user) throw new Error(`No account with email ${email}. Run "list" to see accounts.`);
      const passwordHash = await newPassword();
      await db.user.update({ where: { id: user.id }, data: { passwordHash, sessionVersion: { increment: 1 }, status: "ACTIVE", statusReason: null, deletionScheduledAt: null } });
      await db.rateLimit.deleteMany({ where: { key: `login:${email}` } });
      console.log(`Password updated for ${email} (${user.role}). You can log in now.`);
      return;
    }
    if (cmd === "create-admin") {
      const name = arg("name")?.trim() || "Admin";
      const passwordHash = await newPassword();
      const existing = await db.user.findUnique({ where: { email } });
      const user = existing
        ? await db.user.update({ where: { email }, data: { role: "ADMIN", status: "ACTIVE", passwordHash, sessionVersion: { increment: 1 } } })
        : await db.user.create({ data: { email, displayName: name, role: "ADMIN", passwordHash } });
      await db.editorProfile.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, contactEmail: email, genres: [], languages: [] } });
      await db.rateLimit.deleteMany({ where: { key: `login:${email}` } });
      console.log(`${existing ? "Promoted" : "Created"} admin ${email}. You can log in now.`);
      return;
    }
    throw new Error('Commands: list | set-password --email … | create-admin --email … --name "…"');
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error("Error:", e.message ?? e);
  process.exit(1);
});
