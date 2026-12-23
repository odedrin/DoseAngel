/**
 * Substances tab: look up any substance before taking it. A searchable list,
 * favorites first, then by family. Tapping one opens its page
 * (app/substance/[id].tsx), which is also where it is edited or hidden.
 */

import React, { useState } from 'react';
import { SectionList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { SimpleModeBanner } from '@/components/SimpleMode';
import { TypeEditorModal } from '@/components/TypeEditorModal';
import { SUBSTANCE_FACTS, SUBSTANCE_FAMILIES } from '@/constants/substanceFacts';
import { formatDuration, totalDuration } from '@/engine/curveEngine';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useStopwatch } from '@/store/StopwatchContext';
import { useTourTarget } from '@/store/tourTargets';
import type { StopwatchType } from '@/types/models';

function matches(type: StopwatchType, query: string): boolean {
  const names = [type.name, ...(SUBSTANCE_FACTS[type.id]?.aliases ?? [])];
  return names.some(n => n.toLowerCase().includes(query));
}

export default function SubstancesScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { state, addType, toggleFavorite } = useStopwatch();
  const searchTourRef = useTourTarget('substances.search');

  const [search, setSearch] = useState('');
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [editorVisible, setEditorVisible] = useState(false);

  const bgColor   = isDark ? '#000' : '#F2F2F7';
  const cardBg    = isDark ? '#1E2022' : '#fff';
  const textColor = isDark ? '#ECEDEE' : '#11181C';
  const subColor  = isDark ? '#9BA1A6' : '#687076';
  const border    = isDark ? '#2A2D2F' : '#E5E5EA';
  const accent    = isDark ? '#4ECDC4' : '#0a7ea4';

  const favIds = state.favoriteTypeIds ?? [];
  const query = search.trim().toLowerCase();
  const visible = state.types.filter(t => !t.hidden);
  const hidden = state.types.filter(t => t.hidden);
  const rest = visible.filter(t => !favIds.includes(t.id));

  // Searching drops the grouping and includes hidden substances, so nothing
  // the user looks for by name seems to be missing.
  const sections = (query
    ? [{ title: '', data: state.types.filter(t => matches(t, query)) }]
    : [
        { title: 'Favorites', data: visible.filter(t => favIds.includes(t.id)) },
        ...SUBSTANCE_FAMILIES.map(family => ({
          title: family as string,
          data: rest.filter(t => SUBSTANCE_FACTS[t.id]?.family === family),
        })),
        { title: 'Added by you', data: rest.filter(t => !SUBSTANCE_FACTS[t.id]) },
      ]
  ).filter(s => s.data.length > 0);

  function renderRow(item: StopwatchType) {
    const isFavorite = favIds.includes(item.id);
    return (
      <TouchableOpacity
        key={item.id}
        style={[styles.row, { backgroundColor: cardBg, borderColor: border }]}
        onPress={() => router.push({ pathname: '/substance/[id]', params: { id: item.id } })}
        activeOpacity={0.6}
      >
        <View style={[styles.dot, { backgroundColor: item.color }]} />
        <View style={styles.rowInfo}>
          <Text style={[styles.rowName, { color: textColor }]}>{item.name}</Text>
          <Text style={[styles.rowMeta, { color: subColor }]}>
            {`Lasts about ${formatDuration(totalDuration(item))}${item.hidden ? '  ·  Hidden' : ''}`}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => toggleFavorite(item.id)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
        >
          <Text style={[styles.star, { color: isFavorite ? '#FFD700' : subColor }]}>{isFavorite ? '★' : '☆'}</Text>
        </TouchableOpacity>
        <IconSymbol name="chevron.right" size={18} color={subColor} />
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.root, { backgroundColor: bgColor }]}>
      <SimpleModeBanner />
      <View style={styles.headline}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: textColor }]}>Substances</Text>
          <TouchableOpacity
            onPress={() => setEditorVisible(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
          >
            <Text style={[styles.addText, { color: accent }]}>+ Add your own</Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.subtitle, { color: subColor }]}>
          Look it up before you take it
        </Text>
        <View ref={searchTourRef} collapsable={false} style={[styles.search, { backgroundColor: cardBg, borderColor: border }]}>
          <IconSymbol name="magnifyingglass" size={18} color={subColor} />
          <TextInput
            style={[styles.searchInput, { color: textColor }]}
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name or nickname"
            placeholderTextColor={subColor}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
            returnKeyType="search"
          />
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={item => item.id}
        renderItem={({ item }) => renderRow(item)}
        renderSectionHeader={({ section }) =>
          section.title ? <Text style={[styles.sectionLabel, { color: subColor }]}>{section.title}</Text> : null
        }
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          query ? (
            <Text style={[styles.empty, { color: subColor }]}>
              {`Nothing called "${search.trim()}" here. You can add it yourself, but DoseAngel will have no interaction data for it.`}
            </Text>
          ) : undefined
        }
        ListFooterComponent={
          !query && hidden.length > 0 ? (
            <View>
              <TouchableOpacity
                onPress={() => setHiddenOpen(o => !o)}
                style={styles.hiddenHeader}
                accessibilityRole="button"
                accessibilityState={{ expanded: hiddenOpen }}
              >
                <Text style={[styles.hiddenText, { color: subColor }]}>
                  {`Hidden (${hidden.length})  ${hiddenOpen ? '▴' : '▾'}`}
                </Text>
              </TouchableOpacity>
              {hiddenOpen && hidden.map(renderRow)}
            </View>
          ) : undefined
        }
      />

      <TypeEditorModal
        visible={editorVisible}
        initial={null}
        creatingSubstance
        onSave={type => addType({ ...type, isSubstance: true })}
        onClose={() => setEditorVisible(false)}
        isDark={isDark}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headline: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  addText: { fontSize: 15, fontWeight: '700' },
  subtitle: { fontSize: 13, fontWeight: '500' },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, marginTop: 10,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 11 },
  list: { paddingHorizontal: 16, paddingBottom: 32 },
  sectionLabel: {
    fontSize: 11, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase',
    marginTop: 14, marginBottom: 6, paddingHorizontal: 2,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14, paddingVertical: 12, marginBottom: 8,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  rowInfo: { flex: 1 },
  rowName: { fontSize: 16, fontWeight: '600' },
  rowMeta: { fontSize: 13, marginTop: 1 },
  star: { fontSize: 20 },
  empty: { fontSize: 15, lineHeight: 21, textAlign: 'center', padding: 24 },
  hiddenHeader: { paddingVertical: 14, paddingHorizontal: 2 },
  hiddenText: { fontSize: 14, fontWeight: '600' },
});
