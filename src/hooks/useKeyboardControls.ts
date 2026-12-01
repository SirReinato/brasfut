import { useEffect } from 'react';
import type { MatchInput } from '../shared/types';

interface KeyboardControlsOptions {
  active: boolean;
  paused: boolean;
  onInputChange: (input: MatchInput) => void;
  onPauseToggle: () => void;
  onChargeChange?: (charge: number) => void;
}

const PASS_KEYS = ['KeyJ', 'KeyZ'];
const SWITCH_KEYS = ['KeyQ', 'Tab'];
const LOB_KEYS = ['KeyL', 'KeyC'];
const SHOOT_KEYS = ['KeyK', 'KeyX'];
const MODIFIER_KEYS = ['KeyR'];
const SPRINT_KEYS = ['ShiftLeft', 'ShiftRight', 'Space', 'KeyE'];
const SHOT_WINDOW_MS = 80;
const CHARGE_MS = { pass: 200, shot: 320 };
const MIN_CHARGE = { pass: 0.15, shot: 0.2 };
const getCharge = (kind: keyof typeof CHARGE_MS, startedAt: number) =>
  Math.min(1, Math.max(MIN_CHARGE[kind], (performance.now() - startedAt) / CHARGE_MS[kind]));
const ACTION_KEYS = [PASS_KEYS, SWITCH_KEYS, LOB_KEYS, SHOOT_KEYS];

const GAME_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ...ACTION_KEYS.flat(), ...MODIFIER_KEYS,
  ...SPRINT_KEYS, 'KeyP', 'Escape',
]);

type InputAction = Partial<Pick<MatchInput, 'pass' | 'switchPlayer' | 'lob' | 'tackle' | 'shootCharge' | 'placedShot' | 'fakeShot' | 'superCancel' | 'passCharge' | 'dx' | 'dy' | 'reset'>>;

export function useKeyboardControls({
  active,
  paused,
  onInputChange,
  onPauseToggle,
  onChargeChange,
}: KeyboardControlsOptions): void {
  useEffect(() => {
    if (!active) return;
    const pressed = new Set<string>();
    let lastMovement = '';
    let shotStartedAt: number | null = null;
    let placedDuringCharge = false;
    let pendingShot: InputAction | null = null;
    let shotTimer: number | undefined;
    let passStart: { startedAt: number; dx: MatchInput['dx']; dy: MatchInput['dy'] } | null = null;
    const isHeld = (keys: string[]) => keys.some((key) => pressed.has(key));

    const direction = () => {
      const left = pressed.has('KeyA') || pressed.has('ArrowLeft');
      const right = pressed.has('KeyD') || pressed.has('ArrowRight');
      const up = pressed.has('KeyW') || pressed.has('ArrowUp');
      const down = pressed.has('KeyS') || pressed.has('ArrowDown');

      const dx = left === right ? 0 : left ? -1 : 1;
      const dy = up === down ? 0 : up ? -1 : 1;
      return { dx, dy } as const;
    };

    const emit = (action?: InputAction) => {
      const { dx, dy } = direction();
      const sprint = isHeld(SPRINT_KEYS);
      const pressure = isHeld(PASS_KEYS);
      const secondPressure = isHeld(SHOOT_KEYS);
      const movement = `${dx},${dy},${sprint},${pressure},${secondPressure}`;
      if (!action && movement === lastMovement) return;

      lastMovement = movement;
      onInputChange({
        dx, dy, sprint, pressure, secondPressure,
        pass: false, switchPlayer: false, lob: false, tackle: false, shootCharge: 0,
        ...action,
      });
    };

    const cancelCharges = () => {
      window.clearTimeout(shotTimer);
      pendingShot = null;
      shotStartedAt = null;
      passStart = null;
      onChargeChange?.(0);
    };

    const finishShot = (placedShot = false) => {
      if (!pendingShot) return;
      window.clearTimeout(shotTimer);
      const shot = pendingShot;
      pendingShot = null;
      emit({ ...shot, placedShot });
      const current = direction();
      if (current.dx !== shot.dx || current.dy !== shot.dy) {
        lastMovement = '';
        emit();
      }
    };

    const chargeInterval = setInterval(() => {
      if (shotStartedAt !== null) onChargeChange?.(getCharge('shot', shotStartedAt));
      else if (passStart) onChargeChange?.(getCharge('pass', passStart.startedAt));
    }, 1000 / 60);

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
      const hadCancelCombo = isHeld(SPRINT_KEYS) && isHeld(MODIFIER_KEYS);
      pressed.add(e.code);
      if (held) return;
      if (!hadCancelCombo && isHeld(SPRINT_KEYS) && isHeld(MODIFIER_KEYS)) {
        cancelCharges();
        emit({ superCancel: true });
        return;
      }

      if (MODIFIER_KEYS.includes(e.code)) {
        if (shotStartedAt !== null) placedDuringCharge = true;
        finishShot(true);
        return;
      }

      if (group === SHOOT_KEYS) {
        finishShot();
        placedDuringCharge = false;
        shotStartedAt = performance.now();
        onChargeChange?.(MIN_CHARGE.shot);
        emit();
      } else if (group === PASS_KEYS) {
        if (shotStartedAt !== null || pendingShot) {
          cancelCharges();
          emit({ fakeShot: true });
          return;
        }
        passStart = { startedAt: performance.now(), ...direction() };
        onChargeChange?.(MIN_CHARGE.pass);
        emit();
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
      if (SHOOT_KEYS.includes(e.code) && !isHeld(SHOOT_KEYS) && shotStartedAt !== null) {
        const shootCharge = getCharge('shot', shotStartedAt);
        shotStartedAt = null;
        onChargeChange?.(0);
        pendingShot = { shootCharge, ...direction() };
        emit();
        if (placedDuringCharge) finishShot(true);
        else shotTimer = window.setTimeout(finishShot, SHOT_WINDOW_MS);
        return;
      }
      if (PASS_KEYS.includes(e.code) && !isHeld(PASS_KEYS) && passStart) {
        const { startedAt, dx, dy } = passStart;
        passStart = null;
        onChargeChange?.(0);
        emit({ pass: true, passCharge: getCharge('pass', startedAt), dx, dy });
        const current = direction();
        if (current.dx !== dx || current.dy !== dy) {
          lastMovement = '';
          emit();
        }
        return;
      }
      emit();
    };

    const reset = () => {
      pressed.clear();
      cancelCharges();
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
  }, [active, paused, onInputChange, onPauseToggle, onChargeChange]);
}
