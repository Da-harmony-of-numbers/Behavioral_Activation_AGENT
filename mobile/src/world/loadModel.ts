import modelFile from '../../assets/world/tram-plaza.glb';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

export async function loadModel() {
  const asset = await Asset.fromModule(modelFile).downloadAsync();
  if (!asset.localUri) throw new Error('광장 파일을 열 수 없어요.');
  return new File(asset.localUri).arrayBuffer();
}
