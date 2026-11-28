import { useState } from 'react'
import { getLatestPrices } from '../../api'
import { useAsyncData } from '../../hooks/use-async-data'
import { useLanguage } from '../../i18n'
import { PricesScreen } from '../../screens'

type Range = '1W' | '1M' | '3M' | '1Y'

export default function PricesRoute() {
  const { language } = useLanguage()
  const [range, setRange] = useState<Range>('1M')
  const { data, status, refreshing, retry, refresh } = useAsyncData(() => getLatestPrices(language, range), [language, range])
  return <PricesScreen status={status} data={data} refreshing={refreshing} onRefresh={refresh} onRetry={retry} onRangeChange={setRange} />
}
