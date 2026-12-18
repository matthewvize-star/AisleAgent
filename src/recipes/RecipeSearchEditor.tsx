import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ExistingListItem, TextAisle, TextImportRowEdits, TextProduct } from '../text';
import { confirmRecipeProduct, createRecipeImportPreview, editRecipeImportRow, isAcceptedRecipeProduct, isExactRecipeProduct, prepareReviewedRecipe,
  type RecipeDraftItem, type RecipeImportPreview, type RecipePreviewRow } from './import';
import { createSpoonacularProvider, createTheMealDBProvider,
  type Recipe, type RecipeProviderKey, type RecipeSummary } from './providers';

export interface RecipeSearchEditorProps {
  targetListId: string;
  targetStoreId: number | string | null;
  storeName: string;
  products: readonly TextProduct[];
  aisles: readonly TextAisle[];
  targetItems: readonly ExistingListItem[];
  /** Public URL of a deployed Spoonacular proxy, never an API key. */
  spoonacularProxyUrl?: string;
  onApply: (targetListId: string, targetStoreId: number | string | null, additions: RecipeDraftItem[]) => void | Promise<void>;
}

interface IngredientEditorProps {
  entry: RecipePreviewRow;
  aisles: readonly TextAisle[];
  storeName: string;
  onEdit: (edits: TextImportRowEdits, confirmMeasurement?: boolean) => void;
  onConfirmProduct: (confirmed: boolean) => void;
  onRemove: () => void;
}

function IngredientEditor({ entry, aisles, storeName, onEdit, onConfirmProduct, onRemove }: IngredientEditorProps) {
  const { row } = entry;
  const acceptedProduct = isAcceptedRecipeProduct(entry);
  const [quantity, setQuantity] = useState(String(row.quantity));
  return <View style={styles.card}>
    <Text style={styles.detail}>Recipe: {entry.ingredient.measure || '(amount not specified)'} {entry.ingredient.name}</Text>
    {entry.measurementReview && <Text style={styles.error}>{entry.measurementReview}</Text>}
    {row.duplicateOfExisting && <Text style={styles.detail}>Already in this list; this ingredient will be skipped.</Text>}
    <Text style={styles.label}>Ingredient name</Text>
    <TextInput accessibilityLabel={`Ingredient name ${entry.ingredient.name}`} style={styles.input} value={row.name}
      onChangeText={(name) => onEdit({ name })} />
    {row.match ? <Text style={styles.detail}>Product suggestion: {row.match.product.name} (not a stock check)</Text> :
      <Text style={styles.error}>No product match in {storeName}. Correct the name or keep it as a manual item.</Text>}
    {row.match && !isExactRecipeProduct(entry) && <>
      <Text style={styles.detail}>This is an approximate match. It will be saved as a manual item unless confirmed.</Text>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: acceptedProduct }}
        onPress={() => onConfirmProduct(!acceptedProduct)} style={styles.secondary}>
        <Text style={styles.secondaryText}>{acceptedProduct ? '✓ ' : ''}Use suggested product</Text>
      </Pressable>
    </>}
    {row.status === 'unmatched' && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: row.manualConfirmed }}
      onPress={() => onEdit({ manualConfirmed: !row.manualConfirmed })} style={styles.secondary}>
      <Text style={styles.secondaryText}>{row.manualConfirmed ? '✓ ' : ''}Keep as manual item</Text>
    </Pressable>}
    <View style={styles.columns}>
      <View style={styles.field}><Text style={styles.label}>Quantity</Text>
        <TextInput accessibilityLabel={`Quantity ${entry.ingredient.name}`} style={styles.input} keyboardType="decimal-pad" value={quantity}
          onChangeText={(value) => { setQuantity(value); onEdit({ quantity: value.trim() ? Number(value) : NaN }); }} />
      </View>
      <View style={styles.field}><Text style={styles.label}>Unit</Text>
        <TextInput accessibilityLabel={`Unit ${entry.ingredient.name}`} style={styles.input} autoCapitalize="none" value={row.unit}
          onChangeText={(unit) => onEdit({ unit })} />
      </View>
    </View>
    {row.validationError && <Text style={styles.error}>{row.validationError}</Text>}
    {entry.measurementReview && <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => onEdit({}, true)}>
      <Text style={styles.secondaryText}>Confirm this quantity and unit</Text>
    </Pressable>}
    <Text style={styles.label}>Aisle</Text>
    <View style={styles.choices}>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: row.selectedAisleId === undefined }} style={styles.secondary}
        onPress={() => onEdit({ useSuggestedAisle: true })}>
        <Text style={styles.secondaryText}>{row.selectedAisleId === undefined ? '✓ ' : ''}Suggested: {acceptedProduct ? aisles.find((aisle) => aisle.id === row.suggestedAisleId)?.label ?? 'Unassigned' : 'Unassigned'}</Text>
      </Pressable>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: row.selectedAisleId === null }} style={styles.secondary}
        onPress={() => onEdit({ selectedAisleId: null })}>
        <Text style={styles.secondaryText}>{row.selectedAisleId === null ? '✓ ' : ''}Unassigned</Text>
      </Pressable>
      {aisles.map((aisle) => <Pressable key={aisle.id} accessibilityRole="radio"
        accessibilityState={{ checked: row.selectedAisleId === aisle.id }} style={styles.secondary}
        onPress={() => onEdit({ selectedAisleId: aisle.id })}>
        <Text style={styles.secondaryText}>{row.selectedAisleId === aisle.id ? '✓ ' : ''}{aisle.label}</Text>
      </Pressable>)}
    </View>
    <Pressable accessibilityRole="button" style={styles.secondary} onPress={onRemove}><Text style={styles.secondaryText}>Remove ingredient</Text></Pressable>
  </View>;
}

/** A new target list or store remounts the editor. */
export function RecipeSearchEditor(props: RecipeSearchEditorProps) {
  return <RecipeSearchEditorSession key={JSON.stringify([props.targetListId, props.targetStoreId])} {...props} />;
}

function RecipeSearchEditorSession({ targetListId, targetStoreId, storeName, products, aisles, targetItems, spoonacularProxyUrl, onApply }: RecipeSearchEditorProps) {
  const providers = useMemo(() => {
    const meal = createTheMealDBProvider();
    if (!spoonacularProxyUrl?.trim()) return { meal, spoon: null, error: null };
    try { return { meal, spoon: createSpoonacularProvider(spoonacularProxyUrl), error: null }; }
    catch { return { meal, spoon: null, error: 'Spoonacular proxy configuration is invalid.' }; }
  }, [spoonacularProxyUrl]);
  const [providerKey, setProviderKey] = useState<RecipeProviderKey>('themealdb');
  const provider = providerKey === 'spoonacular' && providers.spoon ? providers.spoon : providers.meal;
  const request = useRef<AbortController | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RecipeSummary[] | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [baseServings, setBaseServings] = useState('');
  const [servings, setServings] = useState('');
  const [preview, setPreview] = useState<RecipeImportPreview | null>(null);
  const [message, setMessage] = useState('Recipe search needs an internet connection.');
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const applyLock = useRef(false);
  useEffect(() => () => { request.current?.abort(); }, []);
  useEffect(() => {
    request.current?.abort();
    setBusy(false); setResults(null); setRecipe(null); setPreview(null); setProviderKey('themealdb');
  }, [spoonacularProxyUrl]);

  function cancelRequest() { request.current?.abort(); request.current = null; setBusy(false); }
  function clearSelection() { setRecipe(null); setPreview(null); }
  async function search() {
    cancelRequest();
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setResults(null); clearSelection(); setMessage('Searching recipes…');
    try {
      const found = await provider.search(query, controller.signal);
      if (controller.signal.aborted) return;
      setResults(found); setMessage(found.length ? 'Select a recipe.' : 'No recipes found. Try another search.');
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'Recipe search failed. Check your connection.');
    } finally { if (!controller.signal.aborted) { request.current = null; setBusy(false); } }
  }
  async function select(summary: RecipeSummary) {
    cancelRequest();
    const controller = new AbortController(); request.current = controller;
    setBusy(true); clearSelection(); setMessage('Loading recipe…');
    try {
      const selected = await provider.getRecipe(summary.id, controller.signal);
      if (controller.signal.aborted) return;
      setRecipe(selected); setBaseServings(selected.servings === null ? '' : String(selected.servings));
      setServings(selected.servings === null ? '' : String(selected.servings));
      setMessage('Set servings, then review the ingredients.');
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not load recipe. Check your connection.');
    } finally { if (!controller.signal.aborted) { request.current = null; setBusy(false); } }
  }
  function makePreview() {
    if (!recipe) return;
    try {
      const next = createRecipeImportPreview(recipe, servings.trim() ? Number(servings) : NaN, products, targetItems, aisles,
        baseServings.trim() ? Number(baseServings) : null);
      setPreview(next); setMessage('Review every ingredient. Rebuilding this preview discards edits.');
    } catch (error) { setPreview(null); setMessage(error instanceof Error ? error.message : 'Invalid servings.'); }
  }
  async function apply() {
    if (!preview || applyLock.current) return;
    const { preview: refreshed, draft } = prepareReviewedRecipe(preview, products, targetItems, aisles);
    setPreview(refreshed);
    if (!draft.ok) { setMessage(draft.errors.join(' ')); return; }
    if (!draft.items.length) { setMessage('No additions: all remaining ingredients are already in this list.'); return; }
    applyLock.current = true; setApplying(true);
    try {
      await onApply(targetListId, targetStoreId, draft.items);
      setPreview(null);
      setMessage(`Sent ${draft.items.length} reviewed ingredient(s). ${draft.duplicates.length} already in this list were skipped.`);
    } catch {
      setMessage('Could not save reviewed ingredients. Please try again.');
    } finally { applyLock.current = false; setApplying(false); }
  }

  return <ScrollView pointerEvents={applying ? 'none' : 'auto'} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.container}>
    <Text style={styles.heading}>Find a recipe</Text>
    <Text style={styles.detail}>Searching requires internet access. Product suggestions do not establish stock availability.</Text>
    <View style={styles.choices}>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: provider.key === 'themealdb' }} style={styles.secondary}
        onPress={() => { cancelRequest(); setProviderKey('themealdb'); setResults(null); clearSelection(); }}><Text style={styles.secondaryText}>TheMealDB</Text></Pressable>
      {providers.spoon && <Pressable accessibilityRole="radio" accessibilityState={{ checked: provider.key === 'spoonacular' }} style={styles.secondary}
        onPress={() => { cancelRequest(); setProviderKey('spoonacular'); setResults(null); clearSelection(); }}><Text style={styles.secondaryText}>Spoonacular</Text></Pressable>}
    </View>
    {providers.error && <Text style={styles.error}>{providers.error}</Text>}
    <TextInput accessibilityLabel="Recipe search" style={styles.input} value={query} placeholder="Recipe name" placeholderTextColor="#52645a"
      onChangeText={(value) => { cancelRequest(); setQuery(value); setResults(null); clearSelection(); }} />
    <Pressable accessibilityRole="button" disabled={busy || applying} style={styles.button} onPress={search}>
      <Text style={styles.buttonText}>{busy ? 'Loading…' : 'Search recipes'}</Text>
    </Pressable>
    {busy && <ActivityIndicator color="#225a43" />}
    <Text accessibilityLiveRegion="polite" style={styles.status}>{message}</Text>
    {results?.map((result) => <Pressable key={result.id} accessibilityRole="button" disabled={busy || applying} style={styles.card} onPress={() => select(result)}>
      <Text style={styles.label}>{result.title}</Text>
    </Pressable>)}
    {recipe && <View style={styles.card}>
      <Text style={styles.heading}>{recipe.title}</Text>
      <Text style={styles.detail}>Original recipe servings{recipe.servings === null ? ' (required; not provided by recipe)' : ''}</Text>
      <TextInput accessibilityLabel="Original recipe servings" style={styles.input} keyboardType="decimal-pad" value={baseServings}
        onChangeText={(value) => { setBaseServings(value); setPreview(null); }} />
      <Text style={styles.detail}>Desired servings</Text>
      <TextInput accessibilityLabel="Desired servings" style={styles.input} keyboardType="decimal-pad" value={servings}
        onChangeText={(value) => { setServings(value); setPreview(null); }} />
      <Pressable accessibilityRole="button" style={styles.button} disabled={applying} onPress={makePreview}><Text style={styles.buttonText}>Review ingredients</Text></Pressable>
    </View>}
    {preview && <>
      {preview.issues.map((issue, index) => <View style={styles.card} key={`${index}:${issue}`}><Text style={styles.error}>{issue}</Text>
        <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => setPreview({ ...preview, issues: preview.issues.filter((_, i) => i !== index) })}>
          <Text style={styles.secondaryText}>Remove this issue</Text>
        </Pressable></View>)}
      {preview.rows.map((entry) => <IngredientEditor key={entry.row.id} entry={entry} aisles={aisles} storeName={storeName}
        onEdit={(edits, confirm) => setPreview((current) => current && editRecipeImportRow(current, entry.row.id, edits, products, targetItems, aisles, confirm))}
        onConfirmProduct={(confirmed) => setPreview((current) => current && confirmRecipeProduct(current, entry.row.id, confirmed))}
        onRemove={() => setPreview((current) => current && { ...current, rows: current.rows.filter((item) => item.row.id !== entry.row.id) })} />)}
      <Pressable accessibilityRole="button" style={styles.button} disabled={applying} onPress={apply}><Text style={styles.buttonText}>{applying ? 'Saving…' : 'Add reviewed ingredients'}</Text></Pressable>
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 32 },
  heading: { color: '#183126', fontSize: 20, fontWeight: '700' },
  label: { color: '#183126', fontWeight: '600' },
  detail: { color: '#405b4a' },
  error: { color: '#a02020' },
  status: { color: '#183126', backgroundColor: '#e1eee5', borderRadius: 8, padding: 10 },
  card: { gap: 8, padding: 12, borderWidth: 1, borderColor: '#aabbb0', borderRadius: 8 },
  input: { borderWidth: 1, borderColor: '#82988a', borderRadius: 6, color: '#172c20', padding: 10 },
  columns: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, gap: 4 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  button: { backgroundColor: '#245b39', borderRadius: 6, padding: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600' },
  secondary: { paddingVertical: 8, alignSelf: 'flex-start' },
  secondaryText: { color: '#245b39', fontWeight: '600' },
});
