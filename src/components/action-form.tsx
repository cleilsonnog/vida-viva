"use client";

import { startTransition, type ComponentProps, type FormEvent } from "react";

// O <form action> do React 19 limpa os campos ao terminar a action, e o voluntário
// perderia o que digitou quando há erro de validação. Este form envia sem limpar.
export function ActionForm({
  action,
  ...props
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  action: (formData: FormData) => void;
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }
  return <form onSubmit={handleSubmit} {...props} />;
}
