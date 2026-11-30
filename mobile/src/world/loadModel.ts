import modelFile from '../../assets/world/tram-plaza.glb';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

export async function loadModel() {
  return loadAsset(modelFile);
}
export async function loadAsset(source: number) {
  const asset = await Asset.fromModule(source).downloadAsync();
  if (!asset.localUri) throw new Error('광장 파일을 열 수 없어요.');
  return new File(asset.localUri).arrayBuffer();
}
