import React from 'react';
import { Text as RNText, TextProps } from 'react-native';
import { tr, useLang } from '@/i18n';

function translateChildren(children: React.ReactNode): React.ReactNode {
  const arr = React.Children.toArray(children);
  if (arr.length && arr.every((c) => typeof c === 'string' || typeof c === 'number')) {
    return tr(arr.join(''));
  }
  return React.Children.map(children, (c) => (typeof c === 'string' ? tr(c) : c));
}

/** Drop-in for React Native's Text that shows the current language. */
export function Text({ children, ...props }: TextProps) {
  useLang();
  return <RNText {...props}>{translateChildren(children)}</RNText>;
}
