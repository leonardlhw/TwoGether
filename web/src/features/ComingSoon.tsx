export function ComingSoon({ step, features }: { step: string; features: string[] }) {
  return (
    <section className="card coming-soon">
      <p className="eyebrow">Coming in {step}</p>
      <ul>
        {features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    </section>
  )
}
