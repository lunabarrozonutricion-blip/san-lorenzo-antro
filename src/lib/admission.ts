export const defaultQuestions = [
  "¿Tenés alguna condición de salud, alergia o intolerancia que quieras informar?",
  "¿Tomás medicamentos o suplementos? ¿Cuáles?",
  "¿Tuviste lesiones o cirugías relevantes?",
  "¿Cuáles son tus horarios de entrenamiento y otras actividades?",
  "¿Cómo es tu alimentación habitual (desayuno, almuerzo, merienda y cena)?",
  "¿Cómo es tu hidratación habitual?",
  "¿Cómo descansás? ¿Cuántas horas dormís?",
  "Si querés compartirlo, ¿cómo es tu ciclo menstrual?",
  "¿Qué objetivos o inquietudes tenés para trabajar con nutrición?",
];
export type Admission = {
  id: string;
  personal: Record<string, string>;
  answers: Record<string, string>;
  questions: string[];
  player_id: number | null;
  submitted_at: string;
  reviewed_at: string | null;
};
export const fieldLabels: Record<string, string> = {
  name: "Apellido y nombre",
  dni: "DNI",
  birth_date: "Fecha de nacimiento",
  position: "Posición",
  phone: "Teléfono",
  email: "Correo electrónico",
};
