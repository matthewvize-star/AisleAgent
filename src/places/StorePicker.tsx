import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker, Region } from 'react-native-maps';
import * as Location from 'expo-location';
import { searchNearby } from './api';
import { distanceMeters, formatDistance } from './distance';
import { manualStore, SelectedStore, validCoordinates } from './types';

type Props = {
  onSelect: (store: SelectedStore) => void;
  onCancel?: () => void;
  savedStores?: SelectedStore[];
};

const initialRegion: Region = {
  latitude: 0, longitude: 0, latitudeDelta: 120, longitudeDelta: 120,
};

export function StorePicker({ onSelect, onCancel, savedStores = [] }: Props) {
  const map = useRef<MapView>(null);
  const request = useRef<AbortController | null>(null);
  const mapCentre = useRef<Region>(initialRegion);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [name, setName] = useState('');
  const [searchResults, setSearchResults] = useState<{
    stores: SelectedStore[];
    origin: { latitude: number; longitude: number };
  } | null>(null);
  const [selected, setSelected] = useState<SelectedStore | null>(null);
  const [message, setMessage] = useState('Find your location, move the map, or enter coordinates.');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  useEffect(() => () => request.current?.abort(), []);

  function clearSearch() {
    request.current?.abort();
    setBusy(false);
    setSearchResults(null);
    setSelected(null);
  }

  function setPoint(lat: number, lng: number, animate = false) {
    clearSearch();
    setLatitude(String(lat));
    setLongitude(String(lng));
    if (animate) map.current?.animateToRegion({
      latitude: lat, longitude: lng, latitudeDelta: 0.04, longitudeDelta: 0.04,
    });
  }

  async function locate() {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setMessage('Location permission was denied. Move the map or enter coordinates instead.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setPoint(position.coords.latitude, position.coords.longitude, true);
      setMessage('Location found. Search nearby or add a store manually.');
    } catch {
      setMessage('Unable to get your location. Move the map or enter coordinates instead.');
    } finally {
      setLocating(false);
    }
  }

  async function search() {
    if (!latitude.trim() || !longitude.trim() || !validCoordinates(Number(latitude), Number(longitude))) {
      setMessage('Choose a map location or enter valid coordinates first.');
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const origin = { latitude: Number(latitude), longitude: Number(longitude) };
    setBusy(true);
    setSelected(null);
    try {
      const found = await searchNearby(process.env.EXPO_PUBLIC_PLACES_PROXY_URL, origin.latitude, origin.longitude, controller.signal);
      if (controller.signal.aborted) return;
      setSearchResults({ stores: found, origin });
      setMessage(found.length ? 'Select a store from the map or results.' : 'No nearby stores found. Try another location or add one manually.');
    } catch (error) {
      if (!controller.signal.aborted) {
        setSearchResults(null);
        setMessage(error instanceof Error ? error.message : 'Store search failed. Try again or add one manually.');
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function choose(store: SelectedStore) {
    setSelected(store);
    map.current?.animateToRegion({
      latitude: store.latitude, longitude: store.longitude, latitudeDelta: 0.025, longitudeDelta: 0.025,
    });
  }

  function addManual() {
    if (!latitude.trim() || !longitude.trim()) {
      setMessage('Choose a location or enter coordinates for the store.');
      return;
    }
    try {
      onSelect(manualStore(name, Number(latitude), Number(longitude)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Enter a store name and valid coordinates.');
    }
  }

  const results = searchResults?.stores ?? [];
  const markers = [...savedStores, ...results].filter((store, index, all) =>
    validCoordinates(store.latitude, store.longitude) && all.findIndex(other => other.id === store.id) === index);
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Choose a supermarket</Text>
      <Text style={styles.text}>Move the map and use its centre, or long-press a location. Map tiles require a connection.</Text>
      <MapView
        ref={map}
        style={styles.map}
        initialRegion={initialRegion}
        onRegionChangeComplete={region => { mapCentre.current = region; }}
        onLongPress={event => {
          setPoint(event.nativeEvent.coordinate.latitude, event.nativeEvent.coordinate.longitude);
          setMessage('Location selected. Search nearby or add a store manually.');
        }}
        accessibilityLabel="Supermarket map"
      >
        {markers.map(store => (
          <Marker key={store.id} coordinate={{ latitude: store.latitude, longitude: store.longitude }}
            title={store.name} description={store.address ?? undefined} onPress={() => choose(store)} />
        ))}
        {!!latitude.trim() && !!longitude.trim() && validCoordinates(Number(latitude), Number(longitude)) &&
          <Marker coordinate={{ latitude: Number(latitude), longitude: Number(longitude) }} pinColor="blue" title="Search location" />}
      </MapView>
      <View style={styles.row}>
        <Pressable style={styles.button} onPress={locate} disabled={locating}>
          <Text style={styles.buttonText}>{locating ? 'Locating…' : 'Use my location'}</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={() => {
          setPoint(mapCentre.current.latitude, mapCentre.current.longitude);
          setMessage('Map centre selected. Search nearby or add a store manually.');
        }}>
          <Text style={styles.buttonText}>Use map centre</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <TextInput style={styles.input} value={latitude} onChangeText={value => { clearSearch(); setLatitude(value); }} placeholder="Latitude"
          placeholderTextColor="#52645a" keyboardType="numbers-and-punctuation" accessibilityLabel="Latitude" />
        <TextInput style={styles.input} value={longitude} onChangeText={value => { clearSearch(); setLongitude(value); }} placeholder="Longitude"
          placeholderTextColor="#52645a" keyboardType="numbers-and-punctuation" accessibilityLabel="Longitude" />
      </View>
      <Pressable style={styles.button} onPress={search} disabled={busy}>
        <Text style={styles.buttonText}>{busy ? 'Searching…' : 'Search nearby supermarkets'}</Text>
      </Pressable>
      {busy && <ActivityIndicator color="#225a43" />}
      <Text style={styles.status} accessibilityLiveRegion="polite">{message}</Text>
      {savedStores.length > 0 && <Text style={styles.subheading}>Saved stores (available offline)</Text>}
      {savedStores.map(store => (
        <Pressable key={`saved:${store.id}`} style={styles.store} onPress={() => choose(store)}>
          <Text style={styles.storeName}>{store.name}</Text>
          {!!store.address && <Text style={styles.text}>{store.address}</Text>}
        </Pressable>
      ))}
      {results.length > 0 && <Text style={styles.subheading}>Nearby stores</Text>}
      {results.map(store => (
        <Pressable key={store.id} style={styles.store} onPress={() => choose(store)}>
          <Text style={styles.storeName}>{store.name}</Text>
          {!!store.address && <Text style={styles.text}>{store.address}</Text>}
          {searchResults && <Text style={styles.distance}>{formatDistance(distanceMeters(searchResults.origin, store))} away (straight-line)</Text>}
        </Pressable>
      ))}
      {selected && (
        <Pressable style={styles.button} onPress={() => onSelect(selected)}>
          <Text style={styles.buttonText}>Select {selected.name}</Text>
        </Pressable>
      )}
      <Text style={styles.subheading}>Add a store manually</Text>
      <Text style={styles.text}>Use the map, your location, or coordinates above. This also works offline.</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Store name" placeholderTextColor="#52645a" accessibilityLabel="Store name" />
      <Pressable style={styles.button} onPress={addManual}><Text style={styles.buttonText}>Select manual store</Text></Pressable>
      {onCancel && <Pressable style={styles.store} onPress={onCancel}><Text style={styles.text}>Cancel</Text></Pressable>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#f5f8f5' },
  container: { padding: 16, gap: 10, paddingBottom: 32 },
  text: { color: '#183126' },
  heading: { color: '#183126', fontSize: 22, fontWeight: '700' },
  subheading: { color: '#183126', fontSize: 17, fontWeight: '700', marginTop: 8 },
  map: { width: '100%', height: 260 },
  row: { flexDirection: 'row', gap: 8 },
  button: { backgroundColor: '#225a43', borderRadius: 8, padding: 12, alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
  buttonText: { color: '#fff', fontWeight: '600', textAlign: 'center' },
  input: { color: '#183126', backgroundColor: '#fff', borderWidth: 1, borderColor: '#6d8275', borderRadius: 8, padding: 10, flex: 1 },
  store: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#b5c3ba', borderRadius: 8, padding: 12 },
  storeName: { color: '#183126', fontWeight: '600' },
  status: { color: '#183126', backgroundColor: '#e1eee5', borderRadius: 8, padding: 10 },
  distance: { color: '#315746', marginTop: 4 },
});
