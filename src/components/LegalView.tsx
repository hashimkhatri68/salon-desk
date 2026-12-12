import React from 'react';
import { Text as RNText, View } from 'react-native';
import { LegalDoc } from '@/legal/content';
import { colors, space } from '@/theme';

/** Renders a Terms or Privacy document; Arabic reads right to left. */
export function LegalView({ doc, rtl }: { doc: LegalDoc; rtl: boolean }) {
  const dir = { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' } as const;
  return (
    <View>
      <RNText style={[{ fontSize: 22, fontWeight: '800', color: colors.primary }, dir]}>{doc.title}</RNText>
      <RNText style={[{ fontSize: 13, color: colors.inkSoft, marginTop: 4 }, dir]}>{doc.updated}</RNText>
      {doc.sections.map((s) => (
        <View key={s.h} style={{ marginTop: space(4) }}>
          <RNText style={[{ fontSize: 16, fontWeight: '800', color: colors.ink }, dir]}>{s.h}</RNText>
          {s.p.map((p, i) => (
            <RNText key={i} style={[{ fontSize: 14, lineHeight: 21, color: colors.ink, marginTop: 6 }, dir]}>{p}</RNText>
          ))}
        </View>
      ))}
    </View>
  );
}
