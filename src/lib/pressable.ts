import type { KeyboardEvent } from 'react';

/**
 * Makes a card or row work like a button, for keyboards and screen readers too.
 * For blocks that cannot be a <button>, because they contain headings and paragraphs.
 *
 *   <div {...pressable(() => open(record))}>
 */
export function pressable(onPress: () => void) {
  return {
    role: 'button',
    tabIndex: 0,
    onClick: onPress,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault(); // Space would scroll the page
      if (!event.repeat) onPress();
    },
  };
}
