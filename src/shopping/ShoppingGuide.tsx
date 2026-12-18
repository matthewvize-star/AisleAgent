import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, AppState, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission, useFrameProcessor } from 'react-native-vision-camera';
import { useSharedValue } from 'react-native-worklets-core';
import type { AisleRecord, ItemRecord } from '../lists/types';
import { confirmDetectionCandidate, receivePreviewResult, resolveDetectionConfirmation, startPreviewDetection } from '../detection';
import { createOcrFrameProcessor } from '../detection/ocrFrameProcessor';
import type { OcrFrameResult } from '../detection/ocrResult';
import type { ItemAliases } from '../detection/matching';
import { advanceAisleState, createAisleState, type AisleEvent } from './aisleStateMachine';
import { inferAisleEvidence } from './aisleEvidence';
import { almostDone, groupItems, itemDescription, praise, reminder } from './aisleGuide';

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
  aliases: readonly ItemAliases[];
  aisles: AisleRecord[];
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onToggle: (item: ItemRecord) => Promise<boolean>;
  onDetectionTick: (item: ItemRecord) => Promise<boolean>;
  onNag?: (event: NagEvent) => void;
  onAisleComplete?: (event: TourEvent) => void;
  voiceEnabled?: boolean;
  voiceStarting?: boolean;
  onVoiceToggle?: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

function CameraPreview({ listId, items, aliases, aisles, currentAisleId, busy, onTick, onClose, onError, onAisleChanged, onAisleLeaving }: {
  listId: string; items: ItemRecord[]; aliases: readonly ItemAliases[]; aisles: AisleRecord[]; currentAisleId: number | null; busy: boolean;
  onTick: (item: ItemRecord) => Promise<boolean>; onClose: () => void; onError: (message: string) => void;
  onAisleChanged: (aisleId: number) => void; onAisleLeaving: (event: Extract<AisleEvent<ItemRecord>, { type: 'left' }>) => void;
}) {
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const [ready, setReady] = useState(false);
  const [detection, setDetection] = useState(() => startPreviewDetection(listId));
  const detectionRef = useRef(detection);
  const itemsRef = useRef(items);
  const aliasesRef = useRef(aliases);
  const aislesRef = useRef(aisles);
  const busyRef = useRef(busy);
  const lastScanAt = useSharedValue(0);
  const live = useRef(false);
  const confirming = useRef(false);
  const callbacks = useRef({ onAisleChanged, onAisleLeaving });
  const sessionId = useRef(`${listId}-${Date.now()}`).current;
  const aisleState = useRef(createAisleState(listId, sessionId));
  itemsRef.current = items;
  aliasesRef.current = aliases;
  aislesRef.current = aisles;
  busyRef.current = busy;
  callbacks.current = { onAisleChanged, onAisleLeaving };
  const updateDetection = (next: typeof detection) => { detectionRef.current = next; setDetection(next); };
  const scanAisles = (text: string) => {
    if (!live.current) return;
    const now = Date.now();
    const batch = inferAisleEvidence(text, listId, sessionId, itemsRef.current, aislesRef.current, now, aliasesRef.current);
    const evidence = batch.evidence.length ? batch.evidence : [
      { source: 'sign' as const, text: '', observedAt: now },
      { source: 'category' as const, text: '', observedAt: now },
    ];
    evidence.forEach((entry, index) => {
      const result = advanceAisleState(aisleState.current, batch.context, {
        type: 'evidence', now, evidence: entry,
        ...(index === 0 ? { expectedSources: batch.evidence.length ? batch.expectedSources : ['sign', 'category'] } : {}),
      });
      aisleState.current = result.state;
      if (result.event.type === 'entered') callbacks.current.onAisleChanged(result.event.aisleId);
      else if (result.event.type === 'left') {
        callbacks.current.onAisleChanged(result.event.toAisleId);
        callbacks.current.onAisleLeaving(result.event);
      }
    });
  };
  useLayoutEffect(() => {
    if (currentAisleId == null) return;
    const now = Date.now();
    const context = inferAisleEvidence('', listId, sessionId, itemsRef.current, aislesRef.current, now).context;
    aisleState.current = advanceAisleState(aisleState.current, context, {
      type: 'manual', now, aisleId: currentAisleId, blockIfRemaining: false,
    }).state;
  }, [currentAisleId, listId, sessionId]);
  useLayoutEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const setup = useMemo(() => {
    try {
      if (Platform.OS !== 'android') throw new Error('Text recognition is available on Android only.');
      const { Worklets } = require('react-native-worklets-core') as typeof import('react-native-worklets-core');
      const send = Worklets.createRunOnJS((result: OcrFrameResult) => {
        if (!live.current) return;
        updateDetection(receivePreviewResult(detectionRef.current, result, itemsRef.current, aliasesRef.current));
        if (result.kind === 'scan') scanAisles(result.text);
      });
      return { processor: createOcrFrameProcessor(send), error: '' };
    } catch (error) {
      return { processor: null, error: error instanceof Error ? error.message : 'Text recognition is unavailable.' };
    }
  }, [listId]);
  const frameProcessor = useFrameProcessor((frame) => {
    'worklet';
    const now = Date.now();
    if (now - lastScanAt.value < 300) return;
    lastScanAt.value = now;
    setup.processor?.(frame);
  }, [setup.processor, lastScanAt]);
  const close = () => { live.current = false; onClose(); };
  const reset = () => { if (live.current) updateDetection(startPreviewDetection(listId)); };
  const confirm = (itemId: string) => {
    if (busyRef.current || confirming.current) return;
    const item = resolveDetectionConfirmation(detectionRef.current.session, listId, itemId, itemsRef.current);
    if (!item) { reset(); return; }
    const expected = { ...item };
    confirming.current = true;
    const prompt = item.quantity > 1
      ? `Picked up all ${item.quantity} ${item.unit === 'each' ? 'items' : item.unit} of ${item.name}?`
      : `Picked up ${item.name}?`;
    Alert.alert(`Tick ${item.name}?`, prompt, [
      { text: 'Cancel', style: 'cancel', onPress: () => { confirming.current = false; } },
      { text: `Tick ${item.name}`, onPress: () => {
        const current = live.current && resolveDetectionConfirmation(detectionRef.current.session, listId, item.id, itemsRef.current, expected);
        if (!current) {
          confirming.current = false; reset(); return;
        }
        void onTick(current).then(() => { confirming.current = false; reset(); }, () => { confirming.current = false; reset(); });
      } },
    ], { cancelable: false });
  };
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
        if (!allowed) { onError('Camera permission is needed. Enable it in your device settings.'); close(); return; }
        setReady(true);
      } catch (error) {
        if (mounted) { onError(error instanceof Error ? error.message : 'Camera could not be opened.'); close(); }
      }
    })();
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state !== 'active') close(); });
    return () => subscription.remove();
  }, [onClose]);
  useEffect(() => {
    if (!ready || device) return;
    const timer = setTimeout(() => { onError('No back camera is available on this device.'); close(); }, 3000);
    return () => clearTimeout(timer);
  }, [ready, device, onClose, onError]);

  return <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={(event) => {
    bounds.current = event.nativeEvent.layout;
    const next = initialized.current ? boxRef.current : { ...boxRef.current, x: bounds.current.width - 170, y: 100 };
    initialized.current = true;
    update(fit(next));
  }}>
    <View style={[styles.pip, detection.status === 'hit' && styles.pipHit, detection.status === 'miss' && styles.pipMiss, (setup.error || detection.status === 'error') && styles.pipError, { left: box.x, top: box.y, width: box.width, height: box.width * 4 / 3 }]}>
      {ready && device ? <Camera style={StyleSheet.absoluteFill} device={device} isActive frameProcessor={setup.processor ? frameProcessor : undefined} onError={(error) => { onError(error.message); close(); }} /> : <View style={styles.cameraPlaceholder}><Text style={styles.pipText}>{ready ? 'No back camera available.' : 'Opening camera…'}</Text></View>}
      <View style={styles.pipTop}><View {...move.panHandlers} accessible accessibilityLabel="Drag camera preview" style={styles.drag}><Text style={styles.pipText}>☰  Camera</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close camera preview" onPress={close} style={styles.close}><Text style={styles.pipText}>×</Text></Pressable></View>
      <View style={styles.detectionPanel}>
        <Text accessibilityLiveRegion="polite" style={styles.pipText}>{setup.error || detection.status === 'error' ? 'OCR error' : !ready ? 'Loading…' : detection.status === 'hit' ? 'Possible match' : detection.status === 'miss' ? 'No match' : 'Scanning…'}</Text>
        {setup.error ? <Text style={styles.pipText}>OCR unavailable. Rebuild the Android app.</Text> : detection.status === 'error' ? <Text style={styles.pipText}>Recognition failed; retrying.</Text> : null}
        {!setup.error && detection.status === 'hit' && <ScrollView nestedScrollEnabled style={styles.candidates}>
          {detection.session.candidates.filter((candidate) => confirmDetectionCandidate(detection.session, listId, candidate.itemId, items)).map((candidate) =>
            <Pressable key={candidate.itemId} accessibilityRole="button" disabled={busy} onPress={() => confirm(candidate.itemId)} style={styles.candidateButton}><Text style={styles.pipText}>Tick {candidate.name}</Text></Pressable>)}
          <Pressable accessibilityRole="button" onPress={reset} style={styles.candidateButton}><Text style={styles.pipText}>Keep scanning</Text></Pressable>
        </ScrollView>}
      </View>
      <View {...resize.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel="Resize camera preview" accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(event) => update(fit({ ...boxRef.current, width: boxRef.current.width + (event.nativeEvent.actionName === 'increment' ? 20 : -20) }))} style={styles.resize}><Text style={styles.pipText}>◢</Text></View>
    </View>
  </View>;
}

export function ShoppingGuide({ listId, listName, storeName, items, aliases, aisles, busy, error, onBack, onToggle, onDetectionTick, onNag, onAisleComplete, voiceEnabled, voiceStarting, onVoiceToggle }: Props) {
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
  const handleAisleChanged = (aisleId: number) => {
    const nextIndex = groups.findIndex((group) => group.key === String(aisleId));
    if (nextIndex >= 0 && nextIndex !== activeIndex) {
      setIndex(nextIndex);
      notify(`Now in ${groups[nextIndex].label}.`);
    }
  };
  const handleAisleLeaving = (event: Extract<AisleEvent<ItemRecord>, { type: 'left' }>) => {
    if (!event.remainingItems.length) return;
    const aisleLabel = aisles.find((aisle) => aisle.id === event.fromAisleId)?.label ?? 'this aisle';
    const message = `Before you leave: you still need ${event.remainingItems.map(itemDescription).join(', ')} here.`;
    notify(message);
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
    onNag?.({ listId, aisleId: event.fromAisleId, aisleLabel, message, missingItems: event.remainingItems });
  };
  const toggle = async (item: ItemRecord) => {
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
      <Pressable accessibilityRole="button" onPress={() => { setCameraError(''); setCameraOn(true); }} disabled={cameraOn} style={[styles.cameraButton, cameraOn && styles.disabled]}><Text style={styles.buttonText}>Open camera scanner</Text></Pressable>
      <Text style={styles.headerSub}>Android OCR suggestions need confirmation. Drag or resize the preview.</Text>
      {cameraError ? <Text accessibilityRole="alert" style={styles.error}>{cameraError}</Text> : null}
    </ScrollView>
    {cameraOn && <CameraPreview key={listId} listId={listId} items={items} aliases={aliases} aisles={aisles} currentAisleId={current?.key === 'unassigned' ? null : current ? Number(current.key) : null} busy={busy} onTick={onDetectionTick} onAisleChanged={handleAisleChanged} onAisleLeaving={handleAisleLeaving} onClose={() => setCameraOn(false)} onError={setCameraError} />}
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
  pip: { position: 'absolute', backgroundColor: '#171c19', borderColor: '#fff', borderWidth: 3, borderRadius: 12, overflow: 'hidden' }, pipHit: { borderColor: '#13d66b' }, pipMiss: { borderColor: '#969b99' }, pipError: { borderColor: '#d34a4a' }, pipTop: { flexDirection: 'row', backgroundColor: '#15271fd9', alignItems: 'center' }, drag: { flex: 1, padding: 8 }, close: { paddingHorizontal: 10, paddingVertical: 5 }, pipText: { color: '#fff', fontWeight: '800' }, cameraPlaceholder: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 10 }, resize: { position: 'absolute', right: 0, bottom: 0, padding: 10, backgroundColor: '#15271fd9' },
  detectionPanel: { flexShrink: 1, alignSelf: 'stretch', backgroundColor: '#15271fe8', padding: 6 }, candidates: { flexGrow: 0 }, candidateButton: { backgroundColor: '#24765a', marginTop: 4, padding: 7, borderRadius: 6 },
  toast: { position: 'absolute', top: 16, left: 20, right: 20, borderRadius: 12, backgroundColor: '#a4112c', padding: 14 }, toastText: { color: 'white', fontWeight: '800', textAlign: 'center' },
});
