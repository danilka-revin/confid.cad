import React from 'react';
import { useStudioStore } from '../store/useStudioStore';

interface KeycapProps {
  shortcut: string;
  className?: string;
}

export const Keycap: React.FC<KeycapProps> = ({ shortcut, className = '' }) => {
  const pressedKeys = useStudioStore((s) => s.pressedKeys);
  const normalized = shortcut.toUpperCase();
  const isPressed = Boolean(pressedKeys[normalized]);

  return (
    <kbd
      data-pressed={isPressed ? 'true' : 'false'}
      className={`mech-keycap ${className}`}
    >
      {shortcut}
    </kbd>
  );
};
