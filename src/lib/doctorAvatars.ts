import RobertAvatar from '@/assets/doctors/Robert.jpeg';
import EmilyAvatar from '@/assets/doctors/Emily.jpeg';
import MichaelAvatar from '@/assets/doctors/Michael.jpeg';
import DavidAvatar from '@/assets/doctors/David.jpeg';

const avatarMap: Record<string, string> = {
  Robert: RobertAvatar,
  Emily: EmilyAvatar,
  Michael: MichaelAvatar,
  David: DavidAvatar,
};

export function getDoctorAvatar(firstName: string): string | undefined {
  return avatarMap[firstName];
}
