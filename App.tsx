import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { listRepository } from './src/lists/sqliteRepository';
import type { ItemRecord, ListRecord } from './src/lists/types';
import { useSessionStore } from './src/state/sessionStore';
import { ShoppingGuide } from './src/shopping/ShoppingGuide';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1 },
  },
});

function ShoppingApp() {
  const queryCache = useQueryClient();
  const selectedListId = useSessionStore((state) => state.selectedListId);
  const selectList = useSessionStore((state) => state.selectList);
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [renamedList, setRenamedList] = useState('');
  const [newItemName, setNewItemName] = useState('');

  const listsQuery = useQuery({
    queryKey: ['lists'],
    queryFn: () => listRepository.getLists(),
  });
  const lists = listsQuery.data ?? [];
  const activeList = lists.find((list) => list.id === selectedListId) ?? lists[0] ?? null;

  useEffect(() => {
    if (activeList && selectedListId !== activeList.id) selectList(activeList.id);
    if (!activeList && selectedListId !== null) selectList(null);
  }, [activeList, selectedListId, selectList]);

  const itemsQuery = useQuery({
    queryKey: ['items', activeList?.id],
    queryFn: () => (activeList ? listRepository.getItems(activeList.id) : []),
    enabled: activeList !== null,
  });
  const items = itemsQuery.data ?? [];
  const checkedCount = items.filter((item) => item.checked).length;
  const progress = items.length ? Math.round((checkedCount / items.length) * 100) : 0;

  const refreshLists = () => queryCache.invalidateQueries({ queryKey: ['lists'] });
  const refreshItems = () => queryCache.invalidateQueries({ queryKey: ['items', activeList?.id] });
  const createList = useMutation({
    mutationFn: async (name: string) => listRepository.createList({ name }),
    onSuccess: async (list) => {
      selectList(list.id);
      setNewListName('');
      await refreshLists();
    },
  });
  const renameList = useMutation({
    mutationFn: async ({ list, name }: { list: ListRecord; name: string }) => {
      const updated = listRepository.updateList(list.id, { name });
      if (!updated) throw new Error('This list no longer exists.');
      return updated;
    },
    onSuccess: async () => {
      setEditingListId(null);
      setRenamedList('');
      await refreshLists();
    },
  });
  const removeList = useMutation({
    mutationFn: async (list: ListRecord) => {
      if (!listRepository.deleteList(list.id)) throw new Error('This list could not be deleted.');
      return list;
    },
    onSuccess: async (_, list) => {
      if (selectedListId === list.id) selectList(null);
      await refreshLists();
    },
  });
  const addItem = useMutation({
    mutationFn: async ({ listId, name }: { listId: string; name: string }) => {
      const item = listRepository.addItem(listId, { name, quantity: 1, unit: 'each' });
      if (!item) throw new Error('The selected list no longer exists.');
      return item;
    },
    onSuccess: async () => {
      setNewItemName('');
      await refreshItems();
    },
  });
  const setItemChecked = useMutation({
    mutationFn: async ({ listId, item }: { listId: string; item: ItemRecord }) => {
      const changed = listRepository.setItemChecked(listId, item.id, !item.checked);
      if (!changed) throw new Error('This item could not be updated in the selected list.');
    },
    onSuccess: refreshItems,
  });
  const removeItem = useMutation({
    mutationFn: async ({ listId, itemId }: { listId: string; itemId: string }) => {
      const removed = listRepository.deleteItem(listId, itemId);
      if (!removed) throw new Error('This item could not be removed from the selected list.');
    },
    onSuccess: refreshItems,
  });

  const errorMessage = useMemo(() => {
    const error = listsQuery.error ?? itemsQuery.error ?? createList.error ?? renameList.error
      ?? removeList.error ?? addItem.error ?? setItemChecked.error ?? removeItem.error;
    return error instanceof Error ? error.message : null;
  }, [listsQuery.error, itemsQuery.error, createList.error, renameList.error, removeList.error, addItem.error, setItemChecked.error, removeItem.error]);

  const submitList = () => {
    const name = newListName.trim();
    if (name) createList.mutate(name);
  };
  const submitItem = () => {
    const name = newItemName.trim();
    if (activeList && name) addItem.mutate({ listId: activeList.id, name });
  };
  const confirmDeleteList = (list: ListRecord) => Alert.alert(
    'Delete this list?',
    `“${list.name}” and its items will be permanently deleted.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete list', style: 'destructive', onPress: () => removeList.mutate(list) },
    ],
  );
  const renderItem = ({ item }: { item: ItemRecord }) => (
    <View style={styles.itemRow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.checked }}
        onPress={() => activeList && setItemChecked.mutate({ listId: activeList.id, item })}
        style={[styles.checkbox, item.checked && styles.checkboxChecked]}
      >
        {item.checked ? <Text style={styles.checkmark}>✓</Text> : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => activeList && setItemChecked.mutate({ listId: activeList.id, item })}
        style={styles.itemCopy}
      >
        <Text style={[styles.itemName, item.checked && styles.itemDone]}>{item.name}</Text>
        <Text style={styles.itemQuantity}>{item.quantity} {item.unit}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.name}`}
        onPress={() => activeList && removeItem.mutate({ listId: activeList.id, itemId: item.id })}
        style={styles.removeButton}
      >
        <Text style={styles.removeText}>×</Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>SHOP WITH A PLAN</Text>
            <Text style={styles.title}>AisleAgent</Text>
            <Text style={styles.subtitle}>Your lists, saved on this device.</Text>
          </View>

          <View style={styles.panel}>
            <Text style={styles.sectionLabel}>YOUR LISTS</Text>
            {listsQuery.isLoading ? <Text style={styles.muted}>Loading your lists…</Text> : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.listChips}>
              {lists.map((list) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: list.id === activeList?.id }}
                  key={list.id}
                  onPress={() => selectList(list.id)}
                  style={[styles.listChip, list.id === activeList?.id && styles.listChipActive]}
                >
                  <Text style={[styles.listChipText, list.id === activeList?.id && styles.listChipTextActive]}>
                    {list.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.formRow}>
              <TextInput
                accessibilityLabel="New list name"
                onChangeText={setNewListName}
                onSubmitEditing={submitList}
                placeholder="Create a list"
                placeholderTextColor={colors.muted}
                returnKeyType="done"
                style={styles.input}
                value={newListName}
              />
              <Pressable
                accessibilityRole="button"
                disabled={!newListName.trim() || createList.isPending}
                onPress={submitList}
                style={[styles.primaryButton, (!newListName.trim() || createList.isPending) && styles.disabledButton]}
              >
                <Text style={styles.primaryButtonText}>Create</Text>
              </Pressable>
            </View>
          </View>

          {activeList ? (
            <ShoppingGuide key={activeList.id} items={items} onToggle={(item) => setItemChecked.mutate({ listId: activeList.id, item })} />
          ) : null}
          {activeList ? (
            <View style={styles.panel}>
              <View style={styles.listHeading}>
                <View style={styles.listHeadingCopy}>
                  <Text style={styles.sectionLabel}>CURRENT LIST</Text>
                  {editingListId === activeList.id ? (
                    <View style={styles.renameRow}>
                      <TextInput
                        accessibilityLabel="List name"
                        autoFocus
                        onChangeText={setRenamedList}
                        onSubmitEditing={() => {
                          const name = renamedList.trim();
                          if (name) renameList.mutate({ list: activeList, name });
                        }}
                        style={[styles.input, styles.renameInput]}
                        value={renamedList}
                      />
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          const name = renamedList.trim();
                          if (name) renameList.mutate({ list: activeList, name });
                        }}
                        style={styles.smallButton}
                      >
                        <Text style={styles.smallButtonText}>Save</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text numberOfLines={1} style={styles.listTitle}>{activeList.name}</Text>
                  )}
                </View>
                <View style={styles.headingActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (editingListId === activeList.id) {
                        setEditingListId(null);
                        setRenamedList('');
                      } else {
                        setEditingListId(activeList.id);
                        setRenamedList(activeList.name);
                      }
                    }}
                    style={styles.smallButton}
                  >
                    <Text style={styles.smallButtonText}>Rename</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => confirmDeleteList(activeList)}
                    style={styles.smallButtonDanger}
                  >
                    <Text style={styles.smallButtonDangerText}>Delete</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress}%` }]} />
              </View>
              <Text style={styles.progressText}>{checkedCount} of {items.length} items picked up</Text>

              <View style={styles.formRow}>
                <TextInput
                  accessibilityLabel="Item name"
                  onChangeText={setNewItemName}
                  onSubmitEditing={submitItem}
                  placeholder="Add an item"
                  placeholderTextColor={colors.muted}
                  returnKeyType="done"
                  style={styles.input}
                  value={newItemName}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={!newItemName.trim() || addItem.isPending}
                  onPress={submitItem}
                  style={[styles.primaryButton, (!newItemName.trim() || addItem.isPending) && styles.disabledButton]}
                >
                  <Text style={styles.primaryButtonText}>Add</Text>
                </Pressable>
              </View>

              {itemsQuery.isLoading ? <Text style={styles.muted}>Loading items…</Text> : null}
              {items.length ? (
                <View style={styles.itemsList}>
                  {[...items]
                    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.sortKey - b.sortKey)
                    .map((item) => <View key={item.id}>{renderItem({ item })}</View>)}
                </View>
              ) : (
                <Text style={styles.emptyState}>Your list is ready. Add your first item above.</Text>
              )}
            </View>
          ) : (
            <View style={[styles.panel, styles.emptyPanel]}>
              <Text style={styles.emptyTitle}>Start your first list</Text>
              <Text style={styles.emptyState}>Create a list to keep your shopping organised offline.</Text>
            </View>
          )}

          {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ShoppingApp />
    </QueryClientProvider>
  );
}

const colors = {
  background: '#0b1210',
  surface: '#141e1a',
  surfaceRaised: '#1b2923',
  border: '#293b32',
  primary: '#7de0b0',
  primaryInk: '#092218',
  ink: '#f0f7f2',
  muted: '#9ab0a4',
  danger: '#ff938b',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 620, alignSelf: 'center', padding: 20, paddingBottom: 44, gap: 16 },
  heading: { paddingTop: 16, paddingBottom: 8 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  title: { color: colors.ink, fontSize: 36, fontWeight: '800', letterSpacing: -1.1, marginTop: 4 },
  subtitle: { color: colors.muted, fontSize: 15, marginTop: 3 },
  panel: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 22, padding: 18, gap: 14 },
  sectionLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  muted: { color: colors.muted, fontSize: 14 },
  listChips: { gap: 8, paddingRight: 4 },
  listChip: { minHeight: 42, borderRadius: 22, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', paddingHorizontal: 16 },
  listChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  listChipText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  listChipTextActive: { color: colors.primaryInk },
  formRow: { flexDirection: 'row', gap: 9, alignItems: 'center' },
  input: { flex: 1, minWidth: 0, minHeight: 50, color: colors.ink, backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 15, fontSize: 16 },
  primaryButton: { minHeight: 50, paddingHorizontal: 18, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: colors.primaryInk, fontWeight: '800', fontSize: 15 },
  disabledButton: { opacity: 0.45 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  listHeadingCopy: { flex: 1, gap: 5 },
  listTitle: { color: colors.ink, fontSize: 23, fontWeight: '800' },
  headingActions: { flexDirection: 'row', gap: 7 },
  smallButton: { minHeight: 38, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 11, justifyContent: 'center', alignItems: 'center' },
  smallButtonText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  smallButtonDanger: { minHeight: 38, borderRadius: 12, borderWidth: 1, borderColor: '#603a37', paddingHorizontal: 11, justifyContent: 'center', alignItems: 'center' },
  smallButtonDangerText: { color: colors.danger, fontSize: 13, fontWeight: '700' },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  renameInput: { minHeight: 42, fontSize: 15 },
  progressTrack: { height: 7, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 5 },
  progressText: { color: colors.muted, fontSize: 13, marginTop: -7 },
  itemsList: { marginHorizontal: -4 },
  itemRow: { minHeight: 66, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 4 },
  checkbox: { width: 28, height: 28, borderRadius: 9, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { borderColor: colors.primary, backgroundColor: colors.primary },
  checkmark: { color: colors.primaryInk, fontWeight: '900', fontSize: 18, lineHeight: 21 },
  itemCopy: { flex: 1, minHeight: 62, justifyContent: 'center', gap: 3 },
  itemName: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  itemDone: { color: colors.muted, textDecorationLine: 'line-through' },
  itemQuantity: { color: colors.muted, fontSize: 12 },
  removeButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: colors.muted, fontSize: 26, fontWeight: '300' },
  emptyPanel: { paddingVertical: 26 },
  emptyTitle: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  emptyState: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingVertical: 10 },
  error: { borderColor: '#603a37', borderWidth: 1, borderRadius: 14, color: colors.danger, padding: 12, fontSize: 14 },
});
