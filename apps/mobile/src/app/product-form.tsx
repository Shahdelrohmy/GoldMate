import { useLocalSearchParams, useRouter } from 'expo-router'
import { createMyProduct, deleteMyProduct, getMyProducts, updateMyProduct } from '../api'
import { useAsyncData } from '../hooks/use-async-data'
import { ProductFormScreen } from '../screens'

// Add (no id) or edit (id) one catalog product.
export default function ProductFormRoute() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id?: string }>()
  // The API has no "get one product" for the shop, so the product is found in the catalog list.
  const { data, status, error, retry } = useAsyncData(
    async () => (id ? ((await getMyProducts()).find((p) => p.id === id) ?? null) : undefined),
    [id],
  )
  // Product not in my catalog any more (deleted elsewhere): go back to the list.
  if (id && status === 'ready' && data === null) {
    router.back()
    return null
  }
  return (
    <ProductFormScreen
      // A new key per product so the form fields start from that product's values.
      key={data?.id ?? 'new'}
      status={id ? status : 'ready'}
      error={error}
      existing={data ?? undefined}
      onBack={() => router.back()}
      onRetry={retry}
      onSubmit={async (input) => {
        if (id) await updateMyProduct(id, input)
        else await createMyProduct(input)
        router.back()
      }}
      onDelete={id ? async () => {
        await deleteMyProduct(id)
        router.back()
      } : undefined}
    />
  )
}
