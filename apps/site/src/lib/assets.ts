import elenaAvatar from '@/assets/images/avatar_elena_rostova_1796031109639.jpg';
import marcusAvatar from '@/assets/images/avatar_marcus_vance_1796031109514.jpg';
import aminaAvatar from '@/assets/images/avatar_amina_ops_1796031110271.jpg';
import scaceShowcase from '@/assets/images/scace_operations_hero_1796031110608.jpg';

export const LOCAL_MEDIA = {
  elenaAvatar,
  marcusAvatar,
  aminaAvatar,
  scaceShowcase,
} as const;

export type LocalMediaKey = keyof typeof LOCAL_MEDIA;
