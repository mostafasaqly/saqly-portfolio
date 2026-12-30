import {
  CanvasTexture,
  Mesh,
  MeshPhysicalMaterial,
  MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const FONT = 'Cairo, "Segoe UI", Tahoma, sans-serif';
export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export function plastic(color: string, options: MeshPhysicalMaterialParameters = {}) {
  return new MeshPhysicalMaterial({
    color,
    roughness: 0.42,
    clearcoat: 0.35,
    clearcoatRoughness: 0.35,
    ...options,
  });
}

export function roundedBox(
  width: number,
  height: number,
  depth: number,
  radius: number,
  material: MeshPhysicalMaterial,
): Mesh {
  const limit = Math.min(width, height, depth) / 2.01;
  const mesh = new Mesh(
    new RoundedBoxGeometry(width, height, depth, 5, Math.min(radius, limit)),
    material,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function drawnTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A printed label: a transparent plane that sits just above a surface. */
export function decal(width: number, height: number, texture: Texture): Mesh {
  const mesh = new Mesh(
    new PlaneGeometry(width, height),
    new MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.6 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

export function replaceTexture(mesh: Mesh, texture: Texture): void {
  const material = mesh.material as MeshStandardMaterial;
  material.map?.dispose();
  material.map = texture;
}

/** Text centred by its real bounds, shrunk to fit when it is too wide. */
export function centredText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  maxWidth: number,
  font = FONT,
  weight = 600,
): void {
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.font = `${weight} ${size}px ${font}`;
  const natural = context.measureText(text).width;
  if (natural > maxWidth) {
    context.font = `${weight} ${(size * maxWidth) / natural}px ${font}`;
  }
  const bounds = context.measureText(text);
  context.fillText(
    text,
    x,
    y + (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2,
  );
}

/** Frame rate independent approach to a target. */
export const approach = (from: number, to: number, speed: number, delta: number) =>
  from + (to - from) * (1 - Math.exp(-speed * delta));

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const smooth = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 4);
