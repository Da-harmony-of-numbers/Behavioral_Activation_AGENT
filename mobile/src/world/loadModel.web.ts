import modelFile from '../../assets/world/tram-plaza.glb';
import { Asset } from 'expo-asset';
export async function loadModel() {
  return loadAsset(modelFile);
}
export async function loadAsset(file: number) {
  const source = Asset.fromModule(file);
  const response = await fetch(source.uri);
  if (!response.ok) throw new Error('광장 파일을 열 수 없어요.');
  return response.arrayBuffer();
}
