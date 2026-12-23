import { createContext, useContext } from "react";

/** Verdadeiro na página montada só para a foto (`Ensaio.tsx`): ela não assina o tempo real nem fala com ninguém. */
export const ContextoDoEnsaio = createContext(false);
export const useEnsaiando = () => useContext(ContextoDoEnsaio);
