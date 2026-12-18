import { useRouter } from 'expo-router'
import { getMyShopReviews, replyToReview } from '../api/shop-offers'
import { useAsyncData } from '../hooks/use-async-data'
import { ShopReviewsScreen } from '../screens/ShopReviewsScreen'

// R4. The shop reads its reviews and replies (PUT replaces the previous reply).
export default function ShopReviewsRoute() {
  const router = useRouter()
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getMyShopReviews, [])
  return (
    <ShopReviewsScreen
      status={status === 'empty' ? 'ready' : status}
      data={data}
      error={error}
      refreshing={refreshing}
      onBack={() => router.back()}
      onRefresh={refresh}
      onRetry={retry}
      onReply={async (reviewId, reply) => {
        await replyToReview(reviewId, reply)
        refresh()
      }}
    />
  )
}
