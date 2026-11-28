import { getZakatStatus } from '../../api'
import { useAsyncData } from '../../hooks/use-async-data'
import { useLanguage } from '../../i18n'
import { ZakatScreen } from '../../screens'

export default function ZakatRoute() {
  const { language } = useLanguage()
  const { data } = useAsyncData(() => getZakatStatus(language), [language])
  if (!data) return null
  return <ZakatScreen key={String(data.aboveNisab)} status={data} />
}
