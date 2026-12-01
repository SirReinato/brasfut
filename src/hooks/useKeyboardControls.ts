import { useEffect, useRef } from 'react';
import type { MatchInput } from '../shared/types';

interface KeyboardControlsOptions {
  active: boolean;
  paused: boolean;
  onInputChange: (input: MatchInput) => void;
  onPauseToggle: () => void;
  onShootChargeChange?: (charge: number) => void;
}

const PASS_KEYS = ['KeyJ', 'KeyZ'];
const SWITCH_KEYS = ['KeyQ', 'Tab'];
const LOB_KEYS = ['KeyL', 'KeyC'];
const SHOOT_KEYS = ['KeyK', 'KeyX'];
const ACTION_KEYS = [PASS_KEYS, SWITCH_KEYS, LOB_KEYS, SHOOT_KEYS];

const GAME_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ...ACTION_KEYS.flat(),
  'ShiftLeft', 'ShiftRight', 'Space', 'KeyP', 'Escape',
]);

type InputAction = Partial<Pick<MatchInput, 'pass' | 'switchPlayer' | 'lob' | 'tackle' | 'shootCharge' | 'reset'>>;

export function useKeyboardControls({
  active,
  paused,
  onInputChange,
  onPauseToggle,
  onShootChargeChange,
}: KeyboardControlsOptions): void {
  const shootStartRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;
    const pressed = new Set<string>();
    let lastMovement = '';
    const isHeld = (keys: string[]) => keys.some((key) => pressed.has(key));

    const emit = (action?: InputAction) => {
      const left = pressed.has('KeyA') || pressed.has('ArrowLeft');
      const right = pressed.has('KeyD') || pressed.has('ArrowRight');
      const up = pressed.has('KeyW') || pressed.has('ArrowUp');
      const down = pressed.has('KeyS') || pressed.has('ArrowDown');

      const dx = left === right ? 0 : left ? -1 : 1;
      const dy = up === down ? 0 : up ? -1 : 1;
      const sprint = isHeld(['ShiftLeft', 'ShiftRight', 'Space']);
      const movement = `${dx},${dy},${sprint}`;
      if (!action && movement === lastMovement) return;

      lastMovement = movement;
      onInputChange({
        dx, dy, sprint,
        pass: false, switchPlayer: false, lob: false, tackle: false, shootCharge: 0,
        ...action,
      });
    };

    const chargeInterval = setInterval(() => {
      if (shootStartRef.current !== null && onShootChargeChange) {
        const elapsed = (performance.now() - shootStartRef.current) / 700;
        onShootChargeChange(Math.min(1, Math.max(0.15, elapsed)));
      }
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !GAME_CODES.has(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;

      if (e.code === 'KeyP' || e.code === 'Escape') {
        onPauseToggle();
        return;
      }
      if (paused) return;

      const group = ACTION_KEYS.find((keys) => keys.includes(e.code));
      const held = group && isHeld(group);
      pressed.add(e.code);
      if (held) return;

      if (group === SHOOT_KEYS) {
        shootStartRef.current = performance.now();
        onShootChargeChange?.(0.15);
      } else if (group === PASS_KEYS) {
        emit({ pass: true });
      } else if (group === SWITCH_KEYS) {
        emit({ switchPlayer: true });
      } else if (group === LOB_KEYS) {
        emit({ lob: true, tackle: true });
      } else {
        emit();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!pressed.delete(e.code)) return;
      if (SHOOT_KEYS.includes(e.code) && !isHeld(SHOOT_KEYS) && shootStartRef.current !== null) {
        const elapsed = (performance.now() - shootStartRef.current) / 700;
        shootStartRef.current = null;
        onShootChargeChange?.(0);
        emit({ shootCharge: Math.min(1, Math.max(0.25, elapsed)) });
        return;
      }
      emit();
    };

    const reset = () => {
      pressed.clear();
      shootStartRef.current = null;
      onShootChargeChange?.(0);
      emit({ reset: true });
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', reset);

    return () => {
      clearInterval(chargeInterval);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', reset);
      reset();
    };
  }, [active, paused, onInputChange, onPauseToggle, onShootChargeChange]);
}
