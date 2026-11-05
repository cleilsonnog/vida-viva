import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não definida");

// node-postgres funciona com a Neon (use a URL "pooled") e com um Postgres local,
// caso um dia seja preciso rodar num notebook no pátio, sem internet.
// O pool fica no escopo do módulo e é reaproveitado entre invocações da mesma instância.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  // Solta conexões ociosas antes da Neon derrubá-las.
  idleTimeoutMillis: 10_000,
  // A Neon em scale-to-zero leva alguns segundos para acordar e, somado a várias conexões
  // TLS abertas ao mesmo tempo, 10 s não bastava. Ainda há limite para não pendurar a requisição.
  connectionTimeoutMillis: 30_000,
});
// A Neon fecha conexões ociosas; sem este listener o erro derruba o processo.
pool.on("error", (err) => console.error("Erro numa conexão ociosa do Postgres:", err));

export const db = drizzle({ client: pool, schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
