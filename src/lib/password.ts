import "server-only";
import { randomInt } from "node:crypto";

// Senha temporária fácil de ditar ("casa-verde-427"). Vale até o primeiro acesso,
// quando o voluntário é obrigado a criar a dele.
const NOUNS = [
  "casa", "sol", "rio", "flor", "mar", "lua", "ceu", "pao", "paz", "luz", "trigo", "pedra",
  "vento", "nuvem", "ponte", "barco", "campo", "serra", "praia", "ilha", "folha", "fruta", "mesa", "porta",
  "livro", "caneca", "sino", "farol", "jardim", "cesta", "abelha", "estrela", "semente", "colmeia", "canoa", "lago",
  "trilha", "vela", "arvore", "uva",
] as const;
const ADJECTIVES = [
  "azul", "verde", "feliz", "forte", "doce", "livre", "alegre", "gentil", "leve", "viva",
  "calma", "nobre", "firme", "sutil", "clara", "fiel", "boa", "bela", "nova", "grande",
  "rosa", "lilas", "dourada", "serena", "amiga",
] as const;

export function generateTemporaryPassword(): string {
  const pick = <T>(list: readonly T[]) => list[randomInt(list.length)];
  return `${pick(NOUNS)}-${pick(ADJECTIVES)}-${randomInt(100, 1000)}`;
}
