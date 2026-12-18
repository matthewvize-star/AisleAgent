export interface SelectedStore {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
}

export function validCoordinates(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

export function manualStore(name: string, latitude: number, longitude: number): SelectedStore {
  const trimmed = name.trim();
  if (!trimmed || !validCoordinates(latitude, longitude)) {
    throw new Error('Enter a store name and valid coordinates.');
  }
  return {
    id: `manual:${latitude.toFixed(5)},${longitude.toFixed(5)}:${encodeURIComponent(trimmed.toLowerCase())}`,
    name: trimmed,
    latitude,
    longitude,
    address: null,
  };
}
