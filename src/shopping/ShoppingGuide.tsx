import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, AppState, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import type { AisleRecord, ItemRecord } from '../lists/types';
import { almostDone, groupItems, praise, reminder } from './aisleGuide';

export interface TourEvent {
  listId: string;
  aisleId: number | null;
  aisleLabel: string;
  message: string;
}

export interface NagEvent extends TourEvent {
  missingItems: ItemRecord[];
}

interface Props {
  listId: string;
  listName: string;
  storeName?: string;
  items: ItemRecord[];
  aisles: AisleRecord[];
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onToggle: (item: ItemRecord) => Promise<boolean>;
  onNag?: (event: NagEvent) => void;
  onAisleComplete?: (event: TourEvent) => void;
  voiceEnabled?: boolean;
  voiceStarting?: boolean;
  onVoiceToggle?: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

function CameraPreview({ onClose, onError }: { onClose: () => void; onError: (message: string) => void }) {
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const [ready, setReady] = useState(false);
  const [box, setBox] = useState({ x: 0, y: 0, width: 160 });
  const boxRef = useRef(box);
  const bounds = useRef({ width: 0, height: 0 });
  const initialized = useRef(false);
  const start = useRef(box);
  const update = (next: typeof box) => { boxRef.current = next; setBox(next); };
  const fit = (next: typeof box) => {
    const width = clamp(next.width, 110, Math.min(280, bounds.current.width));
    return { width, x: clamp(next.x, 0, bounds.current.width - width), y: clamp(next.y, 0, bounds.current.height - width * 4 / 3) };
  };
  const move = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { start.current = boxRef.current; },
    onPanResponderMove: (_, gesture) => update(fit({ ...start.current, x: start.current.x + gesture.dx, y: start.current.y + gesture.dy })),
  })).current;
  const resize = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { start.current = boxRef.current; },
    onPanResponderMove: (_, gesture) => {
      const vertical = gesture.dy * 3 / 4;
      const delta = Math.abs(gesture.dx) >= Math.abs(vertical) ? gesture.dx : vertical;
      update(fit({ ...start.current, width: start.current.width + delta }));
    },
  })).current;

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const allowed = hasPermission || await requestPermission();
        if (!mounted) return;
        if (!allowed) { onError('Camera permission is needed. Enable it in your device settings.'); onClose(); return; }
        setReady(true);
      } catch (error) {
        if (mounted) { onError(error instanceof Error ? error.message : 'Camera could not be opened.'); onClose(); }
      }
    })();
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state !== 'active') onClose(); });
    return () => subscription.remove();
  }, [onClose]);
  useEffect(() => {
    if (!ready || device) return;
    const timer = setTimeout(() => { onError('No back camera is available on this device.'); onClose(); }, 3000);
    return () => clearTimeout(timer);
  }, [ready, device, onClose, onError]);

  return <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={(event) => {
    bounds.current = event.nativeEvent.layout;
    const next = initialized.current ? boxRef.current : { ...boxRef.current, x: bounds.current.width - 170, y: 100 };
    initialized.current = true;
    update(fit(next));
  }}>
    <View style={[styles.pip, { left: box.x, top: box.y, width: box.width, height: box.width * 4 / 3 }]}>
      {ready && device ? <Camera style={StyleSheet.absoluteFill} device={device} isActive onError={(error) => { onError(error.message); onClose(); }} /> : <View style={styles.cameraPlaceholder}><Text style={styles.pipText}>{ready ? 'No back camera available.' : 'Opening camera…'}</Text></View>}
      <View style={styles.pipTop}><View {...move.panHandlers} accessible accessibilityLabel="Drag camera preview" style={styles.drag}><Text style={styles.pipText}>☰  Preview</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close camera preview" onPress={onClose} style={styles.close}><Text style={styles.pipText}>×</Text></Pressable></View>
      <View {...resize.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel="Resize camera preview" accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(event) => update(fit({ ...boxRef.current, width: boxRef.current.width + (event.nativeEvent.actionName === 'increment' ? 20 : -20) }))} style={styles.resize}><Text style={styles.pipText}>◢</Text></View>
    </View>
  </View>;
}

export function ShoppingGuide({ listId, listName, storeName, items, aisles, busy, error, onBack, onToggle, onNag, onAisleComplete, voiceEnabled, voiceStarting, onVoiceToggle }: Props) {
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState('Tick items as you put them in your trolley.');
  const [toast, setToast] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const shake = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const groups = groupItems(items, aisles);
  const activeIndex = Math.min(index, Math.max(0, groups.length - 1));
  const current = groups[activeIndex];
  const currentKey = useRef(current?.key);
  currentKey.current = current?.key;
  const mounted = useRef(false);
  const left = current?.items.filter((item) => !item.checked) ?? [];
  const collected = items.filter((item) => item.checked).length;
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (toastTimer.current) clearTimeout(toastTimer.current); };
  }, []);

  const notify = (text: string) => { setMessage(text); };
  const next = () => {
    if (!current) return;
    if (left.length) {
      const text = reminder(left);
      notify(text); setToast(text);
      onNag?.({ listId, aisleId: current.key === 'unassigned' ? null : Number(current.key), aisleLabel: current.label, message: text, missingItems: left });
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(''), 3500);
      shake.stopAnimation(); shake.setValue(0);
      Animated.sequence([-5, 5, -3, 3, 0].map((value) => Animated.timing(shake, { toValue: value, duration: 70, useNativeDriver: true }))).start();
      return;
    }
    if (activeIndex === groups.length - 1) { notify('That’s the lot. Nice work.'); return; }
    setIndex(activeIndex + 1); notify(praise());
  };
  const toggle = async (item: ItemRecord) => {
    // Detection can later call the same list-scoped toggle boundary after confirmation.
    if (!current || !await onToggle(item) || !mounted.current || currentKey.current !== current.key) return;
    const remaining = current.items.filter((entry) => entry.id === item.id ? item.checked : !entry.checked);
    if (!item.checked && !remaining.length) {
      const text = praise();
      notify(text);
      onAisleComplete?.({ listId, aisleId: current.key === 'unassigned' ? null : Number(current.key), aisleLabel: current.label, message: text });
    }
    else if (!item.checked && remaining.length <= 2) notify(almostDone(remaining));
    else if (item.checked) notify('Item returned to your list.');
  };

  return <View style={styles.root}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <View style={styles.header}><View style={styles.flex}><Text style={styles.eyebrow}>SHOP · {listName}</Text><Text style={styles.headerText}>{collected} of {items.length} in trolley</Text><Text style={styles.headerSub}>{storeName ?? 'Your store'}</Text></View><Pressable accessibilityRole="button" onPress={onBack} style={styles.back}><Text style={styles.backText}>Back to plan</Text></Pressable></View>
      {onVoiceToggle && <Pressable accessibilityRole="switch" accessibilityLabel="Voice guidance" accessibilityState={{ checked: !!voiceEnabled }} onPress={onVoiceToggle} style={styles.cameraButton}><Text style={styles.buttonText}>{voiceStarting ? 'Voice starting… (tap to turn off)' : `Voice ${voiceEnabled ? 'on' : 'off'}`}</Text></Pressable>}
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: items.length, now: collected }} style={styles.progress}><View style={[styles.progressFill, { width: `${items.length ? collected / items.length * 100 : 0}%` }]} /></View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Animated.View style={[styles.guide, { transform: [{ translateX: shake }] }]}><Text style={styles.guideTitle}>🧭  Aisle guide</Text><Text accessibilityLiveRegion="polite" style={styles.guideText}>{message}</Text></Animated.View>
      <View style={styles.card}>
        {current ? <><Text style={styles.aisle}>{current.label}</Text><Text style={styles.muted}>Aisle {activeIndex + 1} of {groups.length}{current.tip ? ` · ${current.key === 'unassigned' ? '' : 'Typical Tesco: '}${current.tip}` : ''}</Text>
          {current.items.length ? current.items.map((item) => <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.checked, disabled: busy }} accessibilityLabel={`${item.name}, ${item.quantity} ${item.unit}`} disabled={busy} onPress={() => { void toggle(item); }} style={styles.item}><View style={[styles.check, item.checked && styles.checked]}><Text style={styles.checkText}>{item.checked ? '✓' : ''}</Text></View><View style={styles.flex}><Text style={[styles.itemName, item.checked && styles.done]}>{item.name}</Text>{item.note ? <Text style={styles.muted}>{item.note}</Text> : null}</View><Text style={styles.quantity}>×{item.quantity}{item.unit === 'each' ? '' : ` ${item.unit}`}</Text></Pressable>) : <Text style={styles.muted}>Nothing in this aisle for this list — move on when ready.</Text>}
          <View style={styles.buttons}><Pressable accessibilityRole="button" disabled={activeIndex === 0} onPress={() => { setIndex(activeIndex - 1); notify('Back one aisle.'); }} style={[styles.buttonSecondary, activeIndex === 0 && styles.disabled]}><Text style={styles.buttonSecondaryText}>← Back</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={next} style={[styles.button, busy && styles.disabled]}><Text style={styles.buttonText}>{activeIndex === groups.length - 1 ? 'Finish ✓' : 'Next aisle →'}</Text></Pressable></View>
        </> : <Text style={styles.muted}>No aisles or items in this list.</Text>}
      </View>
      <Pressable accessibilityRole="button" onPress={() => { setCameraError(''); setCameraOn(true); }} disabled={cameraOn} style={[styles.cameraButton, cameraOn && styles.disabled]}><Text style={styles.buttonText}>Open camera preview</Text></Pressable>
      <Text style={styles.headerSub}>Preview only. Drag its header or resize from the corner.</Text>
      {cameraError ? <Text accessibilityRole="alert" style={styles.error}>{cameraError}</Text> : null}
    </ScrollView>
    {cameraOn && <CameraPreview onClose={() => setCameraOn(false)} onError={setCameraError} />}
    {toast ? <View pointerEvents="none" style={styles.toast}><Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.toastText}>{toast}</Text></View> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 }, flex: { flex: 1 }, content: { padding: 14, gap: 12, paddingBottom: 42 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 }, eyebrow: { color: '#b5dbc8', fontWeight: '800', letterSpacing: 1, fontSize: 11 }, headerText: { color: 'white', fontSize: 21, fontWeight: '900' }, headerSub: { color: '#e1efe7', fontSize: 13 }, back: { backgroundColor: '#f5faf7', padding: 10, borderRadius: 10 }, backText: { color: '#1a5c3a', fontWeight: '800' },
  progress: { height: 8, borderRadius: 4, backgroundColor: '#477563', overflow: 'hidden' }, progressFill: { height: '100%', backgroundColor: '#ffcb47' },
  guide: { backgroundColor: '#fff3d4', borderRadius: 14, borderWidth: 2, borderColor: '#edbd57', padding: 14, gap: 5 }, guideTitle: { color: '#664900', fontWeight: '900', fontSize: 17 }, guideText: { color: '#4b390b', fontSize: 15 },
  card: { backgroundColor: '#fbfdfc', borderRadius: 14, padding: 15, gap: 10 }, aisle: { color: '#1a5c3a', fontSize: 21, fontWeight: '900' }, muted: { color: '#5b6b63', fontSize: 13 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderTopWidth: 1, borderColor: '#dbe6e0', paddingVertical: 8 }, check: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: '#b3122e', alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: '#b3122e' }, checkText: { color: '#fff', fontWeight: '900', fontSize: 17 }, itemName: { color: '#17261f', fontSize: 16, fontWeight: '700' }, done: { color: '#718078', textDecorationLine: 'line-through' }, quantity: { color: '#1a5c3a', fontWeight: '800' },
  buttons: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, button: { backgroundColor: '#1a8a4a', padding: 12, borderRadius: 10 }, buttonText: { color: '#fff', fontWeight: '800' }, buttonSecondary: { backgroundColor: '#f5faf7', borderWidth: 1, borderColor: '#b7ccbf', padding: 12, borderRadius: 10 }, buttonSecondaryText: { color: '#1a5c3a', fontWeight: '800' }, disabled: { opacity: 0.4 }, cameraButton: { backgroundColor: '#24765a', alignSelf: 'flex-start', padding: 12, borderRadius: 10 }, error: { color: '#8b1024', backgroundColor: '#fff2f3', borderRadius: 8, padding: 10 },
  pip: { position: 'absolute', backgroundColor: '#171c19', borderColor: '#fff', borderWidth: 2, borderRadius: 12, overflow: 'hidden' }, pipTop: { flexDirection: 'row', backgroundColor: '#15271fd9', alignItems: 'center' }, drag: { flex: 1, padding: 8 }, close: { paddingHorizontal: 10, paddingVertical: 5 }, pipText: { color: '#fff', fontWeight: '800' }, cameraPlaceholder: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 10 }, resize: { position: 'absolute', right: 0, bottom: 0, padding: 10, backgroundColor: '#15271fd9' },
  toast: { position: 'absolute', top: 16, left: 20, right: 20, borderRadius: 12, backgroundColor: '#a4112c', padding: 14 }, toastText: { color: 'white', fontWeight: '800', textAlign: 'center' },
});
