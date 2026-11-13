import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontFamily, radius, space, type } from '../../design';
import { ui } from '../../theme';

export type Column = { key: string; title: string; flex?: number; align?: 'left' | 'right' };
// 단순 표. 머리글 아래는 진한 선, 줄 사이는 옅은 선입니다. 넓은 표는 세로 목록으로 바꿔 쓰세요.
export function DataTable({
  columns,
  rows,
  caption,
  emptyText = '아직 기록이 없어요.',
}: {
  columns: Column[];
  rows: { key: string; cells: Record<string, ReactNode> }[];
  caption?: string;
  emptyText?: string;
}) {
  return (
    <View role="table" accessibilityLabel={caption} style={{ gap: 0 }}>
      {caption && <Text style={[ui.caption, { marginBottom: space.sm }]}>{caption}</Text>}
      <View role="row" style={[styles.row, styles.head]}>
        {columns.map((c) => (
          <Text
            key={c.key}
            role="columnheader"
            style={[
              styles.cell,
              styles.headCell,
              { flex: c.flex ?? 1, textAlign: c.align ?? 'left' },
            ]}
          >
            {c.title}
          </Text>
        ))}
      </View>
      {rows.length === 0 && (
        <Text style={[ui.body, { paddingVertical: space.md }]}>{emptyText}</Text>
      )}
      {rows.map((r) => (
        <View key={r.key} role="row" style={[styles.row, styles.body]}>
          {columns.map((c) => {
            const v = r.cells[c.key];
            return typeof v === 'string' || typeof v === 'number' ? (
              <Text
                key={c.key}
                role="cell"
                style={[styles.cell, ui.body, { flex: c.flex ?? 1, textAlign: c.align ?? 'left' }]}
              >
                {v}
              </Text>
            ) : (
              <View key={c.key} role="cell" style={[styles.cell, { flex: c.flex ?? 1 }]}>
                {v}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
// 세로 막대. 값이 없는 날은 옅은 선 높이만 둡니다.
export function Bars({
  data,
  max,
  height = 100,
  color = colors.primary,
  unit = 1,
}: {
  data: { label: string; value: number | null; display?: string; accessibilityLabel?: string }[];
  max: number;
  height?: number;
  color?: string;
  unit?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' }}>
      {data.map((d) => {
        const filled = d.value != null && d.value > 0;
        const h = filled ? Math.max(6, Math.min(height, (d.value! / max) * height)) : 4;
        return (
          <View
            key={d.label}
            accessibilityLabel={d.accessibilityLabel}
            style={{ flex: 1, alignItems: 'center', gap: space.sm }}
          >
            <Text style={ui.caption}>{d.display ?? (d.value == null ? '—' : d.value * unit)}</Text>
            <View
              style={{
                width: '60%',
                height: h,
                borderRadius: radius.xs,
                backgroundColor: filled ? color : colors.line,
              }}
            />
            <Text style={ui.caption}>{d.label}</Text>
          </View>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  head: { borderBottomWidth: 1, borderBottomColor: colors.lineStrong, paddingBottom: space.sm },
  body: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: space.md },
  cell: { minWidth: 0 },
  headCell: { ...type.caption, fontFamily: fontFamily.medium, color: colors.textMuted },
});
