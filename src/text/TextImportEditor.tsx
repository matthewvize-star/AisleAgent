import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  buildTextImportDraft,
  createTextImportPreview,
  editTextImportRow,
  type TargetListDraftItem,
  type TextAisle,
  type TextImportPreview,
  type TextImportRow,
  type TextImportRowEdits,
  type TextProduct,
} from './preview';

export interface TextImportEditorProps {
  storeName: string;
  products: readonly TextProduct[];
  aisles: readonly TextAisle[];
  targetItems: readonly TargetListDraftItem[];
  onApply: (items: TargetListDraftItem[]) => void;
}

interface RowEditorProps {
  row: TextImportRow;
  storeName: string;
  aisles: readonly TextAisle[];
  onEdit: (edits: TextImportRowEdits) => void;
  onRemove: () => void;
}

function RowEditor({ row, storeName, aisles, onEdit, onRemove }: RowEditorProps) {
  const [quantity, setQuantity] = useState(String(row.quantity));
  const nameInput = useRef<React.ElementRef<typeof TextInput>>(null);

  return (
    <View style={styles.row}>
      <Text style={styles.source}>Line {row.lineNumber}: {row.rawText}</Text>
      {row.aisleHint && <Text style={styles.source}>Aisle hint: {row.aisleHint}</Text>}
      {row.status === 'unmatched' && (
        <>
          <Pressable accessibilityRole="button" onPress={() => nameInput.current?.focus()}>
            <Text style={styles.error}>Not found in {storeName}: tap to fix</Text>
          </Pressable>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: row.manualConfirmed }}
            onPress={() => onEdit({ manualConfirmed: !row.manualConfirmed })} style={styles.secondaryButton}>
            <Text style={styles.buttonText}>{row.manualConfirmed ? '✓ Keeping as manual item' : 'Keep as manual item'}</Text>
          </Pressable>
        </>
      )}
      {row.match && <Text style={styles.source}>Suggested: {row.match.product.name}</Text>}
      {row.duplicateOfExisting && <Text style={styles.source}>Already in this list; compatible quantities will be combined.</Text>}
      <Text style={styles.label}>Item name</Text>
      <TextInput
        ref={nameInput}
        accessibilityLabel={`Item name, line ${row.lineNumber}`}
        style={styles.input}
        value={row.name}
        onChangeText={(name) => onEdit({ name })}
      />
      <View style={styles.columns}>
        <View style={styles.field}>
          <Text style={styles.label}>Quantity</Text>
          <TextInput
            accessibilityLabel={`Quantity, line ${row.lineNumber}`}
            keyboardType="decimal-pad"
            style={styles.input}
            value={quantity}
            onChangeText={(value) => {
              setQuantity(value);
              onEdit({ quantity: value.trim() ? Number(value) : Number.NaN });
            }}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Unit</Text>
          <TextInput
            accessibilityLabel={`Unit, line ${row.lineNumber}`}
            autoCapitalize="none"
            style={styles.input}
            value={row.unit}
            onChangeText={(unit) => onEdit({ unit })}
          />
        </View>
      </View>
      {row.validationError && <Text style={styles.error}>{row.validationError}</Text>}
      <Text style={styles.label}>Aisle</Text>
      <View style={styles.aisleChoices}>
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: row.selectedAisleId === undefined }}
          onPress={() => onEdit({ useSuggestedAisle: true })} style={styles.secondaryButton}>
          <Text style={styles.buttonText}>
            {row.selectedAisleId === undefined ? '✓ ' : ''}Suggested: {aisles.find((aisle) => aisle.id === row.suggestedAisleId)?.label ?? 'Unassigned'}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: row.selectedAisleId === null }}
          onPress={() => onEdit({ selectedAisleId: null })} style={styles.secondaryButton}>
          <Text style={styles.buttonText}>{row.selectedAisleId === null ? '✓ ' : ''}Unassigned</Text>
        </Pressable>
        {aisles.map((aisle) => (
          <Pressable key={aisle.id} accessibilityRole="radio"
            accessibilityState={{ checked: row.selectedAisleId === aisle.id }}
            onPress={() => onEdit({ selectedAisleId: aisle.id })} style={styles.secondaryButton}>
            <Text style={styles.buttonText}>{row.selectedAisleId === aisle.id ? '✓ ' : ''}{aisle.label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={onRemove} style={styles.secondaryButton}>
        <Text style={styles.buttonText}>Remove item</Text>
      </Pressable>
    </View>
  );
}

/**
 * Mount with a new key when switching target lists. onApply receives a complete
 * target-list draft snapshot, not mutations; the caller persists it atomically.
 */
export function TextImportEditor({ storeName, products, aisles, targetItems, onApply }: TextImportEditorProps) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<TextImportPreview | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    setPreview(null);
    setErrors([]);
  }, [storeName]);

  function apply() {
    if (!preview) return;
    const refreshed = {
      ...preview,
      rows: preview.rows.map((row) =>
        editTextImportRow({ rows: [row], issues: [] }, row.id, {}, products, targetItems, aisles).rows[0]),
    };
    const result = buildTextImportDraft(refreshed, targetItems);
    setPreview(refreshed);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    onApply(result.items);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Paste your shopping list</Text>
      <TextInput
        accessibilityLabel="Shopping list text"
        multiline
        style={[styles.input, styles.pasteInput]}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setPreview(null);
          setErrors([]);
        }}
        placeholder="Milk, eggs, bread"
      />
      <Pressable accessibilityRole="button" onPress={() => {
        setPreview(createTextImportPreview(text, products, targetItems, aisles));
        setErrors([]);
      }} style={styles.button}>
        <Text style={styles.primaryText}>Preview items</Text>
      </Pressable>
      {preview && (
        <>
          {preview.issues.map((issue, index) => (
            <View style={styles.row} key={`${issue.lineNumber}-${index}`}>
              <Text style={styles.error}>Line {issue.lineNumber}: {issue.message}</Text>
              <Text style={styles.source}>{issue.rawText}</Text>
              <Text style={styles.source}>Edit the pasted text and preview again, or remove this issue.</Text>
              <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => {
                setPreview({ ...preview, issues: preview.issues.filter((_, i) => i !== index) });
                setErrors([]);
              }}>
                <Text style={styles.buttonText}>Remove issue</Text>
              </Pressable>
            </View>
          ))}
          {preview.rows.map((row) => (
            <RowEditor key={row.id} row={row} storeName={storeName} aisles={aisles}
              onEdit={(edits) => {
                setPreview(editTextImportRow(preview, row.id, edits, products, targetItems, aisles));
                setErrors([]);
              }}
              onRemove={() => {
                setPreview({ ...preview, rows: preview.rows.filter((item) => item.id !== row.id) });
                setErrors([]);
              }}
            />
          ))}
          {errors.map((error) => <Text style={styles.error} key={error}>{error}</Text>)}
          <Pressable accessibilityRole="button" style={styles.button} onPress={apply}>
            <Text style={styles.primaryText}>Use reviewed items</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  row: { gap: 8, padding: 12, borderWidth: 1, borderColor: '#aabbb0', borderRadius: 8 },
  columns: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, gap: 4 },
  aisleChoices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  label: { color: '#183a28', fontWeight: '600' },
  source: { color: '#405b4a' },
  input: { borderWidth: 1, borderColor: '#82988a', borderRadius: 6, color: '#172c20', padding: 10 },
  pasteInput: { minHeight: 100, textAlignVertical: 'top' },
  error: { color: '#a02020' },
  button: { backgroundColor: '#245b39', borderRadius: 6, padding: 12, alignItems: 'center' },
  secondaryButton: { paddingVertical: 8, alignSelf: 'flex-start' },
  buttonText: { color: '#245b39', fontWeight: '600' },
  primaryText: { color: '#fff', fontWeight: '600' },
});
