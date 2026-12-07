import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { type Admission, fieldLabels } from "@/lib/admission";
export function AdmissionDetails({ item }: { item: Admission }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="text-muted-foreground">{new Date(item.submitted_at).toLocaleString("es-AR")}</p>
      {Object.entries(fieldLabels).map(([k, label]) => (
        <p key={k}>
          <strong>{label}:</strong> {item.personal[k] || "—"}
        </p>
      ))}
      {item.questions.map((q, i) => (
        <div key={i}>
          <strong>{q}</strong>
          <p className="whitespace-pre-wrap">{item.answers[String(i)] || "Sin respuesta"}</p>
        </div>
      ))}
    </div>
  );
}
export function PlayerAdmissions({ playerId }: { playerId: number }) {
  const [items, setItems] = useState<Admission[]>([]);
  useEffect(() => {
    supabase
      ?.from("club_admission_submissions")
      .select("*")
      .eq("player_id", playerId)
      .order("submitted_at", { ascending: false })
      .then(({ data }) => setItems(data || []));
  }, [playerId]);
  if (!items.length) return null;
  return (
    <section className="rounded-xl border bg-card p-4 space-y-3">
      <h2 className="font-bold">Admisiones online</h2>
      {items.map((i) => (
        <details key={i.id}>
          <summary className="cursor-pointer font-medium">
            Formulario · {new Date(i.submitted_at).toLocaleDateString("es-AR")}
          </summary>
          <AdmissionDetails item={i} />
        </details>
      ))}
    </section>
  );
}
