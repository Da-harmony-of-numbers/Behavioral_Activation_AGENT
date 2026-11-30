import type { RefObject } from 'react';
import type { Schema } from '../api/client';

export type World = Schema['PlazaWorld'];
export type Destination = 'house' | 'cat' | 'stop' | 'marker';
// 1-3 replay a stage arrival. 4 is the one-time departure farewell at stage 3.
export type Motion = World['stage'] | 4;
export type Pick = (x: number, y: number) => Destination | null;
export type SceneProps = {
  stage: World['stage'];
  animation: Motion;
  departed: boolean;
  picker: RefObject<Pick | null>;
  onReady: () => void;
  onFailure: () => void;
};
