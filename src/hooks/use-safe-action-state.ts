"use client";

import { useActionState } from "react";
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";

const SERVER_ERROR =
  "Não deu para salvar agora (o sistema demorou ou deu erro). O que você digitou continua aqui: tente de novo em instantes. Se repetir, chame a coordenação.";
const NEW_VERSION =
  "O sistema foi atualizado enquanto esta tela estava aberta. Anote o que digitou, recarregue a página e lance de novo.";

// useActionState que não perde o formulário. Sem isto, um erro na action (banco demorou, sistema
// publicado de novo no meio do dia) sobe até a tela de erro e apaga tudo o que foi digitado.
// Queda de internet nem chega aqui: o Next segura a action e reenvia quando a conexão volta
// (experimental.useOffline no next.config). redirect() e notFound() seguem o caminho normal.
export function useSafeActionState<State extends { message?: string } | undefined, Payload = FormData>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
) {
  return useActionState<State, Payload>(async (state, payload) => {
    try {
      return await action(state, payload);
    } catch (error) {
      unstable_rethrow(error);
      console.error(error);
      return { message: unstable_isUnrecognizedActionError(error) ? NEW_VERSION : SERVER_ERROR } as State;
    }
  }, initialState);
}
