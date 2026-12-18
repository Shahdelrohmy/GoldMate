import * as Location from 'expo-location'

export type Coords = { latitude: number; longitude: number }
/** denied = the user said no (or the phone blocks it); failed = allowed but the phone could not find a position. */
export type LocationResult = { ok: true; coords: Coords } | { ok: false; reason: 'denied' | 'failed' }

/**
 * Asks for location only while the app is open ("when in use") and reads ONE position.
 * The caller decides what to do with it. Nothing is stored here (AGENTS.md: location is never kept without need).
 */
export async function getCurrentLocation(): Promise<LocationResult> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync()
    if (!permission.granted) return { ok: false, reason: 'denied' }
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
    return { ok: true, coords: { latitude: position.coords.latitude, longitude: position.coords.longitude } }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
