import type { Schema } from '../api/client';

export type Earth = Schema['EarthWorld'];
export const coast = [
  { name: '식어 가는 해안', art: require('../../assets/world/earth/coast-0.jpg') },
  { name: '물이 고인 해안', art: require('../../assets/world/earth/coast-1.jpg') },
  { name: '얕은 바다의 생명', art: require('../../assets/world/earth/coast-2.jpg') },
  { name: '숲이 된 해안', art: require('../../assets/world/earth/coast-3.jpg') },
  { name: '물가의 정착지', art: require('../../assets/world/earth/coast-4.jpg') },
  { name: '우주를 보는 마을', art: require('../../assets/world/earth/coast-5.jpg') },
] as const;
export const landing = {
  name: '새 행성의 착륙지',
  art: require('../../assets/world/earth/landing.jpg'),
};
export function landscape(number: number, stage: number) {
  return number === 1 ? (coast[stage] ?? coast[0]) : landing;
}
