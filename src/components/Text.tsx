import React from 'react';
import { Text as RNText, TextProps } from 'react-native';
import { tr, useLang } from '@/i18n';
import { hasArabic, withBrandFont } from '@/lib/fonts';

function translateChildren(children: React.ReactNode): React.ReactNode {
  const arr = React.Children.toArray(children);
  if (arr.length && arr.every((c) => typeof c === 'string' || typeof c === 'number')) {
    return tr(arr.join(''));
  }
  return React.Children.map(children, (c) => (typeof c === 'string' ? tr(c) : c));
}

/** Drop-in for React Native's Text that shows the current language. */
export function Text({ children, style, ...props }: TextProps) {
  const lang = useLang();
  const content = translateChildren(children);
  const flat = React.Children.toArray(content).filter((c) => typeof c === 'string').join('');
  const arabic = lang === 'ar' || hasArabic(flat);
  return <RNText {...props} style={withBrandFont(style, arabic)}>{content}</RNText>;
}
