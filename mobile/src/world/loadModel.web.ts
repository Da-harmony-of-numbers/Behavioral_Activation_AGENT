import modelFile from '../../assets/world/tram-plaza.glb';
import { Asset } from 'expo-asset';
export async function loadModel() {
  const source = Asset.fromModule(modelFile);
  const response = await fetch(source.uri);
  if (!response.ok) throw new Error('광장 파일을 열 수 없어요.');
  return response.arrayBuffer();
}
