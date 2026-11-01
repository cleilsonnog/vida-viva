import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Junta classes do Tailwind resolvendo conflitos (usado pelos componentes shadcn).
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
