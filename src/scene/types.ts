import * as THREE from 'three';

export type Season = 'winter' | 'autumn' | 'spring' | 'summer';
export type TimeOfDay = 'noon' | 'dawn' | 'sunset' | 'night';
export type CameraMode = 'diorama' | 'third' | 'first';

export interface BoxCollider {
  type: 'box';
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  enabled: boolean;
}

export interface CylinderCollider {
  type: 'cylinder';
  id: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  enabled: boolean;
}

export type Collider = BoxCollider | CylinderCollider;

export interface Interactable {
  id: string;
  position: THREE.Vector3;
  radius: number;
  getLabel: () => string;
  onInteract: () => void;
}

export interface SeatConfig {
  id: string;
  label: string;
  seatPos: THREE.Vector3;
  lookAt: THREE.Vector3;
  exitPos: THREE.Vector3;
}

export interface WalkableSurface {
  id: string;
  getHeight: (x: number, z: number) => number | null;
}

export interface WorldContext {
  scene: THREE.Scene;
  colliders: Collider[];
  interactables: Interactable[];
  walkableSurfaces: WalkableSurface[];
  snowMeshes: THREE.Object3D[];
  windowGlowMaterials: THREE.MeshStandardMaterial[];
  chimneyPositions: THREE.Vector3[];
  updatables: Array<(dt: number, elapsed: number, season: Season, timeOfDay: TimeOfDay) => void>;
  seasonListeners: Array<(season: Season) => void>;
  timeListeners: Array<(timeOfDay: TimeOfDay, season: Season) => void>;
  showToast: (msg: string) => void;
  showInfoCard: (tag: string, title: string, body: string) => void;
  enterSeat: (seat: SeatConfig) => void;
}
