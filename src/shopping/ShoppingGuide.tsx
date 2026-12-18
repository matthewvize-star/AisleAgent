import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import type { ItemRecord } from '../lists/types';
import { groupItems, reminder } from './aisleGuide';

interface Props {
  items: ItemRecord[];
  onToggle: (item: ItemRecord) => void;
}

export function ShoppingGuide({ items, onToggle }: Props) {
  const [index, setIndex] = useState(0);
  const [voice, setVoice] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [status, setStatus] = useState('Choose an aisle to begin.');
  const [cameraError, setCameraError] = useState('');
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const groups = groupItems(items);
  const activeIndex = Math.min(index, Math.max(0, groups.length - 1));
  const current = groups[activeIndex];
  const left = current?.items.filter((item) => !item.checked) ?? [];

  useEffect(() => () => { void Speech.stop(); }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') setCameraOn(false);
    });
    return () => subscription.remove();
  }, []);

  const announce = (message: string) => {
    setStatus(message);
    if (voice) {
      void Speech.stop().then(() => Speech.speak(message, {
        language: 'en-GB',
        onError: () => setStatus('Voice could not play. Check your device speech settings.'),
      })).catch(() => setStatus('Voice could not play. Check your device speech settings.'));
    }
  };
  const goNext = (skip = false) => {
    if (!current) return;
    if (left.length && !skip) {
      announce(reminder(left.map((item) => item.name)));
      return;
    }
    if (activeIndex >= groups.length - 1) {
      announce(left.length ? 'End of the aisle guide. Some items are still unchecked.' : 'You have reached the end of the aisle guide.');
      return;
    }
    setIndex(activeIndex + 1);
    announce(`Next aisle: ${groups[activeIndex + 1].name}.`);
  };
  const toggleCamera = async () => {
    if (cameraOn) {
      setCameraOn(false);
      return;
    }
    setCameraError('');
    try {
      const permitted = hasPermission || await requestPermission();
      if (!permitted) {
        setCameraError('Camera permission is needed. Enable it in your device settings.');
        return;
      }
      if (!device) {
        setCameraError('No back camera is available on this device.');
        return;
      }
      setCameraOn(true);
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Camera could not be opened.');
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Aisle guide</Text>
      <Text style={styles.hint}>Aisles are estimated from item names, not store maps.</Text>
      <View style={styles.buttons}>
        <Pressable accessibilityRole="button" onPress={() => {
          if (voice) void Speech.stop();
          setVoice(!voice);
          setStatus(!voice ? 'Voice on. Device voice will be used.' : 'Voice off.');
        }} style={styles.button}>
          <Text style={styles.buttonText}>{voice ? 'Voice on' : 'Voice off'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => { void toggleCamera(); }} style={styles.button}>
          <Text style={styles.buttonText}>{cameraOn ? 'Close camera' : 'Open camera'}</Text>
        </Pressable>
      </View>
      {cameraError ? <Text accessibilityRole="alert" style={styles.error}>{cameraError}</Text> : null}
      {cameraOn && device ? (
        <View style={styles.cameraBox}>
          <Camera style={styles.camera} device={device} isActive={cameraOn} onError={(error) => {
            setCameraOn(false);
            setCameraError(error.message);
          }} />
          <Text style={styles.hint}>Camera preview only. Item recognition is not available yet.</Text>
        </View>
      ) : null}
      <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>
      {current ? (
        <>
          <Text style={styles.aisle}>{current.name}</Text>
          <Text style={styles.hint}>Aisle {activeIndex + 1} of {groups.length} · {left.length} left</Text>
          {current.items.map((item) => (
            <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.checked }}
              onPress={() => onToggle(item)} style={styles.item}>
              <Text style={styles.itemText}>{item.checked ? '☑' : '☐'}  {item.name}</Text>
            </Pressable>
          ))}
          <View style={styles.buttons}>
            <Pressable accessibilityRole="button" disabled={activeIndex === 0} onPress={() => {
              const next = Math.max(0, activeIndex - 1);
              setIndex(next);
              announce(`Back to ${groups[next].name}.`);
            }} style={[styles.button, activeIndex === 0 && styles.disabled]}><Text style={styles.buttonText}>Previous</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => goNext()} style={styles.button}>
              <Text style={styles.buttonText}>Next aisle</Text>
            </Pressable>
            {left.length ? <Pressable accessibilityRole="button" onPress={() => goNext(true)} style={styles.button}>
              <Text style={styles.buttonText}>Skip</Text>
            </Pressable> : null}
          </View>
        </>
      ) : <Text style={styles.hint}>Add an item to start your aisle guide.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#141e1a', borderColor: '#293b32', borderWidth: 1, borderRadius: 22, padding: 18, gap: 12 },
  heading: { color: '#f0f7f2', fontSize: 22, fontWeight: '800' },
  hint: { color: '#9ab0a4', fontSize: 13 },
  status: { color: '#d9f4e3', fontSize: 15 },
  aisle: { color: '#7de0b0', fontSize: 19, fontWeight: '800' },
  item: { minHeight: 48, justifyContent: 'center', borderTopColor: '#293b32', borderTopWidth: 1 },
  itemText: { color: '#f0f7f2', fontSize: 16 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12, backgroundColor: '#1b2923', borderWidth: 1, borderColor: '#375347' },
  buttonText: { color: '#f0f7f2', fontWeight: '700' },
  disabled: { opacity: 0.4 },
  cameraBox: { gap: 8 },
  camera: { height: 240, width: '100%', borderRadius: 14, overflow: 'hidden' },
  error: { color: '#ff938b' },
});
