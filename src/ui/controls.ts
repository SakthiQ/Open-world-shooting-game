import type { Gaze } from '../graphics/view';
import type { Steps } from '../rules/hunter';
import { clamp } from '../rules/maths';
import type { Actions, Weapon } from '../rules/world';

/** Keyboard and mouse. Works by dragging where the browser will not capture the mouse. */
export class Controls {
  readonly gaze: Gaze = { yaw: Math.PI, pitch: -0.03, closer: false };
  /** Set while the game should respond. */
  active = false;
  /** The weapon last reached for, until the game has seen it. */
  private reached: Weapon | undefined;
  /** Set while a scope is up, which needs a slower hand. */
  scoped = false;
  onPress: (key: string) => void = () => {};
  onReleased: () => void = () => {};
  private readonly held = new Set<string>();
  private crouched = false;
  private dragging = false;
  private everCaptured = false;
  private refusals = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
      // A focused button keeps its own keys, and leaves the rest to the game.
      if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      if (e.code === 'Digit1') this.reached = 'bow';
      if (e.code === 'Digit2') this.reached = 'rifle';
      if (e.code === 'KeyC') this.crouched = !this.crouched;
      this.onPress(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.release());

    canvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button === 2) this.held.add('Closer');
      else if (this.captured) this.held.add('Pull');
      else { this.dragging = true; this.capture(); }
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 2) this.held.delete('Closer');
      else { this.dragging = false; this.held.delete('Pull'); }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.active || !(this.captured || this.dragging)) return;
      // Browsers sometimes report one huge jump as the mouse is captured.
      if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
      const speed = (this.gaze.closer ? (this.scoped ? 0.00032 : 0.0007) : 0.0021) * (this.captured ? 1 : 1.6);
      this.gaze.yaw -= e.movementX * speed;
      this.gaze.pitch = clamp(this.gaze.pitch - e.movementY * speed, -1.4, 1.4);
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.captured) this.everCaptured = true;
      else this.onReleased();
    });
  }

  get captured(): boolean { return document.pointerLockElement === this.canvas; }
  /** True when looking around needs a click or a drag. */
  get needsHelp(): boolean { return this.active && !this.captured && !this.dragging; }
  /** False in embedded pages that never allow the mouse to be captured. */
  get captureWorks(): boolean { return this.everCaptured || this.refusals < 2; }

  capture(): void {
    if (!this.captureWorks || this.captured) return;
    // Browsers also refuse for a moment after Escape, so one refusal proves nothing.
    const refused = (): void => { this.refusals++; };
    try { Promise.resolve(this.canvas.requestPointerLock()).catch(refused); } catch { refused(); }
  }

  release(): void {
    this.held.clear();
    this.dragging = false;
  }

  /** Hands and eyes. The caller adds the bow's unsteadiness to where they look. */
  actions(yaw: number, pitch: number): Actions {
    const down = (...keys: string[]): boolean => this.active && keys.some((k) => this.held.has(k));
    const weapon = this.reached;
    this.reached = undefined;
    return { aim: this.gaze.closer, load: down('KeyR'), weapon, pull: down('Pull', 'Space'), lower: down('KeyX'), focus: down('KeyF'), use: down('KeyE'), bandage: down('KeyB'), eat: down('KeyG'), breathe: down('KeyQ'), yaw, pitch };
  }

  steps(): Steps {
    const down = (...keys: string[]): number => Number(keys.some((k) => this.held.has(k)));
    this.gaze.closer = this.active && Boolean(down('Closer', 'KeyZ'));
    const ahead = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
    const right = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
    const sin = Math.sin(this.gaze.yaw);
    const cos = Math.cos(this.gaze.yaw);
    const run = Boolean(down('ShiftLeft', 'ShiftRight'));
    if (run && (ahead || right)) this.crouched = false;
    return { x: -sin * ahead + cos * right, z: -cos * ahead - sin * right, run, crouch: this.crouched };
  }
}
