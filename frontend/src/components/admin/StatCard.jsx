export default function StatCard({ label, value, hint }) {
  return <article className="paper-panel admin-stat"><span>{label}</span><strong>{Number(value ?? 0).toLocaleString()}</strong>{hint && <small>{hint}</small>}</article>
}
