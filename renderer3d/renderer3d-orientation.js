/*!
 * @file        renderer3d/renderer3d-orientation.js
 * @description Corner orientation cue for the 3D view: a cube in the Cartesian frame, a
 *              cylinder along the machine rotary axis in the radial one, with the X/Y/Z axes
 *              through it. Each side of the cube is named and turns the view to it when clicked;
 *              the orbit tool routes the pointer here.
 * @author      Eltryus - Ricardo Marques
 * @copyright   2025-2026 Eltryus - Ricardo Marques
 * @see         {@link https://github.com/RicardoJCMarques/EasyCAM5000}
 *
 * SPDX-FileCopyrightText: 2025-2026 Eltryus - Ricardo Marques
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import * as THREE from 'three/webgpu';

const SIZE = 120; // CSS px, square
const MARGIN = 10; // CSS px from the viewport's edges
const SPAN = 1.6; // half-extent of the cue's orthographic view
const AXIS_LENGTH = 1.2;
const HALF = 0.62; // half the cube's side
const FACE_PX = 128; // a side's texture, square
const FACE_SHADE = 0.85; // a side's brightness, and with the pointer on it
const FACE_HOVER = 1.3;
const Y_UP = new THREE.Vector3(0, 1, 0);
const AXES = [
  { key: 'x', dir: new THREE.Vector3(1, 0, 0) },
  { key: 'y', dir: new THREE.Vector3(0, 1, 0) },
  { key: 'z', dir: new THREE.Vector3(0, 0, 1) }
];

// The cube's sides: which way each faces, and which way is up when the view looks at it. The
// bottom is seen as the board turned over sideways
const SIDES = [
  { key: 'top', dir: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) },
  { key: 'bottom', dir: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) },
  { key: 'front', dir: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, 1) },
  { key: 'back', dir: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, 1) },
  { key: 'left', dir: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, 0, 1) },
  { key: 'right', dir: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 0, 1) }
];

/** Axis colours, shared with the transform cue. */
export const AXIS_COLOR_KEYS = { x: 'axisXColor', y: 'axisYColor', z: 'axisZColor' };

export class OrientationCue3D {
  constructor(core) {
    this.core = core;
    this.scene = new THREE.Scene();
    // No lookAt: DEFAULT_UP is +Z in this app, and a Z-up lookAt along Z is degenerate.
    // The camera keeps its identity rotation (looking down -Z); the root turns instead.
    this.camera = new THREE.OrthographicCamera(-SPAN, SPAN, SPAN, -SPAN, 0.1, 10);
    this.camera.position.set(0, 0, 5);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.axis = null;
    this.viewport = new THREE.Vector4();
    this.faces = new Map(); // the cube's sides by key, as meshes; none round a rotary axis
    this.hovered = null;
    this._ray = new THREE.Ray();
    this._turn = new THREE.Quaternion();
    this._point = new THREE.Vector3();
    this._box = new THREE.Box3(new THREE.Vector3(-HALF, -HALF, -HALF), new THREE.Vector3(HALF, HALF, HALF));
    window.addEventListener('localechange', () => {
      this.build();
      this.core.requestRender();
    });
    this.build();
  }

  /**
   * @param {?string} axis - machine rotary axis ('x' | 'y') for the cylinder, or null for
   *   the Cartesian cube
   */
  setAxis(axis) {
    const next = axis === 'x' || axis === 'y' ? axis : null;
    if (next === this.axis) return;
    this.axis = next;
    this.build();
  }

  /** (Re)creates the body and the axes from the current axis and theme colours. */
  build() {
    for (const child of [...this.root.children]) {
      child.traverse((c) => {
        c.geometry?.dispose?.();
        c.material?.map?.dispose?.();
        c.material?.dispose?.();
      });
      this.root.remove(child);
    }
    const options = this.core.options;
    const rotary = this.axis !== null;
    const body = rotary
      ? new THREE.CylinderGeometry(0.45, 0.45, 1.3, 32)
      : new THREE.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF);
    // CylinderGeometry's axis is local Y; 'x' turns it onto X.
    if (this.axis === 'x') body.rotateZ(Math.PI / 2);
    const shell = new THREE.Mesh(body, new THREE.MeshBasicMaterial({
      color: options.surfaceColor,
      transparent: true,
      opacity: 0.35,
      depthWrite: false
    }));
    // 15° keeps the cylinder's side seams out of the outline: only its caps draw.
    shell.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(body, 15),
      new THREE.LineBasicMaterial({ color: options.gridCenterColor })
    ));
    shell.renderOrder = 1;
    this.root.add(shell);
    this.faces.clear();
    if (!rotary) {
      shell.material.visible = false;
      for (const side of SIDES) this.root.add(this.buildFace(side));
    }
    for (const { key, dir } of AXES) {
      // The rotary axis runs through the cylinder; the others start at the centre.
      const through = rotary && key === this.axis;
      const material = new THREE.MeshBasicMaterial({ color: options[AXIS_COLOR_KEYS[key]] });
      const shaft = new THREE.CylinderGeometry(0.035, 0.035, through ? 2 * AXIS_LENGTH : AXIS_LENGTH, 8);
      if (!through) shaft.translate(0, AXIS_LENGTH / 2, 0);
      const tip = new THREE.ConeGeometry(0.1, 0.28, 16);
      tip.translate(0, AXIS_LENGTH + 0.14, 0);
      const arrow = new THREE.Group();
      arrow.add(new THREE.Mesh(shaft, material), new THREE.Mesh(tip, material));
      arrow.quaternion.setFromUnitVectors(Y_UP, dir);
      this.root.add(arrow);
      if (through) {
        // A ring around the rotary axis: the part turns about this one.
        const ring = new THREE.TorusGeometry(0.62, 0.03, 8, 48);
        if (key === 'x') ring.rotateY(Math.PI / 2);
        else ring.rotateX(Math.PI / 2);
        this.root.add(new THREE.Mesh(ring, material));
      }
    }
  }

  /** One named side of the cube. */
  buildFace({ key, dir, up }) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = FACE_PX;
    const g = canvas.getContext('2d');
    g.fillStyle = this.core.options.surfaceColor;
    g.fillRect(0, 0, FACE_PX, FACE_PX);
    const text = window.i18n ? window.i18n.t(`app.viewCube.${key}`) : key;
    const font = (px) => `700 ${px}px system-ui, sans-serif`;
    g.font = font(44);
    const width = g.measureText(text).width;
    if (width > FACE_PX * 0.88) g.font = font(Math.floor(44 * FACE_PX * 0.88 / width));
    // Dark letters on a light side, light on a dark one, whatever the theme
    const [red, green, blue] = g.getImageData(0, 0, 1, 1).data;
    g.fillStyle = 0.3 * red + 0.59 * green + 0.11 * blue > 110 ? '#14161a' : '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, FACE_PX / 2, FACE_PX / 2);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map });
    material.color.setScalar(key === this.hovered ? FACE_HOVER : FACE_SHADE);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, 2 * HALF), material);
    const right = new THREE.Vector3().crossVectors(up, dir);
    face.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, dir));
    face.position.copy(dir).multiplyScalar(HALF);
    this.faces.set(key, face);
    return face;
  }

  /** The cue's corner, CSS px from the top-left, or null where the view is too small for it. */
  corner(width, height) {
    if (width < SIZE + 2 * MARGIN || height < SIZE + 2 * MARGIN) return null;
    const cfg = window.CAMConfig.defaults.rendering.preview3D;
    return {
      x: cfg.orientationCueRight ? width - SIZE - MARGIN : MARGIN,
      y: cfg.orientationCueTop ? MARGIN : height - SIZE - MARGIN
    };
  }

  /**
   * The side of the cue under a CSS point of the view: round a rotary axis too, where the
   * cylinder stands in the cube's place.
   * @returns {?{key: string, dir: THREE.Vector3, up: THREE.Vector3}}
   */
  hit(cssX, cssY, width, height) {
    const corner = this.corner(width, height);
    if (!corner) return null;
    const x = (cssX - corner.x) / SIZE, y = (cssY - corner.y) / SIZE;
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
    // Into the cube's frame, which the camera's rotation turns against the screen
    this._turn.copy(this.core.camera.quaternion);
    this._ray.origin.set((2 * x - 1) * SPAN, (1 - 2 * y) * SPAN, 5).applyQuaternion(this._turn);
    this._ray.direction.set(0, 0, -1).applyQuaternion(this._turn);
    const point = this._ray.intersectBox(this._box, this._point);
    if (!point) return null;
    return SIDES.reduce((best, side) => (point.dot(side.dir) > point.dot(best.dir) ? side : best));
  }

  /** Lights the side the pointer is on; null for none. */
  setHover(key) {
    if (key === this.hovered) return;
    this.faces.get(this.hovered)?.material.color.setScalar(FACE_SHADE);
    this.faces.get(key)?.material.color.setScalar(FACE_HOVER);
    this.hovered = key;
    this.core.requestRender();
  }

  /**
   * Draws the cue in its corner (rendering.preview3D orientationCueRight / Top) over the
   * frame just rendered, turned by the camera's rotation alone: orbit and fit turn it, pan
   * and dolly do not. Aiming it at the origin instead makes every pan turn it. Viewport
   * values are CSS px from the top-left in three's WebGPU renderer, on both backends.
   */
  render(renderer, width, height) {
    const corner = this.corner(width, height);
    if (!corner) return;
    this.root.quaternion.copy(this.core.camera.quaternion).invert();
    renderer.getViewport(this.viewport);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.setViewport(corner.x, corner.y, SIZE, SIZE);
    renderer.render(this.scene, this.camera);
    renderer.setViewport(this.viewport);
    renderer.autoClear = autoClear;
  }
}