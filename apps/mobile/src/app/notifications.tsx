import { useRouter } from 'expo-router'
import { getNotifications, markNotificationsRead } from '../api/notifications'
import { useAsyncData } from '../hooks/use-async-data'
import { NotificationsScreen } from '../screens'
import { goBack } from '../utils/navigation'

// AI-02: opening the inbox also lets the Backend check the price for an unusual move.
export default function NotificationsRoute() {
  const router = useRouter()
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getNotifications, [], (d) => d.items.length === 0)
  return (
    <NotificationsScreen
      status={status}
      items={data?.items ?? []}
      unread={data?.unread_count ?? 0}
      error={error}
      refreshing={refreshing}
      onBack={() => goBack(router)}
      onRefresh={refresh}
      onRetry={retry}
      onReadAll={async () => {
        await markNotificationsRead()
        refresh()
      }}
    />
  )
}
