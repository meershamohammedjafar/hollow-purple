import * as THREE from 'three';
const c = h => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
export const PAL = {
  blue: c('#1f6dff'), blueHot: c('#c4e6ff'), red: c('#ff1d33'), redHot: c('#ffd2c4'), purple: c('#8f2bff'), purpleHot: c('#ecd2ff'),
  sky0: c('#05070f'), sky1: c('#101a33'), sky2: c('#33436e'), moon: c('#e9e6d8'), rock: c('#0b0f1c')
};
export const NAMES = {
  blue: { kanji: '蒼', name: 'Blue' }, red: { kanji: '赫', name: 'Red' }, purple: { kanji: '茈', name: 'Hollow Purple' }
};
