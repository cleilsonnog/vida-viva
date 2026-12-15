// ID do banco (uuid) vindo da URL ou do navegador: confere o formato antes de consultar
// (um texto qualquer numa coluna uuid vira erro 500 no Postgres).
export function isUuid(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
}

// Nome do evento para mostrar: sem o "(demo)" dos eventos da demonstração.
export function eventLabel(name: string): string {
  return name.replace(/\s*\(demo\)$/, "");
}

// Minúsculo e sem acento: "José Antônio" -> "jose antonio".
export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  const digit = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(cpf[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

export function formatCpf(value: string | null | undefined): string {
  const cpf = onlyDigits(value ?? "");
  if (cpf.length !== 11) return value ?? "";
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

// CPF para quem não é do Cadastro (LGPD): só os 6 dígitos do meio, como no padrão do governo.
export function maskCpf(value: string | null | undefined): string {
  const cpf = onlyDigits(value ?? "");
  if (cpf.length !== 11) return "";
  return `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
}

// RG: cada estado tem um formato (dígitos, às vezes com X no fim). Guarda só letras e números, maiúsculo.
export function normalizeRg(value: string | null | undefined): string {
  return (value ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
}

// RG para quem não é do Cadastro (LGPD): só os 3 últimos caracteres.
export function maskRg(value: string | null | undefined): string {
  const rg = normalizeRg(value);
  return rg.length >= 5 ? `***${rg.slice(-3)}` : "";
}

export function formatPhone(value: string | null | undefined): string {
  const phone = onlyDigits(value ?? "");
  if (phone.length === 11) return phone.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (phone.length === 10) return phone.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  return value ?? "";
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  // Datas "YYYY-MM-DD" do Postgres: evitar fuso horário.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  return new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

// "Hoje" no fuso de São Paulo: na Vercel o servidor roda em UTC e viraria o dia às 21h.
export function ageFrom(birthDate: string | null | undefined, today = todayIso()): number | null {
  if (!birthDate) return null;
  const [y, m, d] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age--;
  return age;
}

// Só a idade (a mãe não sabia a data): nascimento estimado no meio do ano de idade. Assim a idade
// calculada bate com a informada e cresce sozinha nos próximos anos.
export function estimateBirthDate(age: number, today = todayIso()): string {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y - age, m - 1 - 6, d)).toISOString().slice(0, 10);
}

// Idade para mostrar: "8 anos", "8 anos (aprox.)" (só a idade) ou "idade não informada" (não sabe).
export function ageLabel(birthDate: string | null | undefined, kind?: "IDADE" | "NAO_SABE" | null): string | null {
  if (kind === "NAO_SABE") return "idade não informada";
  const age = ageFrom(birthDate);
  if (age === null) return null;
  const text = `${age} ${age === 1 ? "ano" : "anos"}`;
  return kind === "IDADE" ? `${text} (aprox.)` : text;
}

export function todayIso(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

// Turno da escala: "13:00–14:30"; sem horário, o posto vale o dia todo.
export function formatTimeRange(start: string | null, end: string | null): string {
  if (!start || !end) return "Dia todo";
  return `${start.slice(0, 5)}–${end.slice(0, 5)}`;
}
