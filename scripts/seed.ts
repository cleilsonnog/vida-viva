// Cria o primeiro administrador e o catálogo inicial. Pode rodar mais de uma vez.
// Uso: npm run db:seed (banco do .env) ou npm run db:seed:neon (só o .env.neon, sem cair no .env)
import "dotenv/config";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";

type SizeType = (typeof schema.sizeTypeEnum.enumValues)[number];
type Area = (typeof schema.areaEnum.enumValues)[number];

const CATEGORIES: { area: Area; name: string; sizeType: SizeType }[] = [
  { area: "ROUPAS", name: "Camiseta / Blusa", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Camisa", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Calça", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Bermuda", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Short", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Saia", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Vestido", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Macacão", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Macaquinho", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Agasalho / Casaco", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Roupa íntima", sizeType: "ROUPA" },
  { area: "ROUPAS", name: "Roupa de bebê", sizeType: "ROUPA_INFANTIL" },
  { area: "ROUPAS", name: "Calçado", sizeType: "CALCADO" },
  { area: "ROUPAS", name: "Acessório (bolsa, cinto, boné)", sizeType: "NENHUM" },
  { area: "ROUPAS", name: "Cama, mesa e banho", sizeType: "NENHUM" },
  { area: "KIDS", name: "Brinquedo", sizeType: "NENHUM" },
  { area: "KIDS", name: "Livro / Material escolar", sizeType: "NENHUM" },
  { area: "CESTAS", name: "Cesta básica", sizeType: "NENHUM" },
];

// Tipos de atendimento sugeridos; o coordenador da área edita depois.
const SERVICE_TYPES: { area: Area; name: string }[] = [
  ...["Aferição de pressão", "Glicemia", "Consulta médica", "Orientação de saúde", "Odontologia"].map((name) => ({ area: "SAUDE" as const, name })),
  ...["Orientação jurídica", "Documentos (RG, CPF, certidões)", "Aposentadoria / BPC", "Direito de família", "Trabalhista"].map((name) => ({ area: "JURIDICO" as const, name })),
  ...["Corte de cabelo", "Barba", "Sobrancelha", "Escova / penteado", "Manicure"].map((name) => ({ area: "BELEZA" as const, name })),
  // Espaço Social: escuta, situação da família e encaminhamentos para a rede pública.
  ...[
    "Escuta / acolhimento",
    "Entrevista social (atualizar a ficha)",
    "Orientação sobre benefícios (Bolsa Família, BPC, Tarifa Social)",
    "Orientação sobre CadÚnico",
    "Encaminhamento ao CRAS / CREAS",
    "Encaminhamento à saúde (UBS, CAPS)",
    "Emprego e currículo",
    "Cursos e qualificação",
    "Indicação ao programa de cestas",
    "Oração / aconselhamento",
  ].map((name) => ({ area: "SOCIAL" as const, name })),
];

async function main() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, DATABASE_URL } = process.env;
  if (!DATABASE_URL) throw new Error("Defina DATABASE_URL no .env (ou no .env.neon)");
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
    throw new Error("Defina ADMIN_EMAIL e ADMIN_PASSWORD (mín. 8 caracteres) no .env (ou no .env.neon)");
  }

  const pool = new Pool({ connectionString: DATABASE_URL });
  const db = drizzle({ client: pool, schema });

  await db
    .insert(schema.users)
    .values({
      name: ADMIN_NAME || "Administrador",
      email: ADMIN_EMAIL.toLowerCase(),
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
      isAdmin: true,
      // A senha do .env é provisória: no primeiro acesso o admin cria a dele.
      mustChangePassword: true,
    })
    .onConflictDoNothing({ target: schema.users.email });

  await db.insert(schema.categories).values(CATEGORIES).onConflictDoNothing();
  await db.insert(schema.serviceTypes).values(SERVICE_TYPES).onConflictDoNothing();

  // Cesta básica: uma variante única, para o estoque de cestas.
  const basket = await db.query.categories.findFirst({
    where: (c, { and, eq }) => and(eq(c.area, "CESTAS"), eq(c.name, "Cesta básica")),
  });
  if (basket) {
    await db.insert(schema.items).values({ categoryId: basket.id }).onConflictDoNothing();
  }

  console.log(`Pronto. Entre com ${ADMIN_EMAIL}.`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
