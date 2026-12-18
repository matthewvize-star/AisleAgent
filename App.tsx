import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listRepository } from './src/lists/sqliteRepository';
import type { ItemInput, ItemRecord } from './src/lists/types';
import { christmasItems } from './src/db/seed';
import { StorePicker, type SelectedStore } from './src/places';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
type Store = ReturnType<typeof listRepository.getStores>[number];
type Aisle = ReturnType<typeof listRepository.getAisles>[number];
type Product = ReturnType<typeof listRepository.getProducts>[number];
type DraftItem = ItemInput & { key: number };

function groupItems<T extends { aisleId?: number | null }>(items: T[], aisles: Aisle[]) {
  const sections = aisles.map((aisle) => ({ key: String(aisle.id), label: aisle.label, items: items.filter((item) => item.aisleId === aisle.id) }));
  sections.push({ key: 'unassigned', label: 'Unassigned', items: items.filter((item) => !aisles.some((aisle) => aisle.id === item.aisleId)) });
  return sections.filter((section) => section.items.length > 0);
}

function Button({ title, onPress, disabled, secondary, danger, label }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean; danger?: boolean; label?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, danger && styles.danger, disabled && styles.disabled]}><Text style={[styles.buttonText, secondary && styles.secondaryText, danger && styles.dangerText]}>{title}</Text></Pressable>;
}

function AisleChoices({ aisles, value, onChange }: { aisles: Aisle[]; value: number | null; onChange: (id: number) => void }) {
  return <View style={styles.chips}>{aisles.map((aisle) => <Pressable key={aisle.id} accessibilityRole="radio" accessibilityState={{ checked: value === aisle.id }} onPress={() => onChange(aisle.id)} style={[styles.chip, value === aisle.id && styles.chipSelected]}><Text style={[styles.chipText, value === aisle.id && styles.chipSelectedText]}>{aisle.label}</Text></Pressable>)}</View>;
}

function AddItems({ aisles, products, onAdd, busy }: { aisles: Aisle[]; products: Product[]; onAdd: (item: ItemInput) => Promise<boolean>; busy: boolean }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [manual, setManual] = useState(false);
  const [manualName, setManualName] = useState('');
  const [aisleId, setAisleId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const matches = products.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const name = manual ? manualName.trim() : selected?.name ?? '';
  const add = async () => {
    if (!name || aisleId === null) return;
    const saved = await onAdd({ name, quantity, unit: 'each', aisleId, ...(selected && !manual ? { productId: selected.id } : {}) });
    if (!saved) return;
    setSelected(null); setManual(false); setManualName(''); setAisleId(null); setQuantity(1); setSearch('');
  };
  return <View style={styles.card}>
    <Text style={styles.cardTitle}>Add items</Text>
    <Text style={styles.muted}>Choose a product, or add your own.</Text>
    <TextInput accessibilityLabel="Search products" value={search} onChangeText={setSearch} placeholder="Search products" placeholderTextColor="#697d72" style={styles.input} />
    {!manual && !selected && <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.productList}>{matches.length ? matches.map((product) => <Pressable key={product.id} accessibilityRole="button" onPress={() => { setSelected(product); setAisleId(aisles.some((a) => a.id === product.aisleId) ? product.aisleId : null); }} style={styles.product}><Text style={styles.itemName}>{product.name}</Text><Text style={styles.muted}>{aisles.find((a) => a.id === product.aisleId)?.label ?? 'Choose an aisle'}</Text></Pressable>) : <Text style={styles.muted}>No products found. Add an item manually.</Text>}</ScrollView>}
    {!manual && !selected && <Button title="Add a different item" secondary onPress={() => { setManual(true); setAisleId(null); }} />}
    {manual && <TextInput accessibilityLabel="Manual item name" value={manualName} onChangeText={setManualName} placeholder="Item name" placeholderTextColor="#697d72" style={styles.input} />}
    {selected && <Text style={styles.itemName}>Selected: {selected.name}</Text>}
    {(selected || manual) && <>
      <Text style={styles.label}>Assign an aisle</Text><AisleChoices aisles={aisles} value={aisleId} onChange={setAisleId} />
      {!aisles.length && <Text style={styles.error}>No aisles are available for this store.</Text>}
      <View style={styles.row}><Text style={styles.label}>Quantity</Text><Button title="−" label="Decrease new item quantity" secondary disabled={quantity <= 1} onPress={() => setQuantity(quantity - 1)} /><Text style={styles.quantity}>{quantity}</Text><Button title="+" label="Increase new item quantity" secondary onPress={() => setQuantity(quantity + 1)} /></View>
      <View style={styles.row}><Button title="Cancel item" secondary onPress={() => { setManual(false); setSelected(null); setAisleId(null); }} /><Button title="Add to list" disabled={!name || aisleId === null || busy} onPress={add} /></View>
    </>}
  </View>;
}

function ShoppingApp() {
  const cache = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<'plan' | 'shop'>('plan');
  const [creating, setCreating] = useState(false);
  const [createStep, setCreateStep] = useState<'store' | 'details' | 'review'>('store');
  const [draftSource, setDraftSource] = useState<'blank' | 'christmas'>('blank');
  const [loadedSource, setLoadedSource] = useState<'blank' | 'christmas' | null>(null);
  const [picking, setPicking] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftStore, setDraftStore] = useState<Store | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [nextKey, setNextKey] = useState(0);
  const [rename, setRename] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [draftAssigning, setDraftAssigning] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listsQuery = useQuery({ queryKey: ['lists'], queryFn: () => listRepository.getLists() });
  const storesQuery = useQuery({ queryKey: ['stores'], queryFn: () => listRepository.getStores() });
  const lists = listsQuery.data ?? [];
  const active = lists.find((list) => list.id === selectedId) ?? lists[0] ?? null;
  const storeId = creating ? draftStore?.id : active?.storeId;
  const aislesQuery = useQuery({ queryKey: ['aisles', storeId], queryFn: () => listRepository.getAisles(storeId!), enabled: storeId != null });
  const productsQuery = useQuery({ queryKey: ['products', storeId], queryFn: () => listRepository.getProducts(storeId!), enabled: storeId != null });
  const itemsQuery = useQuery({ queryKey: ['items', active?.id], queryFn: () => listRepository.getItems(active!.id), enabled: !!active });
  const aisles = aislesQuery.data ?? [];
  const items = itemsQuery.data ?? [];
  const currentStore = storesQuery.data?.find((store) => store.id === active?.storeId);
  const fail = (err: unknown) => setError(err instanceof Error ? err.message : String(err));
  const refresh = async () => { await Promise.all([cache.invalidateQueries({ queryKey: ['lists'] }), cache.invalidateQueries({ queryKey: ['items'] }), cache.invalidateQueries({ queryKey: ['stores'] }), cache.invalidateQueries({ queryKey: ['aisles'] }), cache.invalidateQueries({ queryKey: ['products'] })]); };
  const mutation = useMutation({ mutationFn: async (action: () => void) => action(), onSuccess: async () => { setError(null); await refresh(); }, onError: fail });
  const run = (action: () => void) => mutation.mutate(action);
  const requireResult = <T,>(result: T | null | false): T => { if (!result) throw new Error('The list or item could not be updated. Please try again.'); return result; };
  const selectStore = (store: Store) => {
    const apply = () => {
      if (creating) { setDraftStore(store); if (draftStore?.id !== store.id) { setDraftItems([]); setLoadedSource(null); setDraftAssigning(null); } }
      else if (active && active.storeId == null) run(() => { requireResult(listRepository.updateList(active.id, { storeId: store.id })); });
      setPicking(false);
    };
    if (creating && draftStore && draftStore.id !== store.id && draftItems.length) {
      setPicking(false);
      Alert.alert('Change store?', 'Items in this unsaved list will be removed because aisles belong to the selected store.', [{ text: 'Keep current store', style: 'cancel' }, { text: 'Change store', style: 'destructive', onPress: apply }]);
    } else apply();
  };
  const selectMappedStore = (store: SelectedStore) => {
    try {
      const saved = listRepository.upsertPlaceStore({ placeId: store.id, name: store.name, lat: store.latitude, lng: store.longitude, providerKey: store.id.startsWith('manual:') ? 'manual' : 'google' });
      selectStore(saved); void refresh();
    } catch (err) { fail(err); setPicking(false); }
  };
  const savedStores: SelectedStore[] = (storesQuery.data ?? []).filter((s) => s.placeId != null && s.lat != null && s.lng != null).map((s) => ({ id: s.placeId!, name: s.name, latitude: s.lat!, longitude: s.lng!, address: null }));
  const cancelCreate = () => { setCreating(false); setDraftName(''); setDraftItems([]); setDraftStore(null); setPicking(false); setCreateStep('store'); setDraftSource('blank'); setLoadedSource(null); setDraftAssigning(null); setNextKey(0); };
  const confirmCancelCreate = () => {
    if (!draftName.trim() && !draftItems.length) { cancelCreate(); return; }
    Alert.alert('Discard this list?', 'Your unsaved list and items will be discarded.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: cancelCreate }]);
  };
  const openCreate = () => { setCreating(true); setMode('plan'); setRename(null); setError(null); };
  const updateQuantity = (item: ItemRecord, amount: number) => active && run(() => { requireResult(listRepository.updateItem(active.id, item.id, { quantity: item.quantity + amount })); });
  const updateDraftQuantity = (key: number, amount: number) => setDraftItems((old) => old.map((item) => item.key === key ? { ...item, quantity: item.quantity + amount } : item));
  const reviewDraft = () => {
    const proceed = () => {
      if (loadedSource !== draftSource) {
        const initial = draftSource === 'christmas' ? christmasItems.map((item, key) => ({
          key, name: item.name, quantity: item.quantity, unit: 'each',
          aisleId: aisles.find((aisle) => aisle.label === item.aisle)?.id ?? null,
          note: 'note' in item ? item.note : null,
        })) : [];
        setDraftItems(initial); setNextKey(initial.length); setLoadedSource(draftSource); setDraftAssigning(null);
      }
      setCreateStep('review');
    };
    if (loadedSource !== null && loadedSource !== draftSource && draftItems.length) {
      Alert.alert('Change list source?', 'Your current unsaved items will be replaced.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Replace items', style: 'destructive', onPress: proceed }]);
    } else proceed();
  };
  const queryError = listsQuery.error ?? storesQuery.error ?? itemsQuery.error ?? aislesQuery.error ?? productsQuery.error;
  const shownError = error ?? (queryError instanceof Error ? queryError.message : queryError ? String(queryError) : null);
  if (picking) return <SafeAreaView style={styles.safe}><StatusBar style="light" /><StorePicker savedStores={savedStores} onSelect={selectMappedStore} onCancel={() => setPicking(false)} /></SafeAreaView>;
  return <SafeAreaView style={styles.safe}><StatusBar style="light" /><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <View style={styles.header}><Text style={styles.eyebrow}>SHOP WITH A PLAN</Text><Text style={styles.title}>AisleMate</Text><Text style={styles.headerSub}>{mode === 'shop' && active ? active.name : 'Your lists, saved on this device'}</Text></View>
    {shownError && <View accessibilityRole="alert" style={styles.errorBox}><Text style={styles.error}>{shownError}</Text><Button title={error ? 'Dismiss' : 'Retry'} secondary onPress={() => { if (error) setError(null); else void refresh(); }} /></View>}
    {!creating && mode === 'shop' && active ? <>
      <View style={styles.shopHeader}><Text style={styles.whiteTitle}>SHOP · {items.filter((item) => item.checked).length} / {items.length} collected</Text><Button title="Back to plan" secondary onPress={() => setMode('plan')} /></View>
      {groupItems(items, aisles).map((section) => <View key={section.key} style={styles.card}><Text style={styles.cardTitle}>{section.label}</Text>{section.items.map((item) => <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.checked }} accessibilityLabel={`${item.name}, ${item.quantity} ${item.unit}`} disabled={mutation.isPending} onPress={() => run(() => { requireResult(listRepository.setItemChecked(active.id, item.id, !item.checked)); })} style={styles.itemRow}><View style={[styles.check, item.checked && styles.checked]}><Text style={styles.checkText}>{item.checked ? '✓' : ''}</Text></View><View style={styles.flex}><Text style={[styles.itemName, item.checked && styles.done]}>{item.name}</Text>{item.note ? <Text style={styles.muted}>{item.note}</Text> : null}</View><Text style={styles.quantity}>{item.quantity} {item.unit}</Text></Pressable>)}</View>)}
    </> : <>
      <View style={styles.card}><View style={styles.rowBetween}><Text style={styles.cardTitle}>Your lists</Text>{!creating && <Button title="New list" onPress={openCreate} />}</View>
        {listsQuery.isLoading && <Text style={styles.muted}>Loading lists…</Text>}
        {!creating && <View style={styles.chips}>{lists.map((list) => <Pressable key={list.id} accessibilityRole="button" accessibilityState={{ selected: list.id === active?.id }} onPress={() => { setSelectedId(list.id); setRename(null); setAssigning(null); setError(null); }} style={[styles.chip, list.id === active?.id && styles.chipSelected]}><Text style={[styles.chipText, list.id === active?.id && styles.chipSelectedText]}>{list.name}</Text></Pressable>)}</View>}
      </View>
      {creating ? <>
        {createStep === 'store' && <View style={styles.card}><Text style={styles.cardTitle}>1. Choose a store</Text><Button title={draftStore ? 'Choose a different store on map' : 'Choose store on map'} secondary onPress={() => setPicking(true)} />
          <Text style={styles.muted}>Or choose a saved store offline:</Text><View style={styles.chips}>{(storesQuery.data ?? []).map((store) => <Pressable key={store.id} accessibilityRole="radio" accessibilityState={{ checked: store.id === draftStore?.id }} onPress={() => { if (draftStore?.id !== store.id) selectStore(store); }} style={[styles.chip, store.id === draftStore?.id && styles.chipSelected]}><Text style={[styles.chipText, store.id === draftStore?.id && styles.chipSelectedText]}>{store.name}</Text></Pressable>)}</View>
          {draftStore && <Text style={styles.muted}>Selected: {draftStore.name}</Text>}
          <View style={styles.row}><Button title="Cancel" secondary onPress={confirmCancelCreate} /><Button title="Continue" disabled={!draftStore} onPress={() => setCreateStep('details')} /></View>
        </View>}
        {createStep === 'details' && <View style={styles.card}><Text style={styles.cardTitle}>2. Name and starting list</Text><Text style={styles.muted}>Store: {draftStore?.name}</Text><TextInput accessibilityLabel="List name" value={draftName} onChangeText={setDraftName} placeholder="List name" placeholderTextColor="#697d72" style={styles.input} /><Text style={styles.label}>Start with</Text><View style={styles.chips}>{(['blank', 'christmas'] as const).map((source) => <Pressable key={source} accessibilityRole="radio" accessibilityState={{ checked: draftSource === source }} onPress={() => setDraftSource(source)} style={[styles.chip, draftSource === source && styles.chipSelected]}><Text style={[styles.chipText, draftSource === source && styles.chipSelectedText]}>{source === 'blank' ? 'Blank' : 'Christmas template'}</Text></Pressable>)}</View>
          <View style={styles.row}><Button title="Back" secondary onPress={() => setCreateStep('store')} /><Button title="Review items" disabled={!draftName.trim() || aislesQuery.isLoading || aislesQuery.isError} onPress={reviewDraft} /></View>
        </View>}
        {createStep === 'review' && draftStore && <><View style={styles.card}><Text style={styles.cardTitle}>3. Review {draftName}</Text><Text style={styles.muted}>Store: {draftStore.name} · {draftSource === 'blank' ? 'Blank list' : 'Christmas template'}</Text>{!draftItems.length && <Text style={styles.muted}>No items added yet.</Text>}
          {groupItems(draftItems, aisles).map((section) => <View key={section.key}><Text style={styles.label}>{section.label}</Text>{section.items.map((item) => <View key={item.key}><View style={styles.itemRow}><View style={styles.flex}><Text style={styles.itemName}>{item.name}</Text>{item.note ? <Text style={styles.muted}>{item.note}</Text> : null}</View><Button title="−" label={`Decrease ${item.name} quantity`} secondary disabled={item.quantity <= 1} onPress={() => updateDraftQuantity(item.key, -1)} /><Text style={styles.quantity}>{item.quantity}</Text><Button title="+" label={`Increase ${item.name} quantity`} secondary onPress={() => updateDraftQuantity(item.key, 1)} /><Button title="×" label={`Remove ${item.name}`} secondary danger onPress={() => setDraftItems((old) => old.filter((i) => i.key !== item.key))} /></View><Button title={draftAssigning === item.key ? 'Cancel aisle change' : 'Change aisle'} secondary onPress={() => setDraftAssigning(draftAssigning === item.key ? null : item.key)} />{draftAssigning === item.key && <AisleChoices aisles={aisles} value={item.aisleId ?? null} onChange={(id) => { setDraftItems((old) => old.map((i) => i.key === item.key ? { ...i, aisleId: id } : i)); setDraftAssigning(null); }} />}</View>)}</View>)}
        </View>
        {aislesQuery.isLoading || productsQuery.isLoading ? <View style={styles.card}><Text style={styles.muted}>Loading store items…</Text></View> : !aislesQuery.isError && !productsQuery.isError && <AddItems key={`draft-${draftStore.id}`} aisles={aisles} products={productsQuery.data ?? []} busy={mutation.isPending} onAdd={async (item) => { setDraftItems((old) => [...old, { ...item, key: nextKey }]); setNextKey(nextKey + 1); return true; }} />}
        <View style={styles.row}><Button title="Back" secondary onPress={() => setCreateStep('details')} /><Button title="Cancel" secondary onPress={confirmCancelCreate} /><Button title="Save list" disabled={!draftName.trim() || mutation.isPending} onPress={() => { run(() => { const list = listRepository.createList({ name: draftName.trim(), storeId: draftStore.id }, draftItems.map(({ key, ...item }) => item)); setSelectedId(list.id); cancelCreate(); }); }} /></View></>}
      </> : active ? <>
        <View style={styles.card}><Text style={styles.eyebrowDark}>PLAN</Text>{rename !== null ? <View style={styles.row}><TextInput accessibilityLabel="Rename list" value={rename} onChangeText={setRename} style={[styles.input, styles.flex]} /><Button title="Save" disabled={!rename.trim() || mutation.isPending} onPress={() => run(() => { requireResult(listRepository.updateList(active.id, { name: rename.trim() })); setRename(null); })} /><Button title="Cancel" secondary onPress={() => setRename(null)} /></View> : <View style={styles.rowBetween}><Text style={styles.cardTitle}>{active.name}</Text><Button title="Rename" secondary onPress={() => setRename(active.name)} /></View>}
          <Text style={styles.muted}>{currentStore ? `Store: ${currentStore.name}` : 'Choose a store to plan this list.'}</Text>
          {active.storeId == null && <><Button title="Choose store on map" secondary onPress={() => setPicking(true)} /><Text style={styles.muted}>Or choose a saved store offline:</Text><View style={styles.chips}>{(storesQuery.data ?? []).map((store) => <Pressable key={store.id} accessibilityRole="button" onPress={() => selectStore(store)} style={styles.chip}><Text style={styles.chipText}>{store.name}</Text></Pressable>)}</View><Text style={styles.muted}>Existing items will be kept. Assign each item to an aisle after choosing a store.</Text></>}
          <View style={styles.row}><Button title="Start shopping" disabled={!active.storeId || !items.length || itemsQuery.isLoading || aislesQuery.isLoading || itemsQuery.isError || aislesQuery.isError || mutation.isPending} onPress={() => setMode('shop')} /><Button title="Delete list" secondary danger onPress={() => Alert.alert('Delete this list?', `“${active.name}” and its items will be permanently deleted.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => { requireResult(listRepository.deleteList(active.id)); setSelectedId(null); }) }])} /></View>
        </View>
        <View style={styles.card}><Text style={styles.cardTitle}>List items</Text>{itemsQuery.isLoading ? <Text style={styles.muted}>Loading items…</Text> : !items.length ? <Text style={styles.muted}>No items yet.</Text> : groupItems(items, aisles).map((section) => <View key={section.key}><Text style={styles.label}>{section.label}</Text>{section.items.map((item) => <View key={item.id}><View style={styles.itemRow}><View style={styles.flex}><Text style={styles.itemName}>{item.name}</Text>{item.note ? <Text style={styles.muted}>{item.note}</Text> : null}</View><Button title="−" label={`Decrease ${item.name} quantity`} secondary disabled={item.quantity <= 1 || mutation.isPending} onPress={() => updateQuantity(item, -1)} /><Text style={styles.quantity}>{item.quantity}</Text><Button title="+" label={`Increase ${item.name} quantity`} secondary disabled={mutation.isPending} onPress={() => updateQuantity(item, 1)} /><Button title="×" label={`Remove ${item.name}`} secondary danger disabled={mutation.isPending} onPress={() => run(() => { requireResult(listRepository.deleteItem(active.id, item.id)); })} /></View>{active.storeId != null && <><Button title={assigning === item.id ? 'Cancel aisle change' : 'Change aisle'} secondary disabled={mutation.isPending} onPress={() => setAssigning(assigning === item.id ? null : item.id)} />{assigning === item.id && <AisleChoices aisles={aisles} value={item.aisleId} onChange={(id) => run(() => { requireResult(listRepository.updateItem(active.id, item.id, { aisleId: id })); setAssigning(null); })} />}</>}</View>)}</View>)}</View>
        {active.storeId != null && (aislesQuery.isLoading || productsQuery.isLoading ? <View style={styles.card}><Text style={styles.muted}>Loading store items…</Text></View> : !aislesQuery.isError && !productsQuery.isError && <AddItems key={`${active.id}-${active.storeId}`} aisles={aisles} products={productsQuery.data ?? []} busy={mutation.isPending} onAdd={async (item) => { try { await mutation.mutateAsync(() => { requireResult(listRepository.addItem(active.id, item)); }); return true; } catch { return false; } }} />)}
      </> : !listsQuery.isLoading && <View style={styles.card}><Text style={styles.muted}>Create a list to get started.</Text><Button title="New list" onPress={openCreate} /></View>}
    </>}
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

export default function App() { return <QueryClientProvider client={queryClient}><ShoppingApp /></QueryClientProvider>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0f4a35' }, flex: { flex: 1 }, content: { padding: 14, gap: 12, paddingBottom: 42 },
  header: { alignItems: 'center', paddingVertical: 12 }, eyebrow: { color: '#b5dbc8', fontWeight: '800', letterSpacing: 1.4, fontSize: 11 }, title: { color: '#fff', fontSize: 30, fontWeight: '900' }, headerSub: { color: '#e1efe7', marginTop: 4 },
  card: { backgroundColor: '#fbfdfc', borderRadius: 14, padding: 15, gap: 10 }, cardTitle: { color: '#1a5c3a', fontSize: 19, fontWeight: '800' }, eyebrowDark: { color: '#1a5c3a', fontSize: 11, letterSpacing: 1.2, fontWeight: '800' },
  muted: { color: '#5b6b63', fontSize: 13 }, label: { color: '#233e30', fontWeight: '800', marginTop: 4 }, itemName: { color: '#17261f', fontSize: 16, fontWeight: '700' }, quantity: { color: '#1a5c3a', fontWeight: '800' },
  input: { borderWidth: 1.5, borderColor: '#ccddd3', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, color: '#17261f', minWidth: 100 }, row: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }, rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  button: { backgroundColor: '#1a8a4a', paddingHorizontal: 13, paddingVertical: 10, minHeight: 40, justifyContent: 'center', borderRadius: 10 }, buttonText: { color: '#fff', fontWeight: '800', textAlign: 'center' }, secondary: { backgroundColor: '#f5faf7', borderWidth: 1, borderColor: '#b7ccbf' }, secondaryText: { color: '#1a5c3a' }, danger: { borderColor: '#c98894' }, dangerText: { color: '#a4112c' }, disabled: { opacity: 0.4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: '#c7d8ce', borderRadius: 20, backgroundColor: '#fff' }, chipSelected: { backgroundColor: '#1a5c3a', borderColor: '#1a5c3a' }, chipText: { color: '#1a5c3a', fontWeight: '700' }, chipSelectedText: { color: '#fff' },
  productList: { maxHeight: 240 }, product: { borderTopWidth: 1, borderColor: '#dbe6e0', paddingVertical: 9 }, itemRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, borderTopWidth: 1, borderColor: '#dbe6e0' }, check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#788f81', alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: '#b3122e', borderColor: '#b3122e' }, checkText: { color: '#fff', fontWeight: '900' }, done: { color: '#718078', textDecorationLine: 'line-through' }, shopHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, whiteTitle: { color: '#fff', fontWeight: '800', flex: 1 }, errorBox: { backgroundColor: '#fff2f3', borderRadius: 12, padding: 12, gap: 8 }, error: { color: '#a4112c', fontWeight: '700' },
});
