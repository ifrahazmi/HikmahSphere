const SITE = 'https://hikmahsphere.site';

const dua = (slug, title) => ({
  path: `/dua/${slug}`,
  title: `Learn ${title} Dua | Authentic Islamic Duas | HikmahSphere`,
  description: `Learn the ${title} dua from Hisn al-Muslim. Includes full Arabic text, transliteration, English translation, and authentic Hadith reference.`,
  heading: title,
});

const pages = [
  {
    path: '/',
    title: 'HikmahSphere: Unified Islamic Platform for Quran, Prayer Times & Community',
    description: 'HikmahSphere is a comprehensive, free, and privacy-focused Islamic app. Get accurate prayer times worldwide, read the Quran with Tafsir & audio, calculate Zakat, find Qibla direction, learn authentic Duas, and connect with a global Muslim community.',
    heading: 'One sincere home for worship, learning, and the Ummah',
  },
  {
    path: '/maktab',
    title: 'HikmahSphere Maktab: Sponsor Free Islamic Education',
    description: 'Sponsor and support free Quran, Tajweed, Hifz, and foundational Islamic education for underprivileged children worldwide through the HikmahSphere Maktab program.',
    heading: 'Sponsor free Islamic education',
  },
  {
    path: '/prayers',
    title: 'Accurate Islamic Prayer Times, Qibla & Ramadan Calendar | HikmahSphere',
    description: 'Get highly accurate Islamic prayer times worldwide. Features include local Namaz and Salah timings, Adhan audio alarms, Qibla compass, Hijri date converter, and full Ramadan fasting schedules (Sehri & Iftar).',
    heading: 'Prayer times',
  },
  {
    path: '/prayers/qibla',
    title: 'Online Qibla Compass & Mecca Direction Finder | HikmahSphere',
    description: 'Find the 100% accurate Qibla direction online from anywhere in the world. Features live Mecca compass guidance, GPS location support, and interactive map fallback for travelers.',
    heading: 'Qibla direction',
  },
  {
    path: '/quran',
    title: 'Read Quran Online: Full Arabic, Audio & 10+ Translations | HikmahSphere',
    description: 'Read and listen to the Holy Quran online. Features full Arabic text, transliteration, audio recitations by famous Qaris, and 10+ translations including English, Urdu, French, and Spanish.',
    heading: 'Read the Quran',
  },
  {
    path: '/quran/tafsir',
    title: 'Quran with Tafsir, Meaning & Detailed Explanation | HikmahSphere',
    description: 'Deepen your understanding of the Holy Quran with comprehensive Tafsir, detailed meaning, context (Asbab al-Nuzul), and authentic Urdu/English translations in a focused reading experience.',
    heading: 'Quran Tafsir',
  },
  {
    path: '/zakat',
    title: 'Accurate Islamic Zakat Calculator (2024 Nisab Rates) | HikmahSphere',
    description: 'Easily calculate your exact Zakat obligations with our accurate online Zakat calculator. Uses live gold and silver Nisab thresholds for cash, business inventory, investments, property, and cryptocurrency.',
    heading: 'Zakat calculator',
  },
  {
    path: '/dhikr-dua',
    title: 'Hisn al-Muslim: Authentic Islamic Duas & Daily Dhikr | HikmahSphere',
    description: 'Read authentic Islamic Duas and daily Dhikr from Hisn al-Muslim (Fortress of the Muslim). Includes Arabic text, transliteration, English translation, audio, and a digital Tasbih counter.',
    heading: 'Dhikr and Dua',
  },
  {
    path: '/hajj-guide',
    title: 'Complete Step-by-Step Hajj & Umrah Guide | HikmahSphere',
    description: "Follow our comprehensive step-by-step Hajj and Umrah guide. Learn the rituals, essential Duas, rules of Ihram, Tawaf, Sa'i, standing at Arafat, and guidance for Mina and Muzdalifah.",
    heading: 'Hajj and Umrah guide',
  },
  {
    path: '/community',
    title: 'Global Muslim Community Forums & Islamic Discussions | HikmahSphere',
    description: 'Join the HikmahSphere global Muslim community. Participate in Islamic forums, ask questions, share knowledge, join community discussions, and connect with Muslims worldwide.',
    heading: 'Muslim community',
  },
  {
    path: '/about',
    title: 'About Us | HikmahSphere',
    description: 'Learn how HikmahSphere helps Muslims with prayer times, mosque finder, Quran study, Dhikr and Dua, Zakat, Hajj guidance, Maktab sponsorship, and community learning.',
    heading: 'About HikmahSphere',
  },
  {
    path: '/contact',
    title: 'Contact HikmahSphere Support & Feedback',
    description: 'Contact the HikmahSphere team for app support, bug reports, feature requests, or to report Islamic content corrections. We value your feedback in improving our free Islamic platform.',
    heading: 'Contact HikmahSphere',
  },
  {
    path: '/halal-check',
    title: 'Halal Product Check | HikmahSphere',
    description: 'Check food product ingredients, allergens, labels, and available halal information.',
    heading: 'Halal product check',
  },
  dua('dua-for-anxiety', 'Anxiety Relief'),
  dua('dua-before-study', 'Before Study'),
  dua('dua-for-knowledge', 'More Knowledge'),
  dua('dua-for-protection-from-evil-eye', 'Evil Eye Protection'),
  dua('hajj-talbiyah', 'Talbiyah'),
  dua('hajj-entering-masjid-al-haram', 'Enter Haram'),
  dua('hajj-first-sight-of-kaaba', 'First Kaaba View'),
  dua('hajj-starting-tawaf', 'Start Tawaf'),
  dua('hajj-rukn-yamani-and-hajar-aswad-dua', 'Between Two Corners'),
  dua('hajj-safa-marwah-dhikr', 'Safa & Marwah'),
  dua('hajj-talbiyah-during-pilgrimage', 'Repeat Talbiyah'),
  dua('hajj-best-dua-of-arafah', 'Arafah Dhikr'),
  dua('hajj-dhikr-at-muzdalifah', 'Muzdalifah Dhikr'),
  dua('hajj-takbir-jamarat', 'Jamarat Takbir'),
];

const canonicalFor = (route) => (route === '/' ? SITE : `${SITE}${route}`);

module.exports = { SITE, pages, canonicalFor };
