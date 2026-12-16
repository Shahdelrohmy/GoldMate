import { t, type StringKey } from '../strings'

export function ComingSoonPage({ title }: { title: StringKey }) {
  return (
    <>
      <h1>{t(title)}</h1>
      <div className="card">
        <strong>{t('comingSoonTitle')}</strong>
        <p className="muted">{t('comingSoonBody')}</p>
      </div>
    </>
  )
}
