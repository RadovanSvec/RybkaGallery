import { Profile } from '../types/gallery';

export const INITIAL_PROFILES: Profile[] = [
  {
    id: 'platenko-akryl',
    name: 'Plátenko Akryl',
    subtitle: 'Abstraktná akrylová maľba',
    authorName: 'Mário Olexičák (@platenko.akryl)',
    bio: 'Vizuálny umelec pracujúci s akrylom na plátne, kombinujúci techniky akrylového pouringu, jemné prechody airbrushom, štruktúrovacie pasty a precíznu geometriu. Absolvent biofyziky a molekulovej fyziky na FMFI UK v Bratislave prepája vo svojich sériách vedecké myslenie, kvantovú fyziku, kozmológiu a rovnováhu protikladov.',
    instagramUrl: 'https://www.instagram.com/platenko.akryl?obrf=bXBqMXFpdWI4d2lv',
    contactEmail: 'platenko.akryl@gmail.com',
    defaultMounting: 'canvas',
    defaultCategory: 'painting',
    defaultDepthCm: 4,
    avatarUrl: '/artworks/profile-platenko-akryl.jpg',
    exhibitionTitle: 'Symetria, Entropia & Farebný náboj',
    exhibitionCuratorNote:
      'Autorská kolekcia akrylových malieb na hlbokom šepsovanom plátne z tvorby @platenko.akryl. Každé dielo skúma vizuálny dialóg medzi hydrodynamikou liateho akrylu a geometriou siločiar.',
  },
  {
    id: 'majot',
    name: 'MajoT',
    subtitle: 'Autorská fotografia & Dronové zábery (trusik.link)',
    authorName: 'Majo Trusik (trusik.link)',
    bio: 'Autorská nočná, krajinárska a letecká dronová fotografia zo Slovenska aj zo sveta (trusik.link). Snímky sú adjustované buď v hlbokej muzeálnej pasparte s dubovým či hliníkovým rámom, alebo ako veľkoformátový fotoobraz na plátne.',
    instagramUrl: 'https://www.instagram.com/majotrusik/',
    contactEmail: 'majo@trusik.link',
    defaultMounting: 'passepartout',
    defaultCategory: 'photography',
    defaultDepthCm: 3,
    avatarUrl: '/artworks/profile-majot.jpg',
    exhibitionTitle: 'Nočné svetlo, Krajina & Perspektívy z výšky',
    exhibitionCuratorNote:
      'Kurátorský výber fotografií z portfólia trusik.link prezentovaný v dvoch zberateľských úpravách: archívna pigmentová tlač v muzeálnej pasparte a galerijný fotoobraz na plátne.',
  },
];
