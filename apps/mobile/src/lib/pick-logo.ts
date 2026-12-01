import { launchImageLibraryAsync, requestMediaLibraryPermissionsAsync } from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { logoByteLimit, logoDataUrl } from './settings-draft';

// Picks a square logo and shrinks it to 256 px so it fits the store's 150 KB logo limit.
// Returns null when the person cancels.
export async function pickLogo(): Promise<string | null> {
  const permission = await requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('Allow photo access in your phone settings to choose a logo.');
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (picked.canceled || !picked.assets[0]) return null;
  const image = await ImageManipulator.manipulate(picked.assets[0].uri).resize({ width: 256 }).renderAsync();
  // PNG keeps transparent backgrounds; fall back to JPEG when a detailed photo is too large.
  const png = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
  if (png.base64 && png.base64.length * 3 / 4 <= logoByteLimit) return logoDataUrl(`data:image/png;base64,${png.base64}`);
  const jpeg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!jpeg.base64) throw new Error('The image could not be read. Try another one.');
  return logoDataUrl(`data:image/jpeg;base64,${jpeg.base64}`);
}
