/** Schede di un evento: Risposte, Tavoli e, solo per The Sisi Lab, Invito. */
export default function EventTabs({ active, unseated, invite, onTab }) {
  const tabs = [["responses", "Risposte"], ["tables", unseated ? `Tavoli · ${unseated}` : "Tavoli"], ...(invite ? [["edit", "Invito"]] : [])];
  return (
    <nav className="adm-tabs" aria-label="Sezioni dell'evento">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" aria-current={active === id ? "page" : undefined}
          aria-label={id === "tables" && unseated ? `Tavoli, ${unseated} senza posto` : undefined}
          onClick={() => active !== id && onTab(id)}>{label}</button>
      ))}
    </nav>
  );
}
