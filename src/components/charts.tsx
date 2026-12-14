import { brandFamily } from '@/lib/fonts';
import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors, chartColors, chartNeutral, font } from '@/theme';
import { Muted, Row } from './ui';

/**
 * Small dependency-free charts. Each one has a tap-to-inspect readout
 * (the mobile version of a hover tooltip) and text labels, so nothing
 * relies on colour alone.
 */

function useWidth(initial = 320) {
  const [w, setW] = useState(initial);
  return { w, onLayout: (e: LayoutChangeEvent) => setW(Math.max(200, e.nativeEvent.layout.width)) };
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

const AXIS = colors.muted;
const GRID = '#EEF2F7';

function Readout({ title, value, sub }: { title: string; value: string; sub?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 22, marginBottom: 6 }}>
      <Muted>{title}</Muted>
      <Text style={{ fontWeight: '800', color: colors.ink, fontSize: font.body }}>
        {value}{sub ? <Text style={{ color: colors.inkSoft, fontWeight: '500', fontSize: font.small }}>  {sub}</Text> : null}
      </Text>
    </Row>
  );
}

/** Single-series line for trends over time. */
export function LineChart({ points, format, height = 170, summary }: {
  points: { label: string; value: number }[]; format: (v: number) => string; height?: number; summary: string;
}) {
  const { w, onLayout } = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const padL = 8, padR = 8, padT = 10, padB = 22;
  const max = niceMax(Math.max(...points.map((p) => p.value), 0));
  const innerW = w - padL - padR, innerH = height - padT - padB;
  const x = (i: number) => padL + (points.length <= 1 ? innerW / 2 : (i * innerW) / (points.length - 1));
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = points.length ? `${d} L${x(points.length - 1)},${padT + innerH} L${x(0)},${padT + innerH} Z` : '';
  // Enough room between labels (Arabic month names are long); the latest point is always labelled.
  const longestLabel = Math.max(...points.map((pt) => pt.label.length), 1);
  const stepW = points.length > 1 ? innerW / (points.length - 1) : innerW;
  const labelEvery = Math.max(Math.ceil(points.length / 7), Math.ceil((longestLabel * 5.8 * 1.5 + 10) / Math.max(stepW, 1)));
  const active = sel ?? points.length - 1;
  const step = points.length > 1 ? innerW / (points.length - 1) : innerW;

  return (
    <View onLayout={onLayout}>
      {points.length > 0 && <Readout title={sel === null ? summary : points[active].label} value={format(points[active].value)} />}
      <Svg width={w} height={height} style={{ direction: 'ltr' } as object}>
        {[0.5, 1].map((f) => (
          <Line key={f} x1={padL} x2={w - padR} y1={y(max * f)} y2={y(max * f)} stroke={GRID} strokeWidth={1} />
        ))}
        <Line x1={padL} x2={w - padR} y1={padT + innerH} y2={padT + innerH} stroke={colors.line} strokeWidth={1} />
        <Path d={area} fill={chartColors[0]} opacity={0.08} />
        <Path d={d} stroke={chartColors[0]} strokeWidth={2} fill="none" strokeLinejoin="round" />
        {sel !== null && <Line x1={x(sel)} x2={x(sel)} y1={padT} y2={padT + innerH} stroke={AXIS} strokeDasharray="3,3" />}
        <Circle cx={x(active)} cy={y(points[active]?.value ?? 0)} r={5} fill={chartColors[0]} stroke="#fff" strokeWidth={2} />
        {points.map((p, i) =>
          // anchor labels on the latest point so "today" is always labelled
          (points.length - 1 - i) % labelEvery === 0 ? (
            <SvgText key={i} x={x(i)} y={height - 6} fontSize={10} fontFamily={brandFamily(400, false)} fill={AXIS}
              textAnchor={i === points.length - 1 && points.length > 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{p.label}</SvgText>
          ) : null,
        )}
        {points.map((_, i) => (
          <Rect key={`h${i}`} x={x(i) - step / 2} y={0} width={Math.max(step, 12)} height={height} fill="transparent"
            onPressIn={() => setSel(i)} onPress={() => setSel(i)} />
        ))}
      </Svg>
    </View>
  );
}

/** Vertical bars; optional comparison series drawn as a neutral bar behind. */
export function BarChart({ points, format, height = 170, summary, compareLabel, mainLabel }: {
  points: { label: string; value: number | null; compare?: number }[]; format: (v: number) => string;
  height?: number; summary: string; compareLabel?: string; mainLabel?: string;
}) {
  const { w, onLayout } = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const padT = 8, padB = 22;
  const hasCompare = points.some((p) => p.compare !== undefined);
  const max = niceMax(Math.max(...points.map((p) => Math.max(p.value ?? 0, p.compare ?? 0)), 0));
  const innerH = height - padT - padB;
  const slot = w / Math.max(points.length, 1);
  const barW = Math.min(hasCompare ? slot * 0.32 : slot * 0.56, 36);
  // Skip labels when they would overlap (e.g. 14 days on a phone); the latest bar is always labelled.
  const longest = Math.max(...points.map((pt) => pt.label.length), 1);
  const barLabelEvery = Math.max(1, Math.ceil((longest * 5.8 * 1.5 + 10) / Math.max(slot, 1)));
  const h = (v: number) => (v / max) * innerH;
  const base = padT + innerH;
  const bar = (x: number, v: number, fill: string, key: string) => {
    const bh = Math.max(h(v), v > 0 ? 2 : 0);
    const r = Math.min(4, barW / 2, bh);
    // rounded top only, square at the baseline
    const d = `M${x},${base} L${x},${base - bh + r} Q${x},${base - bh} ${x + r},${base - bh} L${x + barW - r},${base - bh} Q${x + barW},${base - bh} ${x + barW},${base - bh + r} L${x + barW},${base} Z`;
    return <Path key={key} d={d} fill={fill} />;
  };
  const p = sel !== null ? points[sel] : null;

  return (
    <View onLayout={onLayout}>
      <Readout
        title={p ? p.label : summary}
        value={p ? (p.value === null ? '-' : format(p.value)) : ''}
        sub={p && p.compare !== undefined ? `${compareLabel ?? 'before'} ${format(p.compare)}` : undefined}
      />
      <Svg width={w} height={height} style={{ direction: 'ltr' } as object}>
        {[0.5, 1].map((f) => (
          <Line key={f} x1={0} x2={w} y1={base - innerH * f} y2={base - innerH * f} stroke={GRID} strokeWidth={1} />
        ))}
        {points.map((pt, i) => {
          const cx = i * slot + slot / 2;
          return (
            <G key={i} opacity={sel === null || sel === i ? 1 : 0.45}>
              {hasCompare && bar(cx - barW - 1, pt.compare ?? 0, chartNeutral, `c${i}`)}
              {pt.value !== null && bar(hasCompare ? cx + 1 : cx - barW / 2, pt.value, chartColors[0], `v${i}`)}
              {(points.length - 1 - i) % barLabelEvery === 0 && (
                <SvgText x={i === points.length - 1 && slot < longest * 5.8 + 8 ? (i + 1) * slot : cx} y={height - 6} fontSize={10} fontFamily={brandFamily(400, false)} fill={AXIS}
                  textAnchor={i === points.length - 1 && slot < longest * 5.8 + 8 ? 'end' : 'middle'}>{pt.label}</SvgText>
              )}
              <Rect x={i * slot} y={0} width={slot} height={height} fill="transparent"
                onPressIn={() => setSel(i)} onPress={() => setSel(i)} />
            </G>
          );
        })}
        <Line x1={0} x2={w} y1={base} y2={base} stroke={colors.line} strokeWidth={1} />
      </Svg>
      {hasCompare && (
        <Row gap={14} style={{ marginTop: 6 }}>
          <Legend color={chartColors[0]} label={mainLabel ?? 'This period'} />
          <Legend color={chartNeutral} label={compareLabel ?? 'Previous'} />
        </Row>
      )}
    </View>
  );
}

export function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Muted>{label}</Muted>
    </Row>
  );
}

/** Ranked horizontal bars with direct labels: payment mix, barber sales. */
export function HBarList({ rows, format, emptyText = 'No data yet' }: {
  rows: { key: string; label: string; value: number; color?: string; sub?: string }[];
  format: (v: number) => string; emptyText?: string;
}) {
  const total = rows.reduce((a, r) => a + r.value, 0);
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (!rows.length) return <Muted>{emptyText}</Muted>;
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r) => (
        <Pressable key={r.key} accessibilityLabel={`${r.label} ${format(r.value)}`}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
            <Text style={{ color: colors.ink, fontWeight: '600', fontSize: font.small, flex: 1 }} numberOfLines={1}>
              {r.label}{r.sub ? <Text style={{ color: colors.inkSoft, fontWeight: '400' }}>  {r.sub}</Text> : null}
            </Text>
            <Text style={{ color: colors.ink, fontWeight: '700', fontSize: font.small }}>
              {format(r.value)}
              <Text style={{ color: colors.inkSoft, fontWeight: '400' }}>  {total > 0 ? Math.round((r.value / total) * 100) : 0}%</Text>
            </Text>
          </Row>
          <View style={{ height: 10, backgroundColor: GRID, borderRadius: 4, overflow: 'hidden' }}>
            <View style={{ width: `${max > 0 ? (r.value / max) * 100 : 0}%`, height: 10, borderRadius: 4, backgroundColor: r.color ?? chartColors[0] }} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}
