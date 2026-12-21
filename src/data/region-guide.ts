import { baseRegions as regions } from '@/lib/commerce/regions';

export const guideTastes = [
  { id: 'honey', name: 'Bal' },
  { id: 'milk', name: 'Süd' },
  { id: 'cheese', name: 'Pendir' },
  { id: 'herbs', name: 'Otlar' },
] as const;

export type GuideTaste = (typeof guideTastes)[number]['id'];
export type GuideRegion = (typeof regions)[number];

export const regionGuide: Record<GuideRegion['id'], {
  place: string; elevation: number; landmark: string; pin: [number, number]; story: string; tastes: GuideTaste[];
}> = {
  'quba-qusar': {
    place: 'Böyük Qafqaz', elevation: 2300, landmark: 'Xınalıq', pin: [154, 32],
    story: 'Xınalığın daş evləri Böyük Qafqazın yamaclarında bir-birinə söykənir. Şahdağ silsiləsinin ətəyində yay otlaqları ilə kəndi birləşdirən köç yolları uzanır.',
    tastes: ['honey', 'milk', 'cheese'],
  },
  gencebasar: {
    place: 'Kiçik Qafqaz', elevation: 3065, landmark: 'Kəpəz zirvəsi', pin: [79, 61],
    story: 'Kəpəzin qayalı silueti Göygölün meşələri üzərində yüksəlir. Gədəbəy və Göygölün dağ kəndləri bu tərəfin kənd süfrəsini tanımaq üçün başlanğıcdır.',
    tastes: ['milk', 'cheese', 'honey'],
  },
  naxcivan: {
    place: 'Şahbuz', elevation: 2500, landmark: 'Batabat yaylağı', pin: [53, 79],
    story: 'Batabat yaylağında dağ çəmənləri göllərin ətrafına yayılır. Şahbuzun açıq yamaclarından Ordubadın bağlarına qədər mənzərə də, süfrə də dəyişir.',
    tastes: ['honey', 'herbs'],
  },
  'qebele-oguz': {
    place: 'Böyük Qafqazın cənub yamacı', elevation: 1920, landmark: 'Tufandağ — dağ yelləncəyi', pin: [116, 51],
    story: 'Qəbələdən Tufandağa qalxdıqca bağların yerini meşə və açıq yamaclar tutur. Oğuzun dağətəyi kəndləri bu mənzərəni qərbə doğru davam etdirir.',
    tastes: ['honey', 'herbs', 'milk'],
  },
  zaqatala: {
    place: 'Qanıx–Əyriçay vadisi', elevation: 535, landmark: 'Zaqatala şəhəri', pin: [85, 27],
    story: 'Böyük Qafqazın cənub yamacında bağlar tədricən dağ meşələrinə qarışır. Zaqatalanın fındıq bağları bölgənin süfrəsinə ayrı bir dad qatır.',
    tastes: ['honey', 'herbs'],
  },
  cenub: {
    place: 'Talış dağları', elevation: 2493, landmark: 'Kömürgöy zirvəsi', pin: [163, 100],
    story: 'Lənkəranın çay bağlarından Lerikin dağlarına uzanan yolda rütubətli meşələr, dərə və otlaqlar bir-birini əvəz edir.',
    tastes: ['herbs', 'honey'],
  },
};

export const orderedRegionGuide = [
  'quba-qusar', 'gencebasar', 'naxcivan', 'qebele-oguz', 'zaqatala', 'cenub',
] as const satisfies readonly GuideRegion['id'][];
