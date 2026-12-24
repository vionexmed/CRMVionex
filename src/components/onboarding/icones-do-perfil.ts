import {
  Airplane, BarChart3, Car, Cart, Database, DollarSign, Dumbbell, Factory, Food, Gavel, Globe, GraduationCap, Handshake, HeartPulse, Home, Instagram, Laptop, Layers,
  Mail, Megaphone, MessageCircle, MoreHorizontal, Phone, Plant, Scissors, StickyNote, Store, Table2, Timer, Toolbox, UserX, Wrench, type TipoIcone,
} from "@/components/icones";

/** Um desenho por resposta das boas-vindas: acha-se a opção pelo olho, antes de ler. */
export const ICONES_DO_PERFIL: Record<string, TipoIcone> = {
  "Comércio": Cart, "Serviços": Toolbox, "Indústria e distribuição": Factory, "Tecnologia": Laptop, "Agência e marketing": Megaphone, "Saúde e bem-estar": HeartPulse,
  "Beleza e estética": Scissors, "Educação e cursos": GraduationCap, "Imóveis": Home, "Veículos": Car, "Construção e reforma": Wrench, "Alimentação": Food,
  "Finanças e seguros": DollarSign, "Jurídico e contábil": Gavel, "Turismo e eventos": Airplane, "Agronegócio": Plant, "Academia e esporte": Dumbbell, "Outro": MoreHorizontal,
  "WhatsApp": MessageCircle, Instagram, "Indicação": Handshake, "Anúncios": Megaphone, "Site": Globe, "Ligação": Phone, "E-mail": Mail, "Loja física": Store,
  "Planilha": Table2, "Só no WhatsApp": MessageCircle, "Outro CRM": Database, "Papel ou memória": StickyNote,
  "Demora para responder": Timer, "Cliente esquecido": UserX, "Informação espalhada": Layers, "Falta de números": BarChart3,
};
