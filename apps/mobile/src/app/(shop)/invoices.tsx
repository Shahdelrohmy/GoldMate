import { getMyProducts } from '../../api'
import { createMyInvoice } from '../../api/shop-invoices'
import { useAsyncData } from '../../hooks/use-async-data'
import { ShopInvoiceScreen } from '../../screens/ShopInvoiceScreen'

// S6 (F-20): "Invoices" tab. Products are optional; if the catalog cannot load the form still works.
export default function InvoicesRoute() {
  const products = useAsyncData(async () => getMyProducts().catch(() => []), [])
  return <ShopInvoiceScreen products={products.data ?? []} onCreate={createMyInvoice} />
}
