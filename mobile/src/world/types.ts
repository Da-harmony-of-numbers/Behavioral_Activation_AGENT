import type { RefObject } from 'react';
import type { Schema } from '../api/client';

export type World = Schema['PlazaWorld'];
export type Destination = 'house' | 'cat' | 'stop';
export type Pick = (x: number, y: number) => Destination | null;
export type SceneProps = {
  stage: World['stage'];
  animation: World['stage'];
  picker: RefObject<Pick | null>;
  onReady: () => void;
  onFailure: () => void;
};
