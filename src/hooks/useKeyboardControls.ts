import { useEffect, useRef } from 'react';
import type { PlayerInput } from '../shared/types';

interface KeyboardControlsOptions {
  active: boolean;
  onInputChange: (input: PlayerInput) => void;
  onPauseToggle: () => void;
  onShootChargeChange?: (charge: number) => void;
}

const GAME_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyJ',
  'KeyZ',
  'KeyK',
  'KeyX',
  'KeyL',
  'KeyC',
  'KeyQ',
  'Tab',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyP',
  'Escape',
]);

export function useKeyboardControls({
  active,
  onInputChange,
  onPauseToggle,
  onShootChargeChange,
}: KeyboardControlsOptions): void {
  const pressedRef = useRef<Set<string>>(new Set());
  const shootStartRef = useRef<number | null>(null);
  const lastSerializedRef = useRef<string>('');

  useEffect(() => {
    if (!active) {
      pressedRef.current.clear();
      shootStartRef.current = null;
      lastSerializedRef.current = '';
      onShootChargeChange?.(0);
      return;
    }

    const computeAndEmit = (releaseShootCharge = 0) => {
      const keys = pressedRef.current;
      const left = keys.has('KeyA') || keys.has('ArrowLeft');
      const right = keys.has('KeyD') || keys.has('ArrowRight');
      const up = keys.has('KeyW') || keys.has('ArrowUp');
      const down = keys.has('KeyS') || keys.has('ArrowDown');

      const dx: -1 | 0 | 1 = left && !right ? -1 : right && !left ? 1 : 0;
      const dy: -1 | 0 | 1 = up && !down ? -1 : down && !up ? 1 : 0;
      const pass = keys.has('KeyJ') || keys.has('KeyZ');
      const switchPlayer = keys.has('KeyQ') || keys.has('Tab');
      const lobOrTackle = keys.has('KeyL') || keys.has('KeyC');
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space');

      const input: PlayerInput = {
        dx,
        dy,
        pass,
        switchPlayer,
        shootCharge: releaseShootCharge,
        lob: lobOrTackle,
        sprint,
        tackle: lobOrTackle,
      };

      const serialized = JSON.stringify(input);
      if (serialized !== lastSerializedRef.current || releaseShootCharge > 0) {
        lastSerializedRef.current = serialized;
        onInputChange(input);
      }
    };

    const chargeInterval = setInterval(() => {
      if (shootStartRef.current !== null && onShootChargeChange) {
        const elapsed = (performance.now() - shootStartRef.current) / 700;
        onShootChargeChange(Math.min(1, Math.max(0.15, elapsed)));
      }
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (GAME_CODES.has(e.code)) {
        e.preventDefault();
      }

      if (e.repeat) return;

      if (e.code === 'KeyP' || e.code === 'Escape') {
        onPauseToggle();
        return;
      }

      if (e.code === 'KeyK' || e.code === 'KeyX') {
        if (shootStartRef.current === null) {
          shootStartRef.current = performance.now();
          onShootChargeChange?.(0.15);
        }
        return;
      }

      pressedRef.current.add(e.code);
      computeAndEmit(0);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyK' || e.code === 'KeyX') {
        if (shootStartRef.current !== null) {
          const elapsed = (performance.now() - shootStartRef.current) / 700;
          const charge = Math.min(1, Math.max(0.25, elapsed));
          shootStartRef.current = null;
          onShootChargeChange?.(0);
          computeAndEmit(charge);
        }
        return;
      }

      pressedRef.current.delete(e.code);
      computeAndEmit(0);
    };

    const handleBlur = () => {
      pressedRef.current.clear();
      shootStartRef.current = null;
      onShootChargeChange?.(0);
      computeAndEmit(0);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      clearInterval(chargeInterval);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [active, onInputChange, onPauseToggle, onShootChargeChange]);
}
