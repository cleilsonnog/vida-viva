// Cópia do banco para esta máquina (pg_dump, formato custom). NÃO restaura nada.
// Uso: npm run db:backup:neon   (produção: lê só o .env.neon)
//      npm run db:backup        (o banco do .env, ex.: o branch "demo")
// Os arquivos ficam em backups/ (fora do git) e têm dados pessoais das famílias: guardar com cuidado (LGPD).
//
// Precisa de pg_dump 18 ou mais novo (a Neon roda Postgres 18). Sem ele na máquina, usa a imagem postgres:18
// pelo Docker. Para instalar o cliente: ver "Backup" no CLAUDE.md.
import "dotenv/config";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";

const label = process.argv[2] ?? "banco";
const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error("Falta DATABASE_URL.");
  process.exit(1);
}

// O pg_dump precisa da conexão direta: pelo pooler (PgBouncer em modo transação) ele pode falhar.
const url = new URL(raw);
url.hostname = url.hostname.replace("-pooler.", ".");
const conn = url.toString();

const dir = path.resolve("backups");
mkdirSync(dir, { recursive: true, mode: 0o700 });
const stamp = new Date()
  .toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" })
  .replace(" ", "_")
  .replace(/:/g, "")
  .slice(0, 15); // 2026-11-06_2230
const file = `${label}-${stamp}.dump`;
const out = path.join(dir, file);

const MIN_MAJOR = 18;
const localMajor = (() => {
  try {
    const v = execFileSync("pg_dump", ["--version"], { encoding: "utf8" });
    return Number(v.match(/(\d+)\.\d+/)?.[1] ?? 0);
  } catch {
    return 0;
  }
})();

// --no-owner/--no-privileges: a cópia volta em qualquer banco (local, branch novo) sem depender dos papéis da Neon.
const args = ["--format=custom", "--no-owner", "--no-privileges", "--compress=9"];
let result;
if (localMajor >= MIN_MAJOR) {
  console.log(`Copiando ${url.hostname} com o pg_dump ${localMajor} da máquina…`);
  result = spawnSync("pg_dump", [...args, `--file=${out}`, conn], { stdio: "inherit" });
} else {
  console.log(
    `${localMajor ? `pg_dump ${localMajor} é antigo` : "pg_dump não instalado"}; usando a imagem postgres:${MIN_MAJOR} do Docker…`,
  );
  const uid = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
  result = spawnSync(
    "docker",
    ["run", "--rm", "--user", uid, "-v", `${dir}:/backups`, `postgres:${MIN_MAJOR}`, "pg_dump", ...args, `--file=/backups/${file}`, conn],
    { stdio: "inherit" },
  );
}

if (result.status !== 0) {
  console.error("\nO backup FALHOU. Nada foi alterado no banco.");
  if (result.error) console.error(result.error.message);
  process.exit(1);
}

chmodSync(out, 0o600);
const size = statSync(out).size;
console.log(`\nBackup pronto: backups/${file} (${(size / 1024).toFixed(0)} KB)`);
console.log("Guarde uma cópia fora deste computador (pen drive ou nuvem com acesso restrito).");
