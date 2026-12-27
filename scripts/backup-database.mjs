import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parse } from "dotenv";

// Export the Orionix application schema. Never print the connection string.
const root = path.resolve(import.meta.dirname, "..");
const envFile = path.join(root, "backend", ".env");
const settings = fs.existsSync(envFile) ? parse(fs.readFileSync(envFile)) : {};
const connection = process.env.DATABASE_URL || settings.DATABASE_URL;
if (!connection) throw new Error("DATABASE_URL is missing from backend/.env.");
const url = new URL(connection);
if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("Expected a PostgreSQL connection.");

const bin = process.env.POSTGRES_BIN || (process.platform === "win32"
  ? "C:\\Program Files\\PostgreSQL\\17\\bin" : "");
const executable = name => bin ? path.join(bin, name + (process.platform === "win32" ? ".exe" : "")) : name;
const directory = path.join(os.homedir(), ".orionix-backups");
const relative = path.relative(root, directory);
if (!relative.startsWith("..") && !path.isAbsolute(relative)) throw new Error("Backup directory must be outside the repository.");
fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
const file = path.join(directory, "orionix-public-" + new Date().toISOString().replace(/[:.]/g, "-") + ".dump");
const env = {
  ...process.env,
  PGHOST: url.hostname, PGPORT: url.port || "5432",
  PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  PGSSLMODE: url.searchParams.get("sslmode") || "require", PGCONNECT_TIMEOUT: "15",
};
const dump = spawnSync(executable("pg_dump"), ["--format=custom", "--schema=public", "--file", file], { env, encoding: "utf8" });
if (dump.status !== 0) {
  if (fs.existsSync(file)) fs.unlinkSync(file);
  console.error(dump.error?.code === "ENOENT" ? "pg_dump was not found. Set POSTGRES_BIN to its bin directory."
    : "Backup failed. Check database connectivity, credentials and PostgreSQL client version. No backup was saved.");
  process.exit(1);
}
const verify = spawnSync(executable("pg_restore"), ["--list", file], { encoding: "utf8" });
if (verify.status !== 0 || !verify.stdout.includes("TABLE DATA public ")) {
  console.error("Backup could not be verified. Keep the file for inspection: " + file);
  process.exit(1);
}
console.log("Backup saved and archive contents verified: " + file);
console.log("Size: " + fs.statSync(file).size + " bytes");
