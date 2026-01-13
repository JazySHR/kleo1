// Patient avatar imports - maps first name to avatar image
import KarlAvatar from '@/assets/patients/Karl.jpeg';
import ElisabethAvatar from '@/assets/patients/Elisabeth.jpeg';
import HansAvatar from '@/assets/patients/Hans.jpeg';
import MariaAvatar from '@/assets/patients/Maria.jpeg';
import AnnaAvatar from '@/assets/patients/Anna.jpeg';

const avatarMap: Record<string, string> = {
  Karl: KarlAvatar,
  Elisabeth: ElisabethAvatar,
  Hans: HansAvatar,
  Maria: MariaAvatar,
  Anna: AnnaAvatar,
};

export function getPatientAvatar(firstName: string): string | undefined {
  return avatarMap[firstName];
}
