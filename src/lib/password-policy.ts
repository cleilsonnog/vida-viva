import { normalizeName } from "@/lib/text";

// Regra de senha (NIST 800-63B): comprimento + não ser óbvia. SEM exigir símbolo/número: isso leva a
// "Senha@123", que todo programa de ataque testa primeiro, e atrapalha no teclado do celular.
// Usada no servidor (vale de verdade) e na tela (indicador enquanto digita).

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72; // limite do bcrypt

// Palavras que alguém de fora adivinharia. Comparadas sem acento, minúsculas e sem espaços/números.
const OBVIOUS = [
  "senha", "password", "minhasenha", "novasenha", "admin", "administrador", "usuario", "voluntario", "voluntaria",
  "qwerty", "asdfgh", "zxcvbn", "abcdef", "brasil", "saopaulo", "teste", "acesso", "entrar", "login", "sistema",
  "igreja", "semeando", "familia", "semeandofamilia", "vidaviva", "vida", "viva", "acaosocial", "projeto",
  "jesus", "cristo", "jesuscristo", "deus", "deusefiel", "senhor", "amem", "aleluia", "gloria", "fe", "amor",
  "flamengo", "corinthians", "palmeiras", "santos", "vasco", "gremio", "cruzeiro", "iloveyou", "teamo",
];

const SEQUENCES = ["0123456789", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "zxcvbnm"];

export type PasswordCheck = { ok: true } | { ok: false; reason: string };

/** `personal`: nome e e-mail do próprio voluntário (a senha não pode ser feita deles). */
export function checkPassword(password: string, personal: string[] = []): PasswordCheck {
  if (password.length < PASSWORD_MIN) return { ok: false, reason: `Use pelo menos ${PASSWORD_MIN} caracteres` };
  if (password.length > PASSWORD_MAX) return { ok: false, reason: `Máximo de ${PASSWORD_MAX} caracteres` };

  const flat = normalizeName(password).replace(/\s+/g, "");
  if (new Set(flat).size <= 2) return { ok: false, reason: "Não repita o mesmo caractere" };
  if (/^(.{1,5})\1+.{0,4}$/.test(flat)) return { ok: false, reason: "Não repita o mesmo trecho" };
  if (SEQUENCES.some((s) => s.includes(flat) || [...s].reverse().join("").includes(flat))) {
    return { ok: false, reason: "Sequências do teclado são fáceis de adivinhar" };
  }
  // Data, telefone, CPF: só números e separadores.
  if (/^[\d\s/.\-()+]+$/.test(password)) {
    return { ok: false, reason: "Só números é fácil de adivinhar (data, telefone). Use palavras" };
  }

  const letters = flat.replace(/[^a-z]/g, "");
  const symbols = flat.replace(/[a-z\d]/g, "").length;
  // Quase sem letras: só passa se for uma mistura aleatória (com símbolos), não "ab12345678".
  if (letters.length < 4 && symbols < 2) {
    return { ok: false, reason: "Use palavras, por exemplo: bolo de fubá da vovó" };
  }

  // Tira as palavras óbvias e os dados da pessoa; se sobrar quase nada de letra, a senha é adivinhável
  // ("semeandofamilia2026", "maria.silva123", "senha@1234").
  if (letters.length >= 4) {
    const own = personal
      .flatMap((p) => normalizeName(p.split("@")[0]).split(/[^a-z]+/))
      .filter((w) => w.length >= 3);
    const banned = [...own, ...OBVIOUS].sort((a, b) => b.length - a.length);
    let rest = letters;
    for (const w of banned) rest = rest.split(w).join("");
    if (rest.length < 4) {
      return {
        ok: false,
        reason: own.some((w) => letters.includes(w))
          ? "Não use o seu nome ou e-mail na senha"
          : "Senha muito comum. Tente uma frase, como: bolo de fubá da vovó",
      };
    }
  }
  return { ok: true };
}

/** Para o indicador da tela: 0 = fraca (não passa), 1 = boa, 2 = forte. */
export function passwordStrength(password: string, personal: string[] = []): 0 | 1 | 2 {
  if (!checkPassword(password, personal).ok) return 0;
  const words = password.trim().split(/\s+/).filter((w) => w.length >= 2).length;
  return password.length >= 16 || words >= 3 ? 2 : 1;
}
