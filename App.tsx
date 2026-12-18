import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { listRepository } from './src/lists/sqliteRepository';
import type { ItemAliasRecord, ItemInput, ItemRecord, StoreRemapResult } from './src/lists/types';
import { christmasItems } from './src/db/seed';
import { StorePicker, type SelectedStore } from './src/places';
import { ShoppingGuide } from './src/shopping/ShoppingGuide';
import { createExpoSpeechAdapter } from './src/voice/expoSpeechAdapter';
import { TourVoiceController } from './src/voice/tourVoice';
import { TextImportEditor } from './src/text/TextImportEditor';
import { RecipeSearchEditor } from './src/recipes/RecipeSearchEditor';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
type Store = ReturnType<typeof listRepository.getStores>[number];
type Aisle = ReturnType<typeof listRepository.getAisles>[number];
type Product = ReturnType<typeof listRepository.getProducts>[number];
type DraftItem = ItemInput & { key: number };
type ListSource = 'blank' | 'paste' | 'recipe' | 'christmas';

function groupItems<T extends { aisleId?: number | null }>(items: T[], aisles: Aisle[]) {
  const sections = aisles.map((aisle) => ({ key: String(aisle.id), label: aisle.label, items: items.filter((item) => item.aisleId === aisle.id) }));
  sections.push({ key: 'unassigned', label: 'Unassigned', items: items.filter((item) => !aisles.some((aisle) => aisle.id === item.aisleId)) });
  return sections.filter((section) => section.items.length > 0);
}

function Button({ title, onPress, disabled, secondary, danger, label }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean; danger?: boolean; label?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, danger && styles.danger, disabled && styles.disabled]}><Text style={[styles.buttonText, secondary && styles.secondaryText, danger && styles.dangerText]}>{title}</Text></Pressable>;
}

function AliasEditor({ item, aliases, busy, onAdd, onDelete }: { item: ItemRecord; aliases: ItemAliasRecord[]; busy: boolean; onAdd: (value: string) => Promise<boolean>; onDelete: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  return <View>
    <Button title={open ? 'Close OCR aliases' : 'Manage OCR aliases'} label={`Manage OCR aliases for ${item.name}`} secondary onPress={() => setOpen(!open)} />
    {open && <View>
      <Text style={styles.muted}>Alternative package text for {item.name}, saved on this device.</Text>
      {aliases.map((alias) => <View key={alias.id} style={styles.row}><Text style={styles.muted}>{alias.alias}</Text><Button title="Remove" label={`Remove alias ${alias.alias} for ${item.name}`} secondary danger disabled={busy} onPress={() => onDelete(alias.id)} /></View>)}
      <View style={styles.row}><TextInput accessibilityLabel={`New OCR alias for ${item.name}`} value={value} onChangeText={setValue} style={[styles.input, styles.flex]} placeholder="Package text" /><Button title="Add alias" disabled={busy || !value.trim()} onPress={() => { void onAdd(value).then((added) => { if (added) setValue(''); }); }} /></View>
    </View>}
  </View>;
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

function ShopWithVoice({ controller, ...props }: ComponentProps<typeof ShoppingGuide> & { controller: TourVoiceController }) {
  const scope = useRef(Symbol('shop voice')).current;
  const [enabled, setEnabled] = useState(false);
  const [starting, setStarting] = useState(false);
  const enabledRef = useRef(false);
  const mounted = useRef(false);
  const request = useRef(0);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; request.current++; controller.disable(scope); };
  }, [controller, scope]);
  const toggleVoice = () => {
    const next = !enabledRef.current;
    enabledRef.current = next;
    setEnabled(next);
    const id = ++request.current;
    if (!next) { setStarting(false); controller.disable(scope); return; }
    setStarting(true);
    void controller.enable(scope).then((ready) => {
      if (!mounted.current || request.current !== id) return;
      setStarting(false);
      if (!ready) { enabledRef.current = false; setEnabled(false); }
    });
  };
  return <ShoppingGuide {...props} voiceEnabled={enabled} voiceStarting={starting} onVoiceToggle={toggleVoice}
    onBack={() => { controller.disable(scope); props.onBack(); }}
    onNag={(event) => {
      if (event.listId !== props.listId) return;
      controller.enqueue(scope, { type: 'missed-items', items: event.missingItems.map((item) => ({
        itemId: `${event.listId}:${item.id}`,
        description: `${item.quantity} ${item.unit === 'each' ? '' : `${item.unit} `}${item.name}`,
      })) });
    }}
    onAisleComplete={(event) => {
      if (event.listId === props.listId) controller.enqueue(scope, { type: 'aisle-complete', aisleLabel: event.aisleLabel });
    }} />;
}

function ShoppingApp() {
  const cache = useQueryClient();
  const voice = useRef<TourVoiceController | null>(null);
  if (!voice.current) voice.current = new TourVoiceController(createExpoSpeechAdapter, (error) => {
    Alert.alert('Voice guidance error', error instanceof Error ? error.message : String(error));
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<'plan' | 'shop'>('plan');
  const [creating, setCreating] = useState(false);
  const [createStep, setCreateStep] = useState<'store' | 'details' | 'review'>('store');
  const [draftSource, setDraftSource] = useState<ListSource>('blank');
  const [loadedSource, setLoadedSource] = useState<ListSource | null>(null);
  const [textImportOpen, setTextImportOpen] = useState(false);
  const [textImported, setTextImported] = useState(false);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [recipeImported, setRecipeImported] = useState(false);
  const [existingRecipeOpen, setExistingRecipeOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftStore, setDraftStore] = useState<Store | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [nextKey, setNextKey] = useState(0);
  const [rename, setRename] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [draftAssigning, setDraftAssigning] = useState<number | null>(null);
  const [remapReport, setRemapReport] = useState<StoreRemapResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listsQuery = useQuery({ queryKey: ['lists'], queryFn: () => listRepository.getLists() });
  const storesQuery = useQuery({ queryKey: ['stores'], queryFn: () => listRepository.getStores() });
  const lists = listsQuery.data ?? [];
  const active = lists.find((list) => list.id === selectedId) ?? lists[0] ?? null;
  const storeId = creating ? draftStore?.id : active?.storeId;
  const aislesQuery = useQuery({ queryKey: ['aisles', storeId], queryFn: () => listRepository.getAisles(storeId!), enabled: storeId != null });
  const productsQuery = useQuery({ queryKey: ['products', storeId], queryFn: () => listRepository.getProducts(storeId!), enabled: storeId != null });
  const itemsQuery = useQuery({ queryKey: ['items', active?.id], queryFn: () => listRepository.getItems(active!.id), enabled: !!active });
  const aliasesQuery = useQuery({ queryKey: ['itemAliases', active?.id], queryFn: () => listRepository.getItemAliases(active!.id), enabled: !!active });
  const aisles = aislesQuery.data ?? [];
  const items = itemsQuery.data ?? [];
  const currentStore = storesQuery.data?.find((store) => store.id === active?.storeId);
  const fail = (err: unknown) => setError(err instanceof Error ? err.message : String(err));
  const refresh = async () => { await Promise.all([cache.invalidateQueries({ queryKey: ['lists'] }), cache.invalidateQueries({ queryKey: ['items'] }), cache.invalidateQueries({ queryKey: ['itemAliases'] }), cache.invalidateQueries({ queryKey: ['stores'] }), cache.invalidateQueries({ queryKey: ['aisles'] }), cache.invalidateQueries({ queryKey: ['products'] })]); };
  const mutation = useMutation({ mutationFn: async (action: () => void) => action(), onSuccess: async () => { setError(null); await refresh(); }, onError: fail });
  const run = (action: () => void) => mutation.mutate(action);
  const requireResult = <T,>(result: T | null | false): T => { if (!result) throw new Error('The list or item could not be updated. Please try again.'); return result; };
  const selectStore = (store: Store) => {
    const apply = () => {
      if (creating) { setDraftStore(store); if (draftStore?.id !== store.id) { setDraftItems([]); setLoadedSource(null); setDraftAssigning(null); } }
      setPicking(false);
    };
    if (!creating && active && active.storeId !== store.id) {
      setPicking(false);
      Alert.alert(active.storeId == null ? 'Assign this store?' : 'Change store?', `Items, quantities and ticks will be kept. Aisle and product associations will be updated for ${store.name}; please review the list afterwards.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: active.storeId == null ? 'Assign store' : 'Change store', onPress: () => run(() => { setRemapReport(requireResult(listRepository.remapListStore(active.id, store.id))); }) },
      ]);
    } else if (creating && draftStore && draftStore.id !== store.id && draftItems.length) {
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
  const cancelCreate = () => { setCreating(false); setDraftName(''); setDraftItems([]); setDraftStore(null); setPicking(false); setCreateStep('store'); setDraftSource('blank'); setLoadedSource(null); setTextImportOpen(false); setTextImported(false); setRecipeOpen(false); setRecipeImported(false); setExistingRecipeOpen(false); setDraftAssigning(null); setNextKey(0); };
  const confirmCancelCreate = () => {
    if (!draftName.trim() && !draftItems.length) { cancelCreate(); return; }
    Alert.alert('Discard this list?', 'Your unsaved list and items will be discarded.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: cancelCreate }]);
  };
  const openCreate = () => { setCreating(true); setMode('plan'); setExistingRecipeOpen(false); setRename(null); setError(null); };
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
        setTextImportOpen(draftSource === 'paste'); setTextImported(false);
        setRecipeOpen(draftSource === 'recipe'); setRecipeImported(false);
      }
      setCreateStep('review');
    };
    if (loadedSource !== null && loadedSource !== draftSource && draftItems.length) {
      Alert.alert('Change list source?', 'Your current unsaved items will be replaced.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Replace items', style: 'destructive', onPress: proceed }]);
    } else proceed();
  };
  const queryError = listsQuery.error ?? storesQuery.error ?? itemsQuery.error ?? aliasesQuery.error ?? aislesQuery.error ?? productsQuery.error;
  const shownError = error ?? (queryError instanceof Error ? queryError.message : queryError ? String(queryError) : null);
  if (picking) return <SafeAreaView style={styles.safe}><StatusBar style="light" /><StorePicker savedStores={savedStores} onSelect={selectMappedStore} onCancel={() => setPicking(false)} /></SafeAreaView>;
  if (!creating && mode === 'shop' && active) return <SafeAreaView style={styles.safe}><StatusBar style="light" /><ShopWithVoice controller={voice.current} key={active.id} listId={active.id} listName={active.name} storeName={currentStore?.name} items={items} aliases={(aliasesQuery.data ?? []).filter((alias) => alias.listId === active.id).map((alias) => ({ listId: alias.listId, itemId: alias.itemId, aliases: [alias.alias] }))} aisles={aisles} busy={mutation.isPending} error={shownError} onBack={() => setMode('plan')} onToggle={async (item) => { try { await mutation.mutateAsync(() => { requireResult(listRepository.setItemChecked(active.id, item.id, !item.checked)); }); return true; } catch { return false; } }} onDetectionTick={async (item) => {
    try {
      await mutation.mutateAsync(() => {
        const current = listRepository.getItems(active.id).find((entry) => entry.id === item.id);
        if (item.listId !== active.id || !current || current.checked || current.name !== item.name ||
            current.quantity !== item.quantity || current.unit !== item.unit) throw new Error('The item changed; scan it again before confirming.');
        requireResult(listRepository.setItemChecked(active.id, item.id, true));
      });
      return true;
    } catch { return false; }
  }} /></SafeAreaView>;
  return <SafeAreaView style={styles.safe}><StatusBar style="light" /><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <View style={styles.header}><Text style={styles.eyebrow}>SHOP WITH A PLAN</Text><Text style={styles.title}>AisleMate</Text><Text style={styles.headerSub}>{mode === 'shop' && active ? active.name : 'Your lists, saved on this device'}</Text></View>
    {shownError && <View accessibilityRole="alert" style={styles.errorBox}><Text style={styles.error}>{shownError}</Text><Button title={error ? 'Dismiss' : 'Retry'} secondary onPress={() => { if (error) setError(null); else void refresh(); }} /></View>}
      <View style={styles.card}><View style={styles.rowBetween}><Text style={styles.cardTitle}>Your lists</Text>{!creating && <Button title="New list" onPress={openCreate} />}</View>
        {listsQuery.isLoading && <Text style={styles.muted}>Loading lists…</Text>}
        {!creating && <View style={styles.chips}>{lists.map((list) => <Pressable key={list.id} accessibilityRole="button" accessibilityState={{ selected: list.id === active?.id }} onPress={() => { setSelectedId(list.id); setRename(null); setAssigning(null); setExistingRecipeOpen(false); setError(null); }} style={[styles.chip, list.id === active?.id && styles.chipSelected]}><Text style={[styles.chipText, list.id === active?.id && styles.chipSelectedText]}>{list.name}</Text></Pressable>)}</View>}
      </View>
      {creating ? <>
        {createStep === 'store' && <View style={styles.card}><Text style={styles.cardTitle}>1. Choose a store</Text><Button title={draftStore ? 'Choose a different store on map' : 'Choose store on map'} secondary onPress={() => setPicking(true)} />
          <Text style={styles.muted}>Or choose a saved store offline:</Text><View style={styles.chips}>{(storesQuery.data ?? []).map((store) => <Pressable key={store.id} accessibilityRole="radio" accessibilityState={{ checked: store.id === draftStore?.id }} onPress={() => { if (draftStore?.id !== store.id) selectStore(store); }} style={[styles.chip, store.id === draftStore?.id && styles.chipSelected]}><Text style={[styles.chipText, store.id === draftStore?.id && styles.chipSelectedText]}>{store.name}</Text></Pressable>)}</View>
          {draftStore && <Text style={styles.muted}>Selected: {draftStore.name}</Text>}
          <View style={styles.row}><Button title="Cancel" secondary onPress={confirmCancelCreate} /><Button title="Continue" disabled={!draftStore} onPress={() => setCreateStep('details')} /></View>
        </View>}
        {createStep === 'details' && <View style={styles.card}><Text style={styles.cardTitle}>2. Name and starting list</Text><Text style={styles.muted}>Store: {draftStore?.name}</Text><TextInput accessibilityLabel="List name" value={draftName} onChangeText={setDraftName} placeholder="List name" placeholderTextColor="#697d72" style={styles.input} /><Text style={styles.label}>Start with</Text><View style={styles.chips}>{(['blank', 'paste', 'recipe', 'christmas'] as const).map((source) => <Pressable key={source} accessibilityRole="radio" accessibilityState={{ checked: draftSource === source }} onPress={() => setDraftSource(source)} style={[styles.chip, draftSource === source && styles.chipSelected]}><Text style={[styles.chipText, draftSource === source && styles.chipSelectedText]}>{source === 'blank' ? 'Blank' : source === 'paste' ? 'Paste text' : source === 'recipe' ? 'Recipe' : 'Christmas template'}</Text></Pressable>)}</View>
          <View style={styles.row}><Button title="Back" secondary onPress={() => setCreateStep('store')} /><Button title="Review items" disabled={!draftName.trim() || aislesQuery.isLoading || aislesQuery.isError} onPress={reviewDraft} /></View>
        </View>}
        {createStep === 'review' && draftStore && <>
        {draftSource === 'paste' && !aislesQuery.isLoading && !productsQuery.isLoading && !aislesQuery.isError && !productsQuery.isError && <View style={styles.card}>{textImportOpen ? <TextImportEditor key={`text-${draftStore.id}`} storeName={draftStore.name} products={productsQuery.data ?? []} aisles={aisles} targetItems={draftItems} onApply={(imported) => {
          if (imported.some((item) => item.productId != null && typeof item.productId !== 'number')) {
            setError('An imported product has an invalid store identifier.');
            return;
          }
          const next = imported.map((item, key): DraftItem => ({
            key, name: item.name, quantity: item.quantity, unit: item.unit,
            canonicalName: item.canonicalName ?? undefined, note: item.note,
            aisleId: item.aisleId, productId: typeof item.productId === 'number' ? item.productId : null,
          }));
          setDraftItems(next); setNextKey(next.length); setTextImported(true); setTextImportOpen(false); setError(null);
        }} /> : <Button title="Paste more items" secondary onPress={() => setTextImportOpen(true)} />}{textImportOpen && textImported && <Button title="Cancel import" secondary onPress={() => setTextImportOpen(false)} />}</View>}
        {draftSource === 'recipe' && !aislesQuery.isLoading && !productsQuery.isLoading && !aislesQuery.isError && !productsQuery.isError && <View style={styles.card}>{recipeOpen ? <RecipeSearchEditor targetListId={`draft-${draftStore.id}`} targetStoreId={draftStore.id} storeName={draftStore.name} products={productsQuery.data ?? []} aisles={aisles} targetItems={draftItems} onApply={(listId, selectedStoreId, additions) => {
          if (listId !== `draft-${draftStore.id}` || selectedStoreId !== draftStore.id || additions.some((item) => item.productId != null && typeof item.productId !== 'number')) {
            throw new Error('The recipe target or product identifier is invalid.');
          }
          setDraftItems((old) => [...old, ...additions.map((item, index): DraftItem => ({
            ...item, productId: typeof item.productId === 'number' ? item.productId : null, key: nextKey + index,
          }))]);
          setNextKey((key) => key + additions.length); setRecipeImported(true); setRecipeOpen(false);
        }} /> : <Button title="Add another recipe" secondary onPress={() => setRecipeOpen(true)} />}{recipeOpen && recipeImported && <Button title="Cancel recipe" secondary onPress={() => setRecipeOpen(false)} />}</View>}
        <View style={styles.card}><Text style={styles.cardTitle}>3. Review {draftName}</Text><Text style={styles.muted}>Store: {draftStore.name} · {draftSource === 'blank' ? 'Blank list' : draftSource === 'paste' ? 'Paste text' : draftSource === 'recipe' ? 'Recipe' : 'Christmas template'}</Text>{!draftItems.length && <Text style={styles.muted}>No items added yet.</Text>}
          {groupItems(draftItems, aisles).map((section) => <View key={section.key}><Text style={styles.label}>{section.label}</Text>{section.items.map((item) => <View key={item.key}><View style={styles.itemRow}><View style={styles.flex}><Text style={styles.itemName}>{item.name}</Text>{item.note ? <Text style={styles.muted}>{item.note}</Text> : null}</View><Button title="−" label={`Decrease ${item.name} quantity`} secondary disabled={item.quantity <= 1} onPress={() => updateDraftQuantity(item.key, -1)} /><Text style={styles.quantity}>{item.quantity}</Text><Button title="+" label={`Increase ${item.name} quantity`} secondary onPress={() => updateDraftQuantity(item.key, 1)} /><Button title="×" label={`Remove ${item.name}`} secondary danger onPress={() => setDraftItems((old) => old.filter((i) => i.key !== item.key))} /></View><Button title={draftAssigning === item.key ? 'Cancel aisle change' : 'Change aisle'} secondary onPress={() => setDraftAssigning(draftAssigning === item.key ? null : item.key)} />{draftAssigning === item.key && <AisleChoices aisles={aisles} value={item.aisleId ?? null} onChange={(id) => { setDraftItems((old) => old.map((i) => i.key === item.key ? { ...i, aisleId: id } : i)); setDraftAssigning(null); }} />}</View>)}</View>)}
        </View>
        {aislesQuery.isLoading || productsQuery.isLoading ? <View style={styles.card}><Text style={styles.muted}>Loading store items…</Text></View> : !aislesQuery.isError && !productsQuery.isError && <AddItems key={`draft-${draftStore.id}`} aisles={aisles} products={productsQuery.data ?? []} busy={mutation.isPending} onAdd={async (item) => { setDraftItems((old) => [...old, { ...item, key: nextKey }]); setNextKey(nextKey + 1); return true; }} />}
        <View style={styles.row}><Button title="Back" secondary onPress={() => setCreateStep('details')} /><Button title="Cancel" secondary onPress={confirmCancelCreate} /><Button title="Save list" disabled={!draftName.trim() || mutation.isPending || (draftSource === 'paste' && (!textImported || textImportOpen)) || (draftSource === 'recipe' && (!recipeImported || recipeOpen))} onPress={() => { run(() => { const list = listRepository.createList({ name: draftName.trim(), storeId: draftStore.id }, draftItems.map(({ key, ...item }) => item)); setSelectedId(list.id); cancelCreate(); }); }} /></View></>}
      </> : active ? <>
        <View style={styles.card}><Text style={styles.eyebrowDark}>PLAN</Text>{rename !== null ? <View style={styles.row}><TextInput accessibilityLabel="Rename list" value={rename} onChangeText={setRename} style={[styles.input, styles.flex]} /><Button title="Save" disabled={!rename.trim() || mutation.isPending} onPress={() => run(() => { requireResult(listRepository.updateList(active.id, { name: rename.trim() })); setRename(null); })} /><Button title="Cancel" secondary onPress={() => setRename(null)} /></View> : <View style={styles.rowBetween}><Text style={styles.cardTitle}>{active.name}</Text><Button title="Rename" secondary onPress={() => setRename(active.name)} /></View>}
          <Text style={styles.muted}>{currentStore ? `Store: ${currentStore.name}` : 'Choose a store to plan this list.'}</Text>
          {active.storeId != null && <><Button title="Change store on map" secondary disabled={mutation.isPending} onPress={() => setPicking(true)} /><Text style={styles.muted}>Or choose a saved store:</Text><View style={styles.chips}>{(storesQuery.data ?? []).filter((store) => store.id !== active.storeId).map((store) => <Pressable key={store.id} accessibilityRole="button" onPress={() => selectStore(store)} style={styles.chip}><Text style={styles.chipText}>{store.name}</Text></Pressable>)}</View></>}
          {active.storeId == null && <><Button title="Choose store on map" secondary onPress={() => setPicking(true)} /><Text style={styles.muted}>Or choose a saved store offline:</Text><View style={styles.chips}>{(storesQuery.data ?? []).map((store) => <Pressable key={store.id} accessibilityRole="button" onPress={() => selectStore(store)} style={styles.chip}><Text style={styles.chipText}>{store.name}</Text></Pressable>)}</View><Text style={styles.muted}>Existing items will be kept. Assign each item to an aisle after choosing a store.</Text></>}
          <View style={styles.row}><Button title="Start shopping" disabled={!active.storeId || !items.length || itemsQuery.isLoading || aliasesQuery.isLoading || aislesQuery.isLoading || itemsQuery.isError || aliasesQuery.isError || aislesQuery.isError || mutation.isPending} onPress={() => setMode('shop')} />{active.storeId != null && <Button title={existingRecipeOpen ? 'Close recipe search' : 'Add recipe'} secondary disabled={mutation.isPending || productsQuery.isLoading || productsQuery.isError || aislesQuery.isLoading || aislesQuery.isError} onPress={() => setExistingRecipeOpen(!existingRecipeOpen)} />}<Button title="Delete list" secondary danger onPress={() => Alert.alert('Delete this list?', `“${active.name}” and its items will be permanently deleted.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => { requireResult(listRepository.deleteList(active.id)); setSelectedId(null); }) }])} /></View>
        </View>
        {remapReport?.list.id === active.id && <View style={styles.card}>
          <Text style={styles.cardTitle}>Review store changes</Text>
          {remapReport.items.map((entry) => {
            const candidate = (productsQuery.data ?? []).find((product) => product.id === entry.tentativeProductId);
            return <View key={entry.itemId} style={styles.itemRow}><View style={styles.flex}>
              <Text style={styles.itemName}>{items.find((item) => item.id === entry.itemId)?.name ?? 'Item'}</Text>
              <Text style={styles.muted}>{entry.aisle.aisleId == null ? 'Aisle unassigned' : `Aisle: ${aisles.find((aisle) => aisle.id === entry.aisle.aisleId)?.label ?? 'Loading'}${entry.aisle.source === 'category' ? ' (estimated)' : ''}`} · Stock: {entry.stock}</Text>
              {entry.tentativeProductId != null && <><Text style={styles.muted}>Possible name match: {candidate?.name ?? 'Loading product'}; not assigned.</Text>
                <Button title="Confirm product" secondary disabled={!candidate || mutation.isPending} onPress={() => Alert.alert('Confirm product?', `Use ${candidate?.name} for this item? Availability is not verified.`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Confirm', onPress: () => run(() => {
                    requireResult(listRepository.updateItem(active.id, entry.itemId, { productId: entry.tentativeProductId, aisleId: entry.tentativeAisle?.aisleId ?? null }));
                    setRemapReport((report) => report?.list.id === active.id ? { ...report, items: report.items.filter((item) => item.itemId !== entry.itemId) } : report);
                  }) },
                ])} /></>}
              {entry.substitutes && entry.substitutes.length > 0 && <Text style={styles.muted}>Suggested substitutes: {entry.substitutes.map((product) => product.name).join(', ')}</Text>}
            </View></View>;
          })}
          <Button title="Dismiss review" secondary onPress={() => setRemapReport(null)} />
        </View>}
        {existingRecipeOpen && active.storeId != null && !productsQuery.isLoading && !productsQuery.isError && !aislesQuery.isLoading && !aislesQuery.isError && <View style={styles.card}>
          <RecipeSearchEditor key={`saved-${active.id}-${active.storeId}`} targetListId={active.id} targetStoreId={active.storeId} storeName={currentStore?.name ?? 'selected store'} products={productsQuery.data ?? []} aisles={aisles} targetItems={items}
            onApply={async (targetListId, targetStoreId, additions) => {
              if (targetListId !== active.id || targetStoreId !== active.storeId) throw new Error('The recipe target changed. Review it again before saving.');
              const inputs: ItemInput[] = additions.map((item) => {
                if (typeof item.productId === 'string') throw new Error('The recipe product identifier is invalid.');
                return { name: item.name, quantity: item.quantity, unit: item.unit, productId: item.productId, aisleId: item.aisleId, source: item.source, recipeId: item.recipeId };
              });
              await mutation.mutateAsync(() => { requireResult(listRepository.addItems(targetListId, inputs)); });
            }} />
        </View>}
        <View style={styles.card}><Text style={styles.cardTitle}>List items</Text>        {itemsQuery.isLoading ? <Text style={styles.muted}>Loading items…</Text> : !items.length ? <Text style={styles.muted}>No items yet.</Text> : groupItems(items, aisles).map((section) => <View key={section.key}><Text style={styles.label}>{section.label}</Text>{section.items.map((item) => <View key={item.id}><View style={styles.itemRow}><View style={styles.flex}><Text style={styles.itemName}>{item.name}</Text>{item.note ? <Text style={styles.muted}>{item.note}</Text> : null}</View><Button title="−" label={`Decrease ${item.name} quantity`} secondary disabled={item.quantity <= 1 || mutation.isPending} onPress={() => updateQuantity(item, -1)} /><Text style={styles.quantity}>{item.quantity}</Text><Button title="+" label={`Increase ${item.name} quantity`} secondary disabled={mutation.isPending} onPress={() => updateQuantity(item, 1)} /><Button title="×" label={`Remove ${item.name}`} secondary danger disabled={mutation.isPending} onPress={() => run(() => { requireResult(listRepository.deleteItem(active.id, item.id)); })} /></View><AliasEditor key={`${active.id}-${item.id}`} item={item} aliases={(aliasesQuery.data ?? []).filter((alias) => alias.itemId === item.id && alias.listId === active.id)} busy={mutation.isPending || aliasesQuery.isLoading || aliasesQuery.isError} onAdd={async (value) => { try { await mutation.mutateAsync(() => { requireResult(listRepository.createItemAlias(active.id, item.id, value)); }); return true; } catch { return false; } }} onDelete={(id) => run(() => { requireResult(listRepository.deleteItemAlias(active.id, item.id, id)); })} />{active.storeId != null && <><Button title={assigning === item.id ? 'Cancel aisle change' : 'Change aisle'} secondary disabled={mutation.isPending} onPress={() => setAssigning(assigning === item.id ? null : item.id)} />{assigning === item.id && <AisleChoices aisles={aisles} value={item.aisleId} onChange={(id) => run(() => { requireResult(listRepository.updateItem(active.id, item.id, { aisleId: id })); setAssigning(null); })} />}{item.productId != null && <><Button title={correcting === item.id ? 'Cancel store correction' : 'Correct store aisle'} secondary disabled={mutation.isPending} onPress={() => setCorrecting(correcting === item.id ? null : item.id)} />{correcting === item.id && <><Text style={styles.muted}>This corrects the product’s aisle for {currentStore?.name ?? 'this store'} on this device.</Text><AisleChoices aisles={aisles} value={item.aisleId} onChange={(id) => run(() => { requireResult(listRepository.correctItemAisle(active.id, item.id, id, 'local-device')); setCorrecting(null); })} /></>}</>}</>}</View>)}</View>)}</View>
        {active.storeId != null && (aislesQuery.isLoading || productsQuery.isLoading ? <View style={styles.card}><Text style={styles.muted}>Loading store items…</Text></View> : !aislesQuery.isError && !productsQuery.isError && <AddItems key={`${active.id}-${active.storeId}`} aisles={aisles} products={productsQuery.data ?? []} busy={mutation.isPending} onAdd={async (item) => { try { await mutation.mutateAsync(() => { requireResult(listRepository.addItem(active.id, item)); }); return true; } catch { return false; } }} />)}
      </> : !listsQuery.isLoading && <View style={styles.card}><Text style={styles.muted}>Create a list to get started.</Text><Button title="New list" onPress={openCreate} /></View>}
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
