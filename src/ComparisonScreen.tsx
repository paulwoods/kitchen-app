import { comparison, type ComparisonSide } from './domain/comparison.ts'
import type { ProjectDocument } from './domain/project.ts'
import { Page } from './Sidebar.tsx'
import { changeName, dollars, signedDollars } from './useScreen.tsx'
import { UNLINKED } from './wording.ts'

// The Budgets of two Projects side by side, the first on the left, then what the Changes to each Plan Element cost in
// both. It is only to read.
export function ComparisonScreen({ projects }: { projects: [ProjectDocument, ProjectDocument] }) {
  const { totals, difference, rows, unshared } = comparison(...projects)
  const head = <thead><tr>{projects.map((p, i) => <th key={i} scope="col">{p.name}</th>)}<th scope="col" className="money">Difference</th></tr></thead>
  const figure = (name: string, values: string[], differ?: string) => (
    <tr>{values.map((v, i) => <td key={i}><b>{name}</b>{v}</td>)}<td className="money">{differ}</td></tr>
  )
  const side = (s: ComparisonSide | null, i: number, unlinked: boolean) => (
    <td key={i}>
      {s ? <>{unlinked ? <b>{UNLINKED}</b> : s.changes.map((c) => <b key={c.id}>{changeName(c)}</b>)}{dollars(s.expected)}</> : 'None'}
    </td>
  )
  return (
    <Page title="Comparison" actions={<button onClick={() => print()}>Print</button>}>
      <table className="purchases comparison" aria-label="Budgets">
        {head}
        <tbody>
          {figure('Expected', totals.map((t) => dollars(t.expected)), signedDollars(difference))}
          {figure('Contingency', projects.map((p) => `${p.contingency ?? 0}%`))}
          {figure('Paid', totals.map((t) => dollars(t.actual)))}
        </tbody>
      </table>
      <h2 id="changes">Changes</h2>
      {unshared && <p>These Projects share no Changes.</p>}
      {rows.length > 0 && (
        <table className="purchases comparison" aria-labelledby="changes">
          {head}
          <tbody>
            {rows.map((r) => (
              <tr key={r.id ?? UNLINKED}>{r.sides.map((s, i) => side(s, i, !r.id))}<td className="money">{signedDollars(r.difference)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Page>
  )
}
