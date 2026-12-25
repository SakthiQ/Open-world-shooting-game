import { Mesh, MeshLambertMaterial, type Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Kind } from '../rules/species';
import deerFile from '../models/deer.glb?url';
import rabbitFile from '../models/rabbit.glb?url';
import squirrelFile from '../models/squirrel.glb?url';
import skunkFile from '../models/skunk.glb?url';
import bearFile from '../models/bear.glb?url';
import rifleFile from '../models/rifle.glb?url';
import hunterFile from '../models/hunter.glb?url';

export type Models = Record<Kind | 'hunter' | 'rifle', Group>;
const files: Record<keyof Models, string> = { deer: deerFile, rabbit: rabbitFile, squirrel: squirrelFile, skunk: skunkFile, bear: bearFile, rifle: rifleFile, hunter: hunterFile };

async function bytes(file: string): Promise<ArrayBuffer> {
  if (!file.startsWith('data:')) {
    const answer = await fetch(file);
    if (!answer.ok) throw new Error(`Could not load ${file}`);
    return answer.arrayBuffer();
  }
  // One-page builds carry the models inside the page.
  const text = atob(file.slice(file.indexOf(',') + 1));
  return Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer;
}

export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader();
  const load = async (file: string): Promise<Group> => (await loader.parseAsync(await bytes(file), '')).scene;
  const loaded = await Promise.all(Object.entries(files).map(async ([name, file]) => [name, await load(file)] as const));
  // The painted colours, shaded flat to match the rest of the valley.
  const paint = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const [, model] of loaded) model.traverse((part) => { if (part instanceof Mesh) part.material = paint; });
  return Object.fromEntries(loaded) as Models;
}
