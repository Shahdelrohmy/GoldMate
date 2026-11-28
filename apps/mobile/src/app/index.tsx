import { Redirect } from 'expo-router'

// The guards in _layout.tsx decide which screen is allowed; this just sends everyone to the tabs first.
export default function Index() {
  return <Redirect href="/(tabs)/prices" />
}
