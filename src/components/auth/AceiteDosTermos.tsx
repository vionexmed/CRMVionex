import { Link } from "react-router-dom";

export const AceiteDosTermos = () => (
  <p className="mt-6 text-xs leading-5 text-muted-foreground">
    Ao criar a conta, você concorda com os <Link to="/termos" className="text-primary hover:underline">Termos de uso</Link> e a <Link to="/privacidade" className="text-primary hover:underline">Política de privacidade</Link>.
  </p>
);
